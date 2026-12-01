import crypto from 'node:crypto';
import express, { NextFunction, Request, Response } from 'express';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { recoverMessageAddress } from 'viem';
import { getSafePublicChainSummary, ServerSecurityConfig } from './config';
import {
  PaidDomainService,
  PaidItem,
  PaidItemType,
  seedOfficialTournamentPanels,
} from './paidEngine';
import { verifyUsdcDepositOnPolygon } from './polygon';
import { SlidingWindowRateLimiter } from './rateLimit';
import {
  assertNoDemoContamination,
  assertNoUnsafeKeysOrOperators,
  assertPlainObject,
  validateEvmSignature,
  validateIdempotencyKey,
  validatePositiveInt,
  validateSafeTitle,
  validateTxHash,
  validateUuid,
  validateWalletAddress,
  validateWalletProvider,
  ValidationError,
  WalletProviderId,
} from './validation';

interface AuthedRequest extends Request {
  authUserId?: string;
  authWalletAddress?: string;
  authRole?: 'player' | 'admin';
}

interface NonceChallenge {
  nonce: string;
  walletAddress: string;
  provider: WalletProviderId;
  message: string;
  expiresAtMs: number;
}

interface SignedSessionPayload {
  sub: string;
  wallet: string;
  role: 'player' | 'admin';
  provider: WalletProviderId;
  iat: number;
  exp: number;
}

const PREVIEW_ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const PREVIEW_PEER_1_ID = '00000000-0000-4000-8000-000000000011';
const PREVIEW_PEER_2_ID = '00000000-0000-4000-8000-000000000012';

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function signSessionToken(payload: SignedSessionPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySessionToken(token: string, secret: string): SignedSessionPayload | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!body || !sig || sig.includes('.')) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SignedSessionPayload;
    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      typeof parsed.wallet !== 'string' ||
      typeof parsed.exp !== 'number' ||
      Date.now() > parsed.exp
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeSafeUsernameInput(raw: unknown, walletAddress: string): string {
  const fallback = `Cmd_${walletAddress.slice(2, 8).toUpperCase()}`;
  if (typeof raw !== 'string') return fallback;
  const clean = raw
    .trim()
    .replace(/[<>"'`&/\\;]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 24);
  if (clean.length < 2) return fallback;
  return clean;
}

function createPreviewStore(): PaidDomainService {
  const svc = new PaidDomainService();
  svc.registerAccount(PREVIEW_ADMIN_ID, '0x0000000000000000000000000000000000000001', 'RandorTreasury', 'admin');
  seedOfficialTournamentPanels(svc, PREVIEW_ADMIN_ID, Date.now());

  // Seed 2 genuine player accounts + P2P listings from real players (zero bots/house listings)
  svc.registerAccount(PREVIEW_PEER_1_ID, '0x1111111111111111111111111111111111111111', 'AryanCommander', 'player');
  svc.registerAccount(PREVIEW_PEER_2_ID, '0x2222222222222222222222222222222222222222', 'KuroshSiege', 'player');

  const peerTank = svc.mintPaidItem(
    PREVIEW_ADMIN_ID,
    PREVIEW_PEER_1_ID,
    'RND-TANK-8801',
    'tank_unit',
    'legendary',
    'تانک زرهی طوفان X-9',
    { armor: 95, firepower: 120 }
  );
  const peerChar = svc.mintPaidItem(
    PREVIEW_ADMIN_ID,
    PREVIEW_PEER_2_ID,
    'RND-CHAR-4420',
    'character_unit',
    'epic',
    'فرمانده سایه نخبه',
    { speed: 88, moraleBoost: 18 }
  );
  const peerCoins = svc.mintPaidItem(
    PREVIEW_ADMIN_ID,
    PREVIEW_PEER_1_ID,
    'RND-COIN-2500',
    'coin_pack',
    'rare',
    'بسته ۲۵۰۰ سکه طلایی داخل بازی',
    { coins: 2500 }
  );

  svc.createMarketListing(PREVIEW_PEER_1_ID, peerTank.id, 1800); // $18.00
  svc.createMarketListing(PREVIEW_PEER_2_ID, peerChar.id, 1200); // $12.00
  svc.createMarketListing(PREVIEW_PEER_1_ID, peerCoins.id, 750); // $7.50
  return svc;
}

function seedStarterVaultForNewPlayer(svc: PaidDomainService, userId: string): void {
  if (svc.getUserItems(userId).length > 0) return;
  const suffix = userId.replace(/-/g, '').slice(0, 6).toUpperCase();
  svc.mintPaidItem(
    PREVIEW_ADMIN_ID,
    userId,
    `RND-CHAR-${suffix}A1`,
    'character_unit',
    'epic',
    'سردار کماندار رندور',
    { attack: 42, range: 190 }
  );
  svc.mintPaidItem(
    PREVIEW_ADMIN_ID,
    userId,
    `RND-TANK-${suffix}B2`,
    'tank_unit',
    'legendary',
    'تانک سنگین رعد-۲',
    { armor: 110, shellDamage: 145 }
  );
  svc.mintPaidItem(
    PREVIEW_ADMIN_ID,
    userId,
    `RND-COIN-${suffix}C3`,
    'coin_pack',
    'rare',
    'کیسه ۱۰۰۰ سکه رندور',
    { coins: 1000 }
  );
  svc.mintPaidItem(
    PREVIEW_ADMIN_ID,
    userId,
    `RND-BNR-${suffix}D4`,
    'banner_skin',
    'rare',
    'پرچم طلایی فتح',
    { prestige: 15 }
  );
}

export function createPaidApiRouter(cfg: ServerSecurityConfig): express.Router {
  const router = express.Router();
  const limiter = new SlidingWindowRateLimiter();
  const nonces = new Map<string, NonceChallenge>();
  const walletToPreviewUserId = new Map<string, string>();

  const supabaseAdmin: SupabaseClient | null =
    cfg.supabaseUrl && cfg.supabaseServiceRoleKey
      ? createClient(cfg.supabaseUrl, cfg.supabaseServiceRoleKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        })
      : null;

  const isPreviewMode = !supabaseAdmin && process.env.NODE_ENV !== 'production';
  const previewStore: PaidDomainService | null = isPreviewMode ? createPreviewStore() : null;

  // Strict CORS allowlist for paid API routes (never wildcard on authenticated routes)
  router.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      const host = req.headers.host;
      const isSameHost =
        Boolean(host) && (origin === `http://${host}` || origin === `https://${host}`);
      if (!cfg.allowedOrigins.includes(origin) && !isSameHost) {
        res.status(403).json({ error: 'ORIGIN_NOT_ALLOWED' });
        return;
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Idempotency-Key');
    }
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Global request body safety + strict Demo vs Paid isolation guard
  router.use((req, res, next) => {
    try {
      const ip = getClientIp(req);
      const ipLimit = limiter.check(`ip:${ip}`, 160, 60_000);
      if (!ipLimit.allowed) {
        res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
        res.status(429).json({ error: 'RATE_LIMIT_EXCEEDED' });
        return;
      }

      const isolationHeader = req.headers['x-game-mode'];
      if (typeof isolationHeader === 'string' && isolationHeader.trim().toLowerCase() === 'demo') {
        res.status(403).json({ error: 'DEMO_PAID_ISOLATION_VIOLATION' });
        return;
      }

      if (req.body !== undefined && req.method !== 'GET' && req.method !== 'HEAD') {
        assertNoUnsafeKeysOrOperators(req.body);
        assertNoDemoContamination(req.body);
      }
      assertNoDemoContamination(req.query);
      next();
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(400).json({ error: 'INVALID_REQUEST' });
    }
  });

  const resolveBearerIdentity = async (
    req: AuthedRequest
  ): Promise<{ userId: string; walletAddress?: string; role: 'player' | 'admin' } | null> => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
    const token = authHeader.slice(7).trim();
    if (!token) return null;

    // 1. Check server-issued HMAC Web3 session token first
    const hmacPayload = verifySessionToken(token, cfg.sessionHmacSecret);
    if (hmacPayload) {
      if (previewStore && !previewStore.accounts.has(hmacPayload.sub)) {
        return null;
      }
      return {
        userId: hmacPayload.sub,
        walletAddress: hmacPayload.wallet,
        role: hmacPayload.role,
      };
    }

    // 2. Otherwise verify Supabase Auth JWT when configured
    if (supabaseAdmin) {
      const { data, error } = await supabaseAdmin.auth.getUser(token);
      if (error || !data?.user?.id) return null;
      return {
        userId: data.user.id,
        role: cfg.adminUserIds.has(data.user.id) ? 'admin' : 'player',
      };
    }

    return null;
  };

  const optionalAuth = async (req: AuthedRequest, _res: Response, next: NextFunction) => {
    const id = await resolveBearerIdentity(req);
    if (id) {
      req.authUserId = id.userId;
      req.authWalletAddress = id.walletAddress;
      req.authRole = id.role;
    }
    next();
  };

  const requireAuth = async (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!supabaseAdmin && !previewStore) {
      res.status(503).json({ error: 'PAID_BACKEND_NOT_CONFIGURED' });
      return;
    }
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'MISSING_BEARER_TOKEN' });
      return;
    }
    const id = await resolveBearerIdentity(req);
    if (!id) {
      res.status(401).json({ error: 'INVALID_SESSION_TOKEN' });
      return;
    }

    const userRate = limiter.check(`user:${id.userId}:${req.path}`, 45, 60_000);
    if (!userRate.allowed) {
      res.setHeader('Retry-After', String(userRate.retryAfterSeconds));
      res.status(429).json({ error: 'USER_RATE_LIMIT_EXCEEDED' });
      return;
    }

    req.authUserId = id.userId;
    req.authWalletAddress = id.walletAddress;
    req.authRole = id.role;
    next();
  };

  const requireAdmin = async (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.authUserId) {
      res.status(401).json({ error: 'UNAUTHORIZED' });
      return;
    }
    if (cfg.adminUserIds.has(req.authUserId) || req.authRole === 'admin') {
      next();
      return;
    }
    if (supabaseAdmin) {
      const { data } = await supabaseAdmin
        .from('paid_accounts')
        .select('role')
        .eq('user_id', req.authUserId)
        .maybeSingle();
      if (data?.role === 'admin') {
        next();
        return;
      }
    }
    if (previewStore && previewStore.accounts.get(req.authUserId)?.role === 'admin') {
      next();
      return;
    }
    res.status(403).json({ error: 'FORBIDDEN_ADMIN_ONLY' });
  };

  const requireCronSecret = (req: Request, res: Response, next: NextFunction) => {
    if (!cfg.cronSecret || cfg.cronSecret.length < 24) {
      res.status(503).json({ error: 'CRON_SECRET_NOT_CONFIGURED' });
      return;
    }
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) {
      res.status(401).json({ error: 'UNAUTHORIZED_CRON' });
      return;
    }
    const provided = auth.slice(7).trim();
    if (!timingSafeEqualStr(provided, cfg.cronSecret)) {
      res.status(403).json({ error: 'INVALID_CRON_SECRET' });
      return;
    }
    next();
  };

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      mode: 'paid-server-authoritative',
      previewMode: isPreviewMode,
      chain: getSafePublicChainSummary(cfg),
    });
  });

  // --------------------------------------------------------------------------
  // Cryptographic Web3 Wallet Authentication (MetaMask / Trust Wallet / WalletConnect)
  // --------------------------------------------------------------------------

  router.post('/auth/nonce', (req, res) => {
    try {
      if (!supabaseAdmin && !previewStore) {
        res.status(503).json({ error: 'PAID_BACKEND_NOT_CONFIGURED' });
        return;
      }
      const body = assertPlainObject(req.body);
      const walletAddress = validateWalletAddress(body.walletAddress);
      const provider = validateWalletProvider(body.provider);

      // Evict stale challenges opportunistically
      const now = Date.now();
      for (const [k, ch] of nonces.entries()) {
        if (now > ch.expiresAtMs) nonces.delete(k);
      }

      const nonce = crypto.randomBytes(16).toString('hex');
      const message = [
        'Randor RTS Official Arena Sign-In',
        `Wallet: ${walletAddress}`,
        `Provider: ${provider}`,
        `ChainId: ${cfg.polygonChainId}`,
        `Nonce: ${nonce}`,
        `IssuedAt: ${new Date(now).toISOString()}`,
      ].join('\n');

      nonces.set(`${walletAddress}:${nonce}`, {
        nonce,
        walletAddress,
        provider,
        message,
        expiresAtMs: now + 5 * 60 * 1000,
      });

      res.json({ nonce, message, expiresAtMs: now + 5 * 60 * 1000 });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(400).json({ error: 'NONCE_CREATION_FAILED' });
    }
  });

  router.post('/auth/wallet', async (req, res) => {
    try {
      if (!supabaseAdmin && !previewStore) {
        res.status(503).json({ error: 'PAID_BACKEND_NOT_CONFIGURED' });
        return;
      }
      const body = assertPlainObject(req.body);
      const walletAddress = validateWalletAddress(body.walletAddress);
      const provider = validateWalletProvider(body.provider);
      const signature = validateEvmSignature(body.signature);
      const nonceRaw = typeof body.nonce === 'string' ? body.nonce.trim() : '';
      if (!/^[a-f0-9]{32}$/.test(nonceRaw)) {
        res.status(400).json({ error: 'INVALID_NONCE' });
        return;
      }

      const key = `${walletAddress}:${nonceRaw}`;
      const challenge = nonces.get(key);
      if (!challenge || challenge.provider !== provider || Date.now() > challenge.expiresAtMs) {
        res.status(401).json({ error: 'NONCE_EXPIRED_OR_NOT_FOUND' });
        return;
      }
      nonces.delete(key);

      const recovered = (
        await recoverMessageAddress({
          message: challenge.message,
          signature,
        })
      ).toLowerCase();

      if (recovered !== walletAddress) {
        res.status(401).json({ error: 'WALLET_SIGNATURE_MISMATCH' });
        return;
      }

      const safeUsername = sanitizeSafeUsernameInput(body.username, walletAddress);
      let userId: string;
      let username = safeUsername;
      let role: 'player' | 'admin' = 'player';
      let balanceCents = 0;

      if (supabaseAdmin) {
        const { data: existingAcct, error: findErr } = await supabaseAdmin
          .from('paid_accounts')
          .select('user_id, username, role, balance_cents')
          .eq('wallet_address', walletAddress)
          .maybeSingle();

        if (findErr) {
          res.status(500).json({ error: 'ACCOUNT_LOOKUP_FAILED' });
          return;
        }

        if (existingAcct) {
          userId = existingAcct.user_id;
          username = existingAcct.username;
          role = existingAcct.role === 'admin' ? 'admin' : 'player';
          balanceCents = Number(existingAcct.balance_cents || 0);
        } else {
          const synthEmail = `${walletAddress}@wallet.randor.local`;
          const { data: createdAuth, error: createAuthErr } = await supabaseAdmin.auth.admin.createUser({
            email: synthEmail,
            email_confirm: true,
            user_metadata: { wallet_address: walletAddress, provider },
          });
          if (createAuthErr || !createdAuth?.user?.id) {
            res.status(500).json({ error: 'AUTH_PROVISION_FAILED' });
            return;
          }
          userId = createdAuth.user.id;
          const { error: insertErr } = await supabaseAdmin.from('paid_accounts').insert({
            user_id: userId,
            wallet_address: walletAddress,
            username: safeUsername,
            role: 'player',
          });
          if (insertErr) {
            res.status(500).json({ error: 'PAID_ACCOUNT_INSERT_FAILED' });
            return;
          }
        }
      } else {
        // Isolated Preview Domain Store
        let mappedId = walletToPreviewUserId.get(walletAddress);
        if (!mappedId) {
          mappedId = crypto.randomUUID();
          walletToPreviewUserId.set(walletAddress, mappedId);
          previewStore!.registerAccount(mappedId, walletAddress, safeUsername, 'player');
          seedStarterVaultForNewPlayer(previewStore!, mappedId);
        }
        const acct = previewStore!.accounts.get(mappedId)!;
        userId = acct.userId;
        username = acct.username;
        role = acct.role;
        balanceCents = acct.balanceCents;
      }

      const now = Date.now();
      const accessToken = signSessionToken(
        {
          sub: userId,
          wallet: walletAddress,
          role,
          provider,
          iat: now,
          exp: now + 12 * 60 * 60 * 1000,
        },
        cfg.sessionHmacSecret
      );

      res.json({
        accessToken,
        user: {
          userId,
          walletAddress,
          username,
          role,
          provider,
          balanceCents,
        },
      });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(401).json({ error: 'WALLET_AUTH_FAILED' });
    }
  });

  // --------------------------------------------------------------------------
  // Wallet Balance, Deposit Verification, Withdrawals & Ledger
  // --------------------------------------------------------------------------

  router.get('/wallet', requireAuth, async (req: AuthedRequest, res) => {
    const userId = req.authUserId!;
    if (previewStore) {
      const acct = previewStore.accounts.get(userId);
      if (!acct) {
        res.status(404).json({ error: 'ACCOUNT_NOT_FOUND' });
        return;
      }
      const ledger = previewStore.getUserLedger(userId, 50).map((row) => ({
        id: row.id,
        entry_type: row.entryType,
        amount_cents: row.amountCents,
        balance_after_cents: row.balanceAfterCents,
        reference_type: row.referenceType,
        reference_id: row.referenceId,
        created_at: new Date(row.createdAtMs).toISOString(),
      }));
      res.json({
        account: {
          user_id: acct.userId,
          wallet_address: acct.walletAddress,
          username: acct.username,
          balance_cents: acct.balanceCents,
          is_frozen: acct.isFrozen,
        },
        ledger,
      });
      return;
    }

    const [{ data: account, error: acctErr }, { data: ledger, error: ledErr }] = await Promise.all([
      supabaseAdmin!
        .from('paid_accounts')
        .select('user_id, wallet_address, username, balance_cents, is_frozen')
        .eq('user_id', userId)
        .maybeSingle(),
      supabaseAdmin!
        .from('paid_wallet_ledger')
        .select('id, entry_type, amount_cents, balance_after_cents, reference_type, reference_id, created_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(50),
    ]);
    if (acctErr || ledErr) {
      res.status(500).json({ error: 'WALLET_FETCH_FAILED' });
      return;
    }
    res.json({ account, ledger: ledger ?? [] });
  });

  router.post('/deposits/verify', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const strictRate = limiter.check(`dep:${req.authUserId}`, 10, 60_000);
      if (!strictRate.allowed) {
        res.setHeader('Retry-After', String(strictRate.retryAfterSeconds));
        res.status(429).json({ error: 'DEPOSIT_RATE_LIMIT_EXCEEDED' });
        return;
      }

      const body = assertPlainObject(req.body);
      const txHash = validateTxHash(body.txHash);
      const fromWallet = validateWalletAddress(body.walletAddress);
      const verified = await verifyUsdcDepositOnPolygon(cfg, txHash, fromWallet, 5);

      if (previewStore) {
        const ledgerRow = previewStore.creditVerifiedDeposit(req.authUserId!, verified.txHash, verified.amountCents);
        res.json({ ok: true, balanceCents: ledgerRow.balanceAfterCents, txHash: verified.txHash });
        return;
      }

      const { data, error } = await supabaseAdmin!.rpc('paid_credit_verified_deposit', {
        p_user_id: req.authUserId!,
        p_wallet_address: verified.fromWallet,
        p_chain_id: verified.chainId,
        p_chain_tx_hash: verified.txHash,
        p_amount_cents: verified.amountCents,
        p_block_number: verified.blockNumber,
        p_confirmations: verified.confirmations,
      });

      if (error) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.json(data);
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(400).json({ error: err instanceof Error ? err.message : 'DEPOSIT_VERIFICATION_FAILED' });
    }
  });

  // Preview-only testnet faucet (returns 404 whenever Supabase is active or NODE_ENV === 'production')
  router.post('/preview/faucet', requireAuth, (req: AuthedRequest, res) => {
    if (!previewStore || supabaseAdmin || process.env.NODE_ENV === 'production') {
      res.status(404).json({ error: 'NOT_AVAILABLE' });
      return;
    }
    try {
      const body = req.body ? assertPlainObject(req.body) : {};
      const amountCents =
        body.amountCents !== undefined
          ? validatePositiveInt(body.amountCents, 500, 100_000, 'amountCents')
          : 10_000;
      const syntheticHash = `0x${crypto.randomBytes(32).toString('hex')}`;
      const row = previewStore.creditVerifiedDeposit(req.authUserId!, syntheticHash, amountCents);
      res.json({ ok: true, balanceCents: row.balanceAfterCents, creditedCents: amountCents });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(400).json({ error: 'PREVIEW_FAUCET_FAILED' });
    }
  });

  router.post('/withdrawals', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const strictRate = limiter.check(`wd:${req.authUserId}`, 8, 60_000);
      if (!strictRate.allowed) {
        res.setHeader('Retry-After', String(strictRate.retryAfterSeconds));
        res.status(429).json({ error: 'WITHDRAWAL_RATE_LIMIT_EXCEEDED' });
        return;
      }

      const body = assertPlainObject(req.body);
      const destinationWallet = validateWalletAddress(body.destinationWallet);
      const amountCents = validatePositiveInt(
        body.amountCents,
        cfg.withdrawalMinCents,
        cfg.withdrawalDailyLimitCents,
        'amountCents'
      );
      const idempotencyKey = validateIdempotencyKey(
        req.headers['idempotency-key'] ?? body.idempotencyKey
      );

      if (previewStore) {
        const wd = previewStore.requestWithdrawal(
          req.authUserId!,
          destinationWallet,
          amountCents,
          cfg.polygonChainId,
          idempotencyKey
        );
        const acct = previewStore.accounts.get(req.authUserId!)!;
        res.status(201).json({
          idempotent: false,
          withdrawalId: wd.id,
          status: wd.status,
          reviewRequired: wd.reviewRequired,
          availableAfter: new Date(wd.availableAfterMs).toISOString(),
          balanceCents: acct.balanceCents,
        });
        return;
      }

      const { data, error } = await supabaseAdmin!.rpc('paid_request_withdrawal', {
        p_user_id: req.authUserId!,
        p_destination_wallet: destinationWallet,
        p_amount_cents: amountCents,
        p_chain_id: cfg.polygonChainId,
        p_idempotency_key: idempotencyKey,
        p_review_threshold_cents: cfg.withdrawalReviewThresholdCents,
        p_review_delay_hours: cfg.withdrawalReviewDelayHours,
      });

      if (error) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.status(201).json(data);
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(400).json({ error: 'WITHDRAWAL_FAILED' });
    }
  });

  // --------------------------------------------------------------------------
  // 5-Panel Official Tournaments ($5, $10, $20, $30, $50 · Min 500 Participants)
  // --------------------------------------------------------------------------

  router.get('/tournaments', optionalAuth, async (req: AuthedRequest, res) => {
    if (previewStore) {
      const list = previewStore.getTournamentsWithCounts(req.authUserId).map((t) => ({
        id: t.id,
        panel_number: t.panelNumber ?? null,
        title: t.title,
        entry_fee_cents: t.entryFeeCents,
        registration_closes_at: new Date(t.registrationClosesAtMs).toISOString(),
        starts_at: new Date(t.startsAtMs).toISOString(),
        ends_at: new Date(t.endsAtMs).toISOString(),
        min_participants: t.minParticipants,
        max_participants: t.maxParticipants,
        max_winners: t.maxWinners,
        prize_split_bps: t.prizeSplitBps,
        status: t.status,
        prize_pool_cents: t.prizePoolCents,
        participants_count: t.participantsCount,
        entered: t.entered,
      }));
      res.json({ tournaments: list });
      return;
    }

    if (!supabaseAdmin) {
      res.status(503).json({ error: 'PAID_BACKEND_NOT_CONFIGURED' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('paid_tournaments')
      .select(
        'id, panel_number, title, entry_fee_cents, registration_closes_at, starts_at, ends_at, min_participants, max_participants, max_winners, prize_split_bps, status, prize_pool_cents'
      )
      .neq('status', 'needs_review')
      .order('panel_number', { ascending: true, nullsFirst: false })
      .order('entry_fee_cents', { ascending: true });
    if (error) {
      res.status(500).json({ error: 'TOURNAMENTS_FETCH_FAILED' });
      return;
    }

    const rows = data ?? [];
    let userEnteredSet = new Set<string>();
    const countsMap = new Map<string, number>();

    if (rows.length > 0) {
      const ids = rows.map((r) => r.id);
      const { data: entries } = await supabaseAdmin
        .from('paid_tournament_entries')
        .select('tournament_id, user_id')
        .in('tournament_id', ids)
        .eq('status', 'active');
      if (entries) {
        for (const e of entries) {
          countsMap.set(e.tournament_id, (countsMap.get(e.tournament_id) ?? 0) + 1);
          if (req.authUserId && e.user_id === req.authUserId) {
            userEnteredSet.add(e.tournament_id);
          }
        }
      }
    }

    res.json({
      tournaments: rows.map((r) => ({
        ...r,
        participants_count: countsMap.get(r.id) ?? 0,
        entered: userEnteredSet.has(r.id),
      })),
    });
  });

  router.post('/tournaments', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const body = assertPlainObject(req.body);
      const title = validateSafeTitle(body.title);
      const entryFeeCents = validatePositiveInt(body.entryFeeCents, 100, 5000, 'entryFeeCents');
      const minParticipants = validatePositiveInt(body.minParticipants, 2, 10000, 'minParticipants');
      const maxParticipants = validatePositiveInt(body.maxParticipants, minParticipants, 10000, 'maxParticipants');
      const maxWinners = validatePositiveInt(body.maxWinners, 1, 1000, 'maxWinners');
      const prizeSplitBps = Array.isArray(body.prizeSplitBps) ? body.prizeSplitBps : [];

      if (previewStore) {
        const t = previewStore.createTournament(req.authUserId!, {
          panelNumber: typeof body.panelNumber === 'number' ? body.panelNumber : undefined,
          title,
          entryFeeCents,
          registrationClosesAtMs: Date.parse(String(body.registrationClosesAt)),
          startsAtMs: Date.parse(String(body.startsAt)),
          endsAtMs: Date.parse(String(body.endsAt)),
          minParticipants,
          maxParticipants,
          maxWinners,
          prizeSplitBps: prizeSplitBps as number[],
        });
        res.status(201).json({ tournament: t });
        return;
      }

      const { data, error } = await supabaseAdmin!
        .from('paid_tournaments')
        .insert({
          panel_number: typeof body.panelNumber === 'number' ? body.panelNumber : null,
          title,
          entry_fee_cents: entryFeeCents,
          registration_closes_at: body.registrationClosesAt,
          starts_at: body.startsAt,
          ends_at: body.endsAt,
          min_participants: minParticipants,
          max_participants: maxParticipants,
          max_winners: maxWinners,
          prize_split_bps: prizeSplitBps,
          created_by: req.authUserId!,
        })
        .select('*')
        .single();
      if (error) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.status(201).json({ tournament: data });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(400).json({ error: 'TOURNAMENT_CREATE_FAILED' });
    }
  });

  router.patch('/tournaments/:id', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    try {
      const tournamentId = validateUuid(req.params.id, 'tournamentId');
      const body = assertPlainObject(req.body);
      if (previewStore) {
        const patched = previewStore.updateTournamentParameters(req.authUserId!, tournamentId, {
          entryFeeCents: typeof body.entryFeeCents === 'number' ? body.entryFeeCents : undefined,
          maxWinners: typeof body.maxWinners === 'number' ? body.maxWinners : undefined,
          minParticipants: typeof body.minParticipants === 'number' ? body.minParticipants : undefined,
          prizeSplitBps: Array.isArray(body.prizeSplitBps) ? (body.prizeSplitBps as number[]) : undefined,
          endsAtMs: body.endsAt ? Date.parse(String(body.endsAt)) : undefined,
        });
        res.json({ tournament: patched });
        return;
      }

      const updatePatch: Record<string, unknown> = {};
      if (body.entryFeeCents !== undefined) {
        updatePatch.entry_fee_cents = validatePositiveInt(body.entryFeeCents, 100, 5000, 'entryFeeCents');
      }
      if (body.maxWinners !== undefined) {
        updatePatch.max_winners = validatePositiveInt(body.maxWinners, 1, 1000, 'maxWinners');
      }
      if (body.minParticipants !== undefined) {
        updatePatch.min_participants = validatePositiveInt(body.minParticipants, 2, 10000, 'minParticipants');
      }
      if (body.prizeSplitBps !== undefined) updatePatch.prize_split_bps = body.prizeSplitBps;
      if (body.endsAt !== undefined) updatePatch.ends_at = body.endsAt;

      const { data, error } = await supabaseAdmin!
        .from('paid_tournaments')
        .update(updatePatch)
        .eq('id', tournamentId)
        .select('*')
        .single();
      if (error) {
        res.status(409).json({ error: error.message });
        return;
      }
      res.json({ tournament: data });
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(400).json({ error: 'TOURNAMENT_UPDATE_FAILED' });
    }
  });

  router.post('/tournaments/:id/enter', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const tournamentId = validateUuid(req.params.id, 'tournamentId');
      if (previewStore) {
        previewStore.enterTournament(tournamentId, req.authUserId!);
        const acct = previewStore.accounts.get(req.authUserId!)!;
        res.json({ ok: true, idempotent: false, balanceCents: acct.balanceCents });
        return;
      }

      const { data, error } = await supabaseAdmin!.rpc('paid_enter_tournament', {
        p_tournament_id: tournamentId,
        p_user_id: req.authUserId!,
      });
      if (error) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.json(data);
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(400).json({ error: 'TOURNAMENT_ENTRY_FAILED' });
    }
  });

  // --------------------------------------------------------------------------
  // Player Vault (مخزن) & Strictly Player-Only P2P Marketplace
  // --------------------------------------------------------------------------

  router.get('/items', requireAuth, async (req: AuthedRequest, res) => {
    if (previewStore) {
      const items = previewStore.getUserItems(req.authUserId!).map((item) => {
        let activeListingId: string | null = null;
        let listingPriceCents: number | null = null;
        for (const lst of previewStore.listings.values()) {
          if (lst.itemId === item.id && lst.status === 'open') {
            activeListingId = lst.id;
            listingPriceCents = lst.priceCents;
            break;
          }
        }
        return {
          id: item.id,
          serial_code: item.serialCode,
          item_type: item.itemType,
          title: item.title,
          rarity: item.rarity,
          status: item.status,
          metadata: item.metadata,
          listing_id: activeListingId,
          listing_price_cents: listingPriceCents,
        };
      });
      res.json({ items });
      return;
    }

    const { data, error } = await supabaseAdmin!
      .from('paid_items')
      .select('id, serial_code, item_type, title, rarity, status, metadata')
      .eq('owner_id', req.authUserId!)
      .neq('status', 'burned')
      .order('created_at', { ascending: false });
    if (error) {
      res.status(500).json({ error: 'VAULT_FETCH_FAILED' });
      return;
    }

    const items = data ?? [];
    const listedIds = items.filter((i) => i.status === 'listed').map((i) => i.id);
    const listingByItem = new Map<string, { id: string; price_cents: number }>();
    if (listedIds.length > 0) {
      const { data: openListings } = await supabaseAdmin!
        .from('paid_market_listings')
        .select('id, item_id, price_cents')
        .in('item_id', listedIds)
        .eq('status', 'open');
      if (openListings) {
        for (const lst of openListings) {
          listingByItem.set(lst.item_id, { id: lst.id, price_cents: Number(lst.price_cents) });
        }
      }
    }

    res.json({
      items: items.map((item) => {
        const lst = listingByItem.get(item.id);
        return {
          ...item,
          listing_id: lst?.id ?? null,
          listing_price_cents: lst?.price_cents ?? null,
        };
      }),
    });
  });

  router.get('/market/listings', optionalAuth, async (_req, res) => {
    if (previewStore) {
      const listings = previewStore.getOpenMarketListings().map((l) => ({
        id: l.id,
        item_id: l.itemId,
        seller_id: l.sellerId,
        seller_username: l.sellerUsername,
        price_cents: l.priceCents,
        status: l.status,
        serial_code: l.serialCode,
        item_type: l.itemType,
        title: l.title,
        rarity: l.rarity,
        metadata: l.metadata,
      }));
      res.json({ listings });
      return;
    }

    if (!supabaseAdmin) {
      res.status(503).json({ error: 'PAID_BACKEND_NOT_CONFIGURED' });
      return;
    }

    const { data, error } = await supabaseAdmin
      .from('paid_market_listings')
      .select(
        'id, item_id, seller_id, price_cents, status, created_at, paid_items(serial_code, item_type, title, rarity, metadata), paid_accounts!paid_market_listings_seller_id_fkey(username, role)'
      )
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) {
      res.status(500).json({ error: 'MARKET_FETCH_FAILED' });
      return;
    }

    const rows = (data ?? [])
      .filter((row: Record<string, unknown>) => {
        const acct = row.paid_accounts as { role?: string } | null;
        return !acct || acct.role === 'player';
      })
      .map((row: Record<string, unknown>) => {
        const item = (row.paid_items as {
          serial_code?: string;
          item_type?: PaidItemType;
          title?: string;
          rarity?: PaidItem['rarity'];
          metadata?: Record<string, string | number>;
        } | null) ?? {};
        const seller = (row.paid_accounts as { username?: string } | null) ?? {};
        return {
          id: row.id,
          item_id: row.item_id,
          seller_id: row.seller_id,
          seller_username: seller.username ?? 'Commander',
          price_cents: Number(row.price_cents),
          status: row.status,
          serial_code: item.serial_code ?? '',
          item_type: item.item_type ?? 'command_emblem',
          title: item.title || item.serial_code || 'Item',
          rarity: item.rarity ?? 'common',
          metadata: item.metadata ?? {},
        };
      });

    res.json({ listings: rows });
  });

  router.post('/market/list', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const body = assertPlainObject(req.body);
      const itemId = validateUuid(body.itemId, 'itemId');
      const priceCents = validatePositiveInt(body.priceCents, 100, 10_000_000, 'priceCents');

      if (previewStore) {
        const listing = previewStore.createMarketListing(req.authUserId!, itemId, priceCents);
        res.status(201).json({ ok: true, listingId: listing.id, itemId: listing.itemId, priceCents: listing.priceCents });
        return;
      }

      const { data, error } = await supabaseAdmin!.rpc('paid_create_market_listing', {
        p_item_id: itemId,
        p_seller_id: req.authUserId!,
        p_price_cents: priceCents,
      });
      if (error) {
        res.status(409).json({ error: error.message });
        return;
      }
      res.status(201).json(data);
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(400).json({ error: 'MARKET_LIST_FAILED' });
    }
  });

  router.post('/market/cancel', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const body = assertPlainObject(req.body);
      const listingId = validateUuid(body.listingId, 'listingId');

      if (previewStore) {
        const cancelled = previewStore.cancelMarketListing(req.authUserId!, listingId);
        res.json({ ok: true, listingId: cancelled.id, itemId: cancelled.itemId });
        return;
      }

      const { data, error } = await supabaseAdmin!.rpc('paid_cancel_market_listing', {
        p_listing_id: listingId,
        p_seller_id: req.authUserId!,
      });
      if (error) {
        res.status(409).json({ error: error.message });
        return;
      }
      res.json(data);
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(400).json({ error: 'MARKET_CANCEL_FAILED' });
    }
  });

  router.post('/market/buy', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const body = assertPlainObject(req.body);
      const listingId = validateUuid(body.listingId, 'listingId');
      const idempotencyKey = validateIdempotencyKey(
        req.headers['idempotency-key'] ?? body.idempotencyKey
      );

      if (previewStore) {
        const sold = previewStore.buyMarketListing(listingId, req.authUserId!, idempotencyKey);
        const buyerAcct = previewStore.accounts.get(req.authUserId!)!;
        res.json({
          ok: true,
          listingId: sold.id,
          itemId: sold.itemId,
          buyerBalanceCents: buyerAcct.balanceCents,
        });
        return;
      }

      const { data, error } = await supabaseAdmin!.rpc('paid_buy_market_listing', {
        p_listing_id: listingId,
        p_buyer_id: req.authUserId!,
        p_idempotency_key: idempotencyKey,
      });
      if (error) {
        res.status(409).json({ error: error.message });
        return;
      }
      res.json(data);
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(400).json({ error: 'MARKET_BUY_FAILED' });
    }
  });

  router.post('/internal/cron/tick', requireCronSecret, async (_req, res) => {
    if (previewStore) {
      res.json(previewStore.processTournamentLifecycle(Date.now()));
      return;
    }
    if (!supabaseAdmin) {
      res.status(503).json({ error: 'PAID_BACKEND_NOT_CONFIGURED' });
      return;
    }
    const { data, error } = await supabaseAdmin.rpc('paid_process_tournament_lifecycle');
    if (error) {
      res.status(500).json({ error: error.message });
      return;
    }
    res.json(data);
  });

  router.post('/internal/reconcile', requireCronSecret, async (req, res) => {
    try {
      const body = assertPlainObject(req.body);
      const actualTreasuryCents = validatePositiveInt(body.actualTreasuryCents, 0, 10_000_000_000, 'actualTreasuryCents');
      if (previewStore) {
        res.json(previewStore.reconcileTreasury(actualTreasuryCents));
        return;
      }
      if (!supabaseAdmin) {
        res.status(503).json({ error: 'PAID_BACKEND_NOT_CONFIGURED' });
        return;
      }
      const { data, error } = await supabaseAdmin.rpc('paid_reconcile_treasury', {
        p_actual_treasury_cents: actualTreasuryCents,
      });
      if (error) {
        res.status(500).json({ error: error.message });
        return;
      }
      res.json(data);
    } catch (err) {
      if (err instanceof ValidationError) {
        res.status(err.status).json({ error: err.code, message: err.message });
        return;
      }
      res.status(400).json({ error: 'RECONCILE_FAILED' });
    }
  });

  return router;
}

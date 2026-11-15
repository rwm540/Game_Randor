import 'dotenv/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { DEFAULT_CREST_ID, isValidCrestId } from './src/game/crests';
import {
  BASE_COIN_PRICE_USD,
  applyCoinPurchase,
  calculateNextCoinPrice,
  spendWalletCoins,
} from './src/game/economy';
import { CoinMarketState, Resources, WalletProfile } from './src/game/types';
import {
  deriveWalletSessionSecret,
  isValidUsername,
  normalizeWalletAddress,
  parseCookies,
  sanitizeUsername,
  signSessionToken,
  verifySessionToken,
} from './src/utils/security';
import {
  POLYGON_CHAIN_ID_DEC,
  POLYGON_CHAIN_ID_HEX,
  PolygonTxObject,
  PolygonTxReceipt,
  normalizeTxHash,
  verifyPolygonPaymentReceipt,
} from './src/utils/polygon';

const PORT = 3000;
const SESSION_COOKIE_NAME = 'rts_session';
const DATA_DIR = path.resolve(process.cwd(), '.data');
const WALLETS_FILE = path.join(DATA_DIR, 'wallets.json');
const SECRET_FILE = path.join(DATA_DIR, '.hmac_secret');

function loadOrCreateHmacSecret(): string {
  const fromEnv = process.env.SESSION_HMAC_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 32) return fromEnv;
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const saved = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const HMAC_SECRET = loadOrCreateHmacSecret();

// Read Supabase credentials strictly from environment variables (.env) — never hardcode keys
const SUPABASE_URL = process.env.SUPABASE_URL?.trim() || '';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
  '';

const POLYGON_RPC_URL = process.env.POLYGON_RPC_URL?.trim() || 'https://polygon-rpc.com';
const POLYGON_TREASURY_ADDRESS = (
  process.env.POLYGON_TREASURY_ADDRESS?.trim() || '0x742d35Cc6634C0532925a3b844Bc454e4438f44e'
).toLowerCase();
const POLYGON_USDC_CONTRACT = (
  process.env.POLYGON_USDC_CONTRACT?.trim() || '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359'
).toLowerCase();
const POLYGON_MIN_POL_WEI = (() => {
  try {
    return BigInt(process.env.POLYGON_MIN_POL_WEI?.trim() || '10000000000000000000');
  } catch {
    return 10_000_000_000_000_000_000n;
  }
})();

const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      })
    : null;

interface FallbackRecord {
  profile: WalletProfile;
  resources: Resources;
  popCap: number;
}

const fallbackStore = new Map<string, FallbackRecord>();

function loadFallbackStore(): void {
  try {
    if (fs.existsSync(WALLETS_FILE)) {
      const raw = fs.readFileSync(WALLETS_FILE, 'utf8');
      const items = JSON.parse(raw) as Array<FallbackRecord | WalletProfile>;
      for (const item of items) {
        if ('profile' in item && item.profile?.walletAddress) {
          fallbackStore.set(item.profile.walletAddress.toLowerCase(), item);
        } else if ('walletAddress' in item && item.walletAddress) {
          fallbackStore.set(item.walletAddress.toLowerCase(), {
            profile: item,
            resources: { water: 280, wheat: 280, wood: 340, stone: 280 },
            popCap: 20,
          });
        }
      }
    }
  } catch {
    // Ignore read errors on first run
  }
}

function saveFallbackStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(WALLETS_FILE, JSON.stringify([...fallbackStore.values()], null, 2), 'utf8');
  } catch {
    // Ignore write errors in read-only filesystems
  }
}

loadFallbackStore();

let loggedMissingSchema = false;
let missingSchemaUntil = 0;
function isMissingRpcError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code || '';
  const msg = (error.message || '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}
function shouldAttemptSupabase(): boolean {
  return Boolean(supabase) && Date.now() > missingSchemaUntil;
}
function markSchemaMissing(): void {
  missingSchemaUntil = Date.now() + 30_000;
  if (!loggedMissingSchema) {
    loggedMissingSchema = true;
    console.warn('[Supabase] RPC functions missing. Execute Query.sql in Supabase SQL Editor.');
  }
}

let marketTick = 1;
let marketState: CoinMarketState = {
  basePriceUsd: BASE_COIN_PRICE_USD,
  currentPriceUsd: 0.42,
  discountPct: 16,
  trend: 'down',
  history: [0.5, 0.48, 0.45, 0.42],
  updatedAt: Date.now(),
};

setInterval(() => {
  marketTick += 1;
  const next = calculateNextCoinPrice(marketState.currentPriceUsd, marketTick);
  marketState = {
    basePriceUsd: BASE_COIN_PRICE_USD,
    currentPriceUsd: next.nextPrice,
    discountPct: next.discountPct,
    trend: next.trend,
    history: [...marketState.history.slice(-15), next.nextPrice],
    updatedAt: Date.now(),
  };
}, 4500);

function setSessionCookie(res: express.Response, walletAddress: string): void {
  const token = signSessionToken(walletAddress, HMAC_SECRET);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function getAuthenticatedWallet(req: express.Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const fromCookie = verifySessionToken(cookies[SESSION_COOKIE_NAME], HMAC_SECRET);
  if (fromCookie) return fromCookie;
  return null;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  // Global security headers (anti-XSS / clickjacking / MIME sniffing)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  app.get('/api/market', (_req, res) => {
    res.json(marketState);
  });

  app.get('/api/storage-status', (_req, res) => {
    res.json({
      supabaseConfigured: Boolean(supabase),
      schemaWarning: loggedMissingSchema,
    });
  });

  app.get('/api/live/config', (_req, res) => {
    res.json({
      polygonChainId: POLYGON_CHAIN_ID_DEC,
      polygonChainHex: POLYGON_CHAIN_ID_HEX,
      networkName: 'Polygon Mainnet',
      treasuryAddress: POLYGON_TREASURY_ADDRESS,
      usdcContract: POLYGON_USDC_CONTRACT,
      entryFeeUsd: 5.0,
      minPolWei: POLYGON_MIN_POL_WEI.toString(),
    });
  });

  // Restore ONLY the authenticated caller's own virtual balance & resources
  app.get('/api/wallet/me', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.json({ authenticated: false, profile: null, resources: null });
      return;
    }

    if (shouldAttemptSupabase() && supabase) {
      const secret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { data, error } = await supabase.rpc('rts_get_my_state', {
        p_wallet_address: authedWallet,
        p_session_secret: secret,
      });
      if (!error && data) {
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ authenticated: true, profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }
      if (isMissingRpcError(error)) {
        markSchemaMissing();
      }
    }

    const rec = fallbackStore.get(authedWallet);
    if (!rec) {
      res.json({ authenticated: false, profile: null, resources: null });
      return;
    }
    res.json({ authenticated: true, profile: rec.profile, resources: rec.resources, storage: 'local-fallback' });
  });

  app.post('/api/wallet/register', async (req, res) => {
    const cleanUsername = sanitizeUsername(req.body?.username);
    if (!isValidUsername(cleanUsername)) {
      res.status(400).json({ error: 'نام کاربری نامعتبر است (۲ تا ۲۴ کاراکتر مجاز).' });
      return;
    }

    const cleanWallet = normalizeWalletAddress(req.body?.walletAddress);
    if (!cleanWallet) {
      res.status(400).json({ error: 'آدرس کیف پول معتبر نیست.' });
      return;
    }

    const rawProvider = req.body?.providerType;
    const providerType =
      rawProvider === 'metamask'
        ? 'metamask'
        : rawProvider === 'trustwallet'
          ? 'trustwallet'
          : 'local-web3';
    const selectedCrest = isValidCrestId(req.body?.selectedCrest)
      ? req.body.selectedCrest
      : DEFAULT_CREST_ID;
    const sessionSecret = deriveWalletSessionSecret(cleanWallet, HMAC_SECRET);

    if (shouldAttemptSupabase() && supabase) {
      const { data, error } = await supabase.rpc('rts_register_wallet', {
        p_username: cleanUsername,
        p_wallet_address: cleanWallet,
        p_provider_type: providerType,
        p_session_secret: sessionSecret,
        p_selected_crest: selectedCrest,
      });

      if (!error && data) {
        setSessionCookie(res, cleanWallet);
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }

      if (isMissingRpcError(error)) {
        markSchemaMissing();
      } else if (error) {
        res.status(403).json({ error: 'ثبت کیف پول رد شد.' });
        return;
      }
    }

    const existing = fallbackStore.get(cleanWallet);
    const rec: FallbackRecord = existing
      ? {
          ...existing,
          profile: {
            ...existing.profile,
            username: cleanUsername,
            providerType,
            selectedCrest,
            earnedCoins: Number(existing.profile.earnedCoins ?? 0),
            earnedUsd: Number(existing.profile.earnedUsd ?? 0),
            liveEntryPaid: Boolean(existing.profile.liveEntryPaid),
            liveEntryTxHash: existing.profile.liveEntryTxHash ?? null,
          },
        }
      : {
          profile: {
            username: cleanUsername,
            walletAddress: cleanWallet,
            providerType,
            selectedCrest,
            coinBalance: 6,
            earnedCoins: 0,
            earnedUsd: 0,
            totalUsdSpent: 0,
            liveEntryPaid: false,
            liveEntryTxHash: null,
            purchases: [],
            createdAt: new Date().toISOString(),
          },
          resources: { water: 280, wheat: 280, wood: 340, stone: 280 },
          popCap: 20,
        };

    fallbackStore.set(cleanWallet, rec);
    saveFallbackStore();
    setSessionCookie(res, cleanWallet);
    res.json({ profile: rec.profile, resources: rec.resources, storage: 'local-fallback' });
  });

  app.post('/api/wallet/crest', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.status(401).json({ error: 'ابتدا کیف پول خود را متصل کنید.' });
      return;
    }
    const rawCrest = req.body?.selectedCrest;
    if (!isValidCrestId(rawCrest)) {
      res.status(400).json({ error: 'شناسه پرچم انتخاب‌شده معتبر نیست.' });
      return;
    }

    if (shouldAttemptSupabase() && supabase) {
      const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { data, error } = await supabase.rpc('rts_update_crest', {
        p_wallet_address: authedWallet,
        p_session_secret: sessionSecret,
        p_selected_crest: rawCrest,
      });
      if (!error && data) {
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }
      if (isMissingRpcError(error)) {
        markSchemaMissing();
      } else if (error) {
        res.status(400).json({ error: 'خطا در به‌روزرسانی پرچم فرماندهی.' });
        return;
      }
    }

    const rec = fallbackStore.get(authedWallet);
    if (!rec) {
      res.status(404).json({ error: 'کیف پول یافت نشد.' });
      return;
    }
    rec.profile = { ...rec.profile, selectedCrest: rawCrest };
    fallbackStore.set(authedWallet, rec);
    saveFallbackStore();
    res.json({ profile: rec.profile, storage: 'local-fallback' });
  });

  app.post('/api/live/verify-polygon-entry', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.status(401).json({ error: 'ابتدا نام کاربری و کیف پول خود را متصل کنید.' });
      return;
    }

    const txHash = normalizeTxHash(req.body?.txHash);
    if (!txHash) {
      res.status(400).json({ error: 'فرمت هش تراکنش Polygon (0x...) معتبر نیست.' });
      return;
    }

    // Prevent reusing the same txHash across different wallet accounts
    for (const [wAddr, rec] of fallbackStore.entries()) {
      if (rec.profile.liveEntryTxHash === txHash && wAddr !== authedWallet) {
        res.status(409).json({ error: 'این تراکنش قبلاً برای حساب دیگری ثبت شده است.' });
        return;
      }
    }

    try {
      const rpcCall = async <T,>(method: string, params: unknown[]): Promise<T | null> => {
        const resp = await fetch(POLYGON_RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        });
        if (!resp.ok) return null;
        const json = (await resp.json()) as { result?: T | null };
        return json.result ?? null;
      };

      const [tx, receipt] = await Promise.all([
        rpcCall<PolygonTxObject>('eth_getTransactionByHash', [txHash]),
        rpcCall<PolygonTxReceipt>('eth_getTransactionReceipt', [txHash]),
      ]);

      const check = verifyPolygonPaymentReceipt({
        tx,
        receipt,
        treasuryAddress: POLYGON_TREASURY_ADDRESS,
        usdcContract: POLYGON_USDC_CONTRACT,
        minNativeWei: POLYGON_MIN_POL_WEI,
        expectedSender: authedWallet,
      });

      if (!check.ok) {
        res.status(400).json({ error: check.reason || 'تراکنش Polygon تایید نشد.' });
        return;
      }

      if (shouldAttemptSupabase() && supabase) {
        const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
        const { data, error } = await supabase.rpc('rts_mark_live_entry_paid', {
          p_wallet_address: authedWallet,
          p_session_secret: sessionSecret,
          p_tx_hash: txHash,
        });
        if (!error && data) {
          const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
          res.json({
            profile,
            resources: resources ?? null,
            method: check.method,
            storage: 'supabase',
          });
          return;
        }
        if (isMissingRpcError(error)) {
          markSchemaMissing();
        } else if (error) {
          res.status(400).json({ error: 'هش تراکنش قبلاً ثبت شده یا نامعتبر است.' });
          return;
        }
      }

      const rec = fallbackStore.get(authedWallet);
      if (!rec) {
        res.status(404).json({ error: 'کیف پول یافت نشد.' });
        return;
      }
      rec.profile = {
        ...rec.profile,
        liveEntryPaid: true,
        liveEntryTxHash: txHash,
        purchases: [
          {
            id: `entry_${Date.now()}`,
            txType: 'live_entry',
            coinsBought: 0,
            pricePerCoinUsd: 0.5,
            totalUsd: 5,
            chainTxHash: txHash,
            timestamp: new Date().toISOString(),
          },
          ...rec.profile.purchases.slice(0, 19),
        ],
      };
      fallbackStore.set(authedWallet, rec);
      saveFallbackStore();
      res.json({ profile: rec.profile, method: check.method, storage: 'local-fallback' });
    } catch {
      res.status(502).json({ error: 'ارتباط با شبکه Polygon برقرار نشد. لطفاً دوباره تلاش کنید.' });
    }
  });

  // Automatically credit earned battle coins ($0.50 per coin) to authenticated Live player's wallet & database ledger
  app.post('/api/live/earn', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.status(401).json({ error: 'ابتدا نام کاربری و کیف پول خود را متصل کنید.' });
      return;
    }

    const coinsEarned = Math.floor(Number(req.body?.coinsEarned));
    if (!Number.isFinite(coinsEarned) || coinsEarned <= 0 || coinsEarned > 500) {
      res.status(400).json({ error: 'مقدار کوین جایزه نامعتبر است.' });
      return;
    }

    if (shouldAttemptSupabase() && supabase) {
      const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { data, error } = await supabase.rpc('rts_earn_live_coins', {
        p_wallet_address: authedWallet,
        p_session_secret: sessionSecret,
        p_coins_earned: coinsEarned,
      });
      if (!error && data) {
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }
      if (isMissingRpcError(error)) {
        markSchemaMissing();
      } else if (error) {
        res.status(403).json({ error: 'ثبت درآمد لایو نیازمند تایید پرداخت ورودی ۵ دلاری Polygon است.' });
        return;
      }
    }

    const rec = fallbackStore.get(authedWallet);
    if (!rec) {
      res.status(404).json({ error: 'کیف پول یافت نشد.' });
      return;
    }
    if (!rec.profile.liveEntryPaid) {
      res.status(403).json({ error: 'حساب لایو فعال نیست (ورودی ۵ دلار Polygon پرداخت نشده است).' });
      return;
    }

    const usdValue = Math.round(coinsEarned * 0.5 * 100) / 100;
    rec.profile = {
      ...rec.profile,
      coinBalance: rec.profile.coinBalance + coinsEarned,
      earnedCoins: Number(rec.profile.earnedCoins ?? 0) + coinsEarned,
      earnedUsd: Math.round((Number(rec.profile.earnedUsd ?? 0) + usdValue) * 100) / 100,
      purchases: [
        {
          id: `earn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          txType: 'earned_reward',
          coinsBought: coinsEarned,
          pricePerCoinUsd: 0.5,
          totalUsd: usdValue,
          timestamp: new Date().toISOString(),
        },
        ...rec.profile.purchases.slice(0, 19),
      ],
    };
    fallbackStore.set(authedWallet, rec);
    saveFallbackStore();
    res.json({ profile: rec.profile, storage: 'local-fallback' });
  });

  app.post('/api/wallet/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({ ok: true });
  });

  app.post('/api/wallet/buy', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.status(401).json({ error: 'ابتدا کیف پول خود را متصل کنید.' });
      return;
    }

    const coinsToBuy = Math.floor(Number(req.body?.coinsToBuy));
    if (!Number.isFinite(coinsToBuy) || coinsToBuy <= 0 || coinsToBuy > 100000) {
      res.status(400).json({ error: 'مقدار کوین نامعتبر است.' });
      return;
    }

    const requestedPrice = Number(req.body?.pricePerCoinUsd);
    const effectivePrice =
      Number.isFinite(requestedPrice) && requestedPrice >= 0.25 && requestedPrice <= 0.5
        ? Math.round(requestedPrice * 100) / 100
        : marketState.currentPriceUsd;

    if (shouldAttemptSupabase() && supabase) {
      const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { data, error } = await supabase.rpc('rts_buy_coins', {
        p_wallet_address: authedWallet,
        p_session_secret: sessionSecret,
        p_coins_to_buy: coinsToBuy,
        p_price_per_coin_usd: effectivePrice,
      });

      if (!error && data) {
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }

      if (isMissingRpcError(error)) {
        markSchemaMissing();
      } else if (error) {
        res.status(400).json({ error: 'خطا در خرید کوین.' });
        return;
      }
    }

    const rec = fallbackStore.get(authedWallet);
    if (!rec) {
      res.status(404).json({ error: 'کیف پول یافت نشد.' });
      return;
    }

    const { updatedProfile, receipt } = applyCoinPurchase(
      rec.profile,
      coinsToBuy,
      effectivePrice
    );
    rec.profile = updatedProfile;
    fallbackStore.set(authedWallet, rec);
    saveFallbackStore();
    res.json({ profile: updatedProfile, receipt, storage: 'local-fallback' });
  });

  app.post('/api/wallet/spend', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.status(401).json({ error: 'ابتدا کیف پول خود را متصل کنید.' });
      return;
    }

    const coinCost = Math.floor(Number(req.body?.coinCost));
    if (!Number.isFinite(coinCost) || coinCost <= 0 || coinCost > 1000) {
      res.status(400).json({ error: 'مقدار هزینه کوین نامعتبر است.' });
      return;
    }

    if (shouldAttemptSupabase() && supabase) {
      const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { data, error } = await supabase.rpc('rts_spend_coins', {
        p_wallet_address: authedWallet,
        p_session_secret: sessionSecret,
        p_coin_cost: coinCost,
      });

      if (!error && data) {
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }

      if (isMissingRpcError(error)) {
        markSchemaMissing();
      } else if (error) {
        res.status(400).json({ error: 'موجودی کوین کافی نیست.' });
        return;
      }
    }

    const rec = fallbackStore.get(authedWallet);
    if (!rec) {
      res.status(404).json({ error: 'کیف پول یافت نشد.' });
      return;
    }

    const result = spendWalletCoins(rec.profile, coinCost);
    if (!result.ok) {
      res.status(400).json({ error: 'موجودی کوین کافی نیست.' });
      return;
    }
    rec.profile = result.updatedProfile;
    fallbackStore.set(authedWallet, rec);
    saveFallbackStore();
    res.json({ profile: rec.profile, storage: 'local-fallback' });
  });

  // Sync ONLY the authenticated user's own virtual resources & match summary
  app.post('/api/resources/sync', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const water = Math.max(0, Math.min(999999, Math.round(Number(req.body?.water) || 0)));
    const wheat = Math.max(0, Math.min(999999, Math.round(Number(req.body?.wheat) || 0)));
    const wood = Math.max(0, Math.min(999999, Math.round(Number(req.body?.wood) || 0)));
    const stone = Math.max(0, Math.min(999999, Math.round(Number(req.body?.stone) || 0)));
    const popCap = Math.max(8, Math.min(500, Math.round(Number(req.body?.popCap) || 20)));
    const elapsedSeconds = Math.max(0, Math.round(Number(req.body?.elapsedSeconds) || 0));
    const unitsTrained = Math.max(0, Math.round(Number(req.body?.unitsTrained) || 0));
    const enemyDefeated = Math.max(0, Math.round(Number(req.body?.enemyUnitsDefeated) || 0));
    const buildingsBuilt = Math.max(0, Math.round(Number(req.body?.buildingsConstructed) || 0));
    const outcome =
      req.body?.outcome === 'victory' || req.body?.outcome === 'defeat'
        ? req.body.outcome
        : 'none';
    const mapSeed = Math.max(0, Math.round(Number(req.body?.mapSeed) || 0));
    const difficulty =
      req.body?.difficulty === 'normal' ||
      req.body?.difficulty === 'hard' ||
      req.body?.difficulty === 'brutal'
        ? req.body.difficulty
        : 'hard';
    const enemyCount = Math.max(1, Math.min(12, Math.round(Number(req.body?.enemyCount) || 3)));

    if (shouldAttemptSupabase() && supabase) {
      const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { error } = await supabase.rpc('rts_sync_resources', {
        p_wallet_address: authedWallet,
        p_session_secret: sessionSecret,
        p_water: water,
        p_wheat: wheat,
        p_wood: wood,
        p_stone: stone,
        p_pop_cap: popCap,
        p_elapsed_seconds: elapsedSeconds,
        p_units_trained: unitsTrained,
        p_enemy_defeated: enemyDefeated,
        p_buildings_built: buildingsBuilt,
        p_outcome: outcome,
        p_map_seed: mapSeed,
        p_difficulty: difficulty,
        p_enemy_count: enemyCount,
      });

      if (!error) {
        res.json({ ok: true, storage: 'supabase' });
        return;
      }
      if (isMissingRpcError(error)) {
        markSchemaMissing();
      } else if (error) {
        res.status(400).json({ error: 'Resource sync failed' });
        return;
      }
    }

    const rec = fallbackStore.get(authedWallet);
    if (rec) {
      rec.resources = { water, wheat, wood, stone };
      rec.popCap = popCap;
      fallbackStore.set(authedWallet, rec);
      saveFallbackStore();
    }
    res.json({ ok: true, storage: 'local-fallback' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Realm Tactics 2D RTS listening on http://localhost:${PORT} (Supabase: ${supabase ? 'configured via .env' : 'local fallback'})`
    );
  });
}

startServer();

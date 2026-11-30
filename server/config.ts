import crypto from 'node:crypto';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export interface ServerSecurityConfig {
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  sessionHmacSecret: string;
  allowedOrigins: string[];
  cronSecret: string;
  adminUserIds: Set<string>;
  polygonChainId: 137 | 80002;
  polygonRpcUrl: string;
  polygonTreasuryAddress: string;
  polygonUsdcContract: string;
  polygonPayoutSignerPrivateKey: string;
  depositMinCents: number;
  withdrawalMinCents: number;
  withdrawalDailyLimitCents: number;
  withdrawalReviewThresholdCents: number;
  withdrawalReviewDelayHours: number;
}

function parseCentsEnv(raw: string | undefined, fallbackUsd: number, minUsd: number, maxUsd: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < minUsd || num > maxUsd) {
    return Math.round(fallbackUsd * 100);
  }
  return Math.round(num * 100);
}

export function loadServerSecurityConfig(env: NodeJS.ProcessEnv = process.env): ServerSecurityConfig {
  const chainRaw = Number(env.POLYGON_CHAIN_ID || '80002');
  const polygonChainId: 137 | 80002 = chainRaw === 137 ? 137 : 80002;
  const polygonRpcUrl =
    polygonChainId === 137
      ? (env.POLYGON_RPC_URL || '').trim()
      : (env.POLYGON_TESTNET_RPC_URL || env.POLYGON_RPC_URL || 'https://rpc-amoy.polygon.technology').trim();

  const allowedOrigins = (env.ALLOWED_ORIGINS || env.APP_URL || 'http://localhost:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const adminUserIds = new Set(
    (env.ADMIN_USER_IDS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  return {
    supabaseUrl: (env.SUPABASE_URL || '').trim(),
    supabaseServiceRoleKey: (env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
    sessionHmacSecret: (env.SESSION_HMAC_SECRET || '').trim() || EPHEMERAL_SESSION_SECRET,
    allowedOrigins,
    cronSecret: (env.CRON_SECRET || '').trim(),
    adminUserIds,
    polygonChainId,
    polygonRpcUrl,
    polygonTreasuryAddress: (env.POLYGON_TREASURY_ADDRESS || '').trim().toLowerCase(),
    polygonUsdcContract: (env.POLYGON_USDC_CONTRACT || '0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582').trim().toLowerCase(),
    polygonPayoutSignerPrivateKey: (env.POLYGON_PAYOUT_SIGNER_PRIVATE_KEY || '').trim(),
    depositMinCents: parseCentsEnv(env.DEPOSIT_MIN_USD, 5, 5, 1000),
    withdrawalMinCents: parseCentsEnv(env.WITHDRAWAL_MIN_USD, 1, 1, 100),
    withdrawalDailyLimitCents: parseCentsEnv(env.WITHDRAWAL_DAILY_LIMIT_USD, 2000, 100, 2000),
    withdrawalReviewThresholdCents: parseCentsEnv(env.WITHDRAWAL_REVIEW_THRESHOLD_USD, 1500, 100, 2000),
    withdrawalReviewDelayHours: Math.max(1, Math.min(48, Math.trunc(Number(env.WITHDRAWAL_REVIEW_DELAY_HOURS || '6')) || 6)),
  };
}

export function getSafePublicChainSummary(cfg: ServerSecurityConfig): {
  chainId: 137 | 80002;
  isTestnet: boolean;
  treasuryAddress: string | null;
  usdcContract: string;
  treasuryConfigured: boolean;
  payoutSignerConfigured: boolean;
  depositMinUsd: number;
  withdrawalMinUsd: number;
  withdrawalDailyLimitUsd: number;
} {
  const treasuryConfigured = /^0x[a-f0-9]{40}$/.test(cfg.polygonTreasuryAddress);
  return {
    chainId: cfg.polygonChainId,
    isTestnet: cfg.polygonChainId === 80002,
    treasuryAddress: treasuryConfigured ? cfg.polygonTreasuryAddress : null,
    usdcContract: cfg.polygonUsdcContract,
    treasuryConfigured,
    payoutSignerConfigured: /^0x[a-fA-F0-9]{64}$/.test(cfg.polygonPayoutSignerPrivateKey),
    depositMinUsd: cfg.depositMinCents / 100,
    withdrawalMinUsd: cfg.withdrawalMinCents / 100,
    withdrawalDailyLimitUsd: cfg.withdrawalDailyLimitCents / 100,
  };
}

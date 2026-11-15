import crypto from 'node:crypto';

const WALLET_REGEX = /^0x[a-fA-F0-9]{40}$/;

/**
 * Sanitizes a user-provided display username to prevent XSS and SQL metacharacter injection.
 */
export function sanitizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/[<>"'`&/\\;]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 24);
}

export function isValidUsername(cleanUsername: string): boolean {
  return cleanUsername.length >= 2 && cleanUsername.length <= 24;
}

export function normalizeWalletAddress(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  return WALLET_REGEX.test(trimmed) ? trimmed : null;
}

/**
 * Derives a cryptographic per-wallet secret on the server using HMAC-SHA256
 * so only the backend holding SESSION_HMAC_SECRET can invoke Supabase RPCs for that wallet.
 */
export function deriveWalletSessionSecret(walletAddress: string, hmacSecret: string): string {
  return crypto
    .createHmac('sha256', hmacSecret)
    .update(`rts_wallet_v1:${walletAddress.toLowerCase()}`)
    .digest('hex');
}

export function signSessionToken(walletAddress: string, hmacSecret: string): string {
  const payload = walletAddress.toLowerCase();
  const sig = crypto
    .createHmac('sha256', hmacSecret)
    .update(`cookie:${payload}`)
    .digest('hex');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: unknown, hmacSecret: string): string | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [wallet, providedSig] = parts;
  const cleanWallet = normalizeWalletAddress(wallet);
  if (!cleanWallet) return null;
  const expectedSig = crypto
    .createHmac('sha256', hmacSecret)
    .update(`cookie:${cleanWallet}`)
    .digest('hex');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length) return null;
  return crypto.timingSafeEqual(a, b) ? cleanWallet : null;
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    out[key] = decodeURIComponent(val);
  }
  return out;
}

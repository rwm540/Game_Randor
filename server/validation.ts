const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const DEMO_CONTAMINATION_KEYS = new Set([
  'demo',
  'demomode',
  'demodata',
  'demobalance',
  'demoitems',
  'demoscore',
  'gamedollars',
  'factionresources',
  'demoplayername',
  'clientbalance',
  'clientscore',
  'clientwinner',
  'clientpayout',
]);

const DEMO_STRING_PREFIXES = ['demo_', 'demo:', 'local_', 'randor_demo'];

export class ValidationError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function assertPlainObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ValidationError('INVALID_BODY', 'Expected a JSON object payload.');
  }
  return value as Record<string, unknown>;
}

export function assertNoUnsafeKeysOrOperators(value: unknown, depth = 0): void {
  if (depth > 8) {
    throw new ValidationError('PAYLOAD_TOO_DEEP', 'Nested object depth limit exceeded.');
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      assertNoUnsafeKeysOrOperators(item, depth + 1);
    }
    return;
  }
  if (typeof value === 'object' && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(k) || k.startsWith('$')) {
        throw new ValidationError('FORBIDDEN_KEY_OR_OPERATOR', 'Unsafe key or query operator rejected.');
      }
      assertNoUnsafeKeysOrOperators(v, depth + 1);
    }
  }
}

export function assertNoDemoContamination(value: unknown, depth = 0): void {
  if (depth > 8) return;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'demo' || DEMO_STRING_PREFIXES.some((p) => normalized.startsWith(p))) {
      throw new ValidationError(
        'DEMO_PAID_ISOLATION_VIOLATION',
        'Demo mode data, items, or currencies cannot enter paid-mode endpoints.',
        403
      );
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      assertNoDemoContamination(item, depth + 1);
    }
    return;
  }
  if (typeof value === 'object' && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      const normalizedKey = k.trim().toLowerCase();
      if (DEMO_CONTAMINATION_KEYS.has(normalizedKey)) {
        throw new ValidationError(
          'DEMO_PAID_ISOLATION_VIOLATION',
          `Field "${k}" is forbidden on paid-mode endpoints.`,
          403
        );
      }
      assertNoDemoContamination(v, depth + 1);
    }
  }
}

export function validateWalletAddress(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new ValidationError('INVALID_WALLET_ADDRESS', 'Wallet address must be a string.');
  }
  const normalized = raw.trim().toLowerCase();
  if (!/^0x[a-f0-9]{40}$/.test(normalized)) {
    throw new ValidationError('INVALID_WALLET_ADDRESS', 'Invalid Polygon wallet address format.');
  }
  return normalized;
}

export function validateTxHash(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new ValidationError('INVALID_TX_HASH', 'Transaction hash must be a string.');
  }
  const normalized = raw.trim().toLowerCase();
  if (!/^0x[a-f0-9]{64}$/.test(normalized)) {
    throw new ValidationError('INVALID_TX_HASH', 'Invalid Polygon transaction hash format.');
  }
  return normalized;
}

export function validateUuid(raw: unknown, field = 'id'): string {
  if (typeof raw !== 'string') {
    throw new ValidationError('INVALID_UUID', `${field} must be a UUID string.`);
  }
  const normalized = raw.trim().toLowerCase();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(normalized)) {
    throw new ValidationError('INVALID_UUID', `Invalid ${field} UUID format.`);
  }
  return normalized;
}

export function validatePositiveInt(raw: unknown, min: number, max: number, field: string): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < min || raw > max) {
    throw new ValidationError('INVALID_INTEGER_RANGE', `${field} must be an integer between ${min} and ${max}.`);
  }
  return raw;
}

export function validateIdempotencyKey(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new ValidationError('INVALID_IDEMPOTENCY_KEY', 'Idempotency key is required.');
  }
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_-]{8,80}$/.test(trimmed)) {
    throw new ValidationError('INVALID_IDEMPOTENCY_KEY', 'Idempotency key must be 8-80 safe characters.');
  }
  return trimmed;
}

export function validateSafeTitle(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new ValidationError('INVALID_TITLE', 'Title must be a string.');
  }
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 3 || trimmed.length > 80 || /[<>"'`&\\;]/.test(trimmed)) {
    throw new ValidationError('INVALID_TITLE', 'Title contains invalid characters or length.');
  }
  return trimmed;
}

export type WalletProviderId = 'metamask' | 'trust_wallet' | 'walletconnect';

export function validateWalletProvider(raw: unknown): WalletProviderId {
  if (raw === 'metamask' || raw === 'trust_wallet' || raw === 'walletconnect') {
    return raw;
  }
  throw new ValidationError('INVALID_WALLET_PROVIDER', 'Unsupported Web3 wallet provider.');
}

export function validateEvmSignature(raw: unknown): `0x${string}` {
  if (typeof raw !== 'string') {
    throw new ValidationError('INVALID_SIGNATURE', 'Signature must be a hex string.');
  }
  const trimmed = raw.trim();
  if (!/^0x[a-fA-F0-9]{128,132}$/.test(trimmed)) {
    throw new ValidationError('INVALID_SIGNATURE', 'Malformed EVM signature format.');
  }
  return trimmed as `0x${string}`;
}

import { WalletProviderId } from './web3Wallet';

export interface PaidHealthResponse {
  ok: boolean;
  mode: string;
  previewMode: boolean;
  chain: {
    chainId: 137 | 80002;
    isTestnet: boolean;
    treasuryAddress: string | null;
    usdcContract: string;
    treasuryConfigured: boolean;
    payoutSignerConfigured: boolean;
    depositMinUsd: number;
    withdrawalMinUsd: number;
    withdrawalDailyLimitUsd: number;
  };
}

export interface PaidUserSession {
  userId: string;
  walletAddress: string;
  username: string;
  role: 'player' | 'admin';
  provider: WalletProviderId;
  balanceCents: number;
}

export interface PaidAccountInfo {
  user_id: string;
  wallet_address: string;
  username: string;
  balance_cents: number;
  is_frozen: boolean;
}

export interface PaidLedgerEntry {
  id: string;
  entry_type: string;
  amount_cents: number;
  balance_after_cents: number;
  reference_type: string;
  reference_id: string;
  created_at: string;
}

export interface PaidTournamentRow {
  id: string;
  panel_number: number | null;
  title: string;
  entry_fee_cents: number;
  registration_closes_at: string;
  starts_at: string;
  ends_at: string;
  min_participants: number;
  max_participants: number;
  max_winners: number;
  prize_split_bps: number[];
  status: string;
  prize_pool_cents: number;
  participants_count: number;
  entered: boolean;
}

export type PaidItemType =
  | 'character_unit'
  | 'tank_unit'
  | 'coin_pack'
  | 'banner_skin'
  | 'castle_skin'
  | 'command_emblem'
  | 'siege_kit';

export interface VaultItemRow {
  id: string;
  serial_code: string;
  item_type: PaidItemType;
  title: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  status: 'inventory' | 'listed' | 'locked' | 'burned';
  metadata: Record<string, string | number>;
  listing_id: string | null;
  listing_price_cents: number | null;
}

export interface P2PMarketListingRow {
  id: string;
  item_id: string;
  seller_id: string;
  seller_username: string;
  price_cents: number;
  status: 'open';
  serial_code: string;
  item_type: PaidItemType;
  title: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  metadata: Record<string, string | number>;
}

// Keep session Bearer token strictly in memory (never localStorage or sessionStorage).
let memoryAccessToken: string | null = null;

export function getInMemoryPaidToken(): string | null {
  return memoryAccessToken;
}

export function clearInMemoryPaidSession(): void {
  memoryAccessToken = null;
}

async function apiJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAccessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryAccessToken}`);
  }
  const res = await fetch(path, { ...init, headers });
  const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
  if (!res.ok) {
    throw new Error(data.message || data.error || `HTTP_${res.status}`);
  }
  return data as T;
}

export function makeIdempotencyKey(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${rand}`.slice(0, 64);
}

export async function fetchPaidHealth(): Promise<PaidHealthResponse> {
  return apiJson<PaidHealthResponse>('/api/paid/health');
}

export async function requestWalletNonce(
  walletAddress: string,
  provider: WalletProviderId
): Promise<{ nonce: string; message: string; expiresAtMs: number }> {
  return apiJson('/api/paid/auth/nonce', {
    method: 'POST',
    body: JSON.stringify({ walletAddress, provider }),
  });
}

export async function completeWalletAuth(params: {
  walletAddress: string;
  provider: WalletProviderId;
  nonce: string;
  signature: `0x${string}`;
  username?: string;
}): Promise<{ accessToken: string; user: PaidUserSession }> {
  const result = await apiJson<{ accessToken: string; user: PaidUserSession }>('/api/paid/auth/wallet', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  memoryAccessToken = result.accessToken;
  return result;
}

export async function fetchPaidWallet(): Promise<{
  account: PaidAccountInfo | null;
  ledger: PaidLedgerEntry[];
}> {
  return apiJson('/api/paid/wallet');
}

export async function verifyPolygonDeposit(
  txHash: string,
  walletAddress: string
): Promise<{ ok: boolean; balanceCents?: number }> {
  return apiJson('/api/paid/deposits/verify', {
    method: 'POST',
    body: JSON.stringify({ txHash, walletAddress }),
  });
}

export async function requestPreviewFaucetCredit(
  amountCents = 10_000
): Promise<{ ok: boolean; balanceCents: number; creditedCents: number }> {
  return apiJson('/api/paid/preview/faucet', {
    method: 'POST',
    body: JSON.stringify({ amountCents }),
  });
}

export async function requestPaidWithdrawal(params: {
  destinationWallet: string;
  amountCents: number;
  idempotencyKey?: string;
}): Promise<{
  idempotent: boolean;
  withdrawalId: string;
  status: string;
  reviewRequired?: boolean;
  availableAfter: string;
  balanceCents: number;
}> {
  const idem = params.idempotencyKey ?? makeIdempotencyKey('wd');
  return apiJson('/api/paid/withdrawals', {
    method: 'POST',
    headers: { 'Idempotency-Key': idem },
    body: JSON.stringify({
      destinationWallet: params.destinationWallet,
      amountCents: params.amountCents,
      idempotencyKey: idem,
    }),
  });
}

export async function fetchPaidTournaments(): Promise<{ tournaments: PaidTournamentRow[] }> {
  return apiJson('/api/paid/tournaments');
}

export async function enterPaidTournament(
  tournamentId: string
): Promise<{ ok: boolean; idempotent?: boolean; balanceCents?: number }> {
  return apiJson(`/api/paid/tournaments/${tournamentId}/enter`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function fetchPlayerVaultItems(): Promise<{ items: VaultItemRow[] }> {
  return apiJson('/api/paid/items');
}

export async function fetchP2PMarketListings(): Promise<{ listings: P2PMarketListingRow[] }> {
  return apiJson('/api/paid/market/listings');
}

export async function listVaultItemOnMarket(
  itemId: string,
  priceCents: number
): Promise<{ ok: boolean; listingId: string; itemId: string; priceCents: number }> {
  return apiJson('/api/paid/market/list', {
    method: 'POST',
    body: JSON.stringify({ itemId, priceCents }),
  });
}

export async function cancelP2PMarketListing(
  listingId: string
): Promise<{ ok: boolean; listingId: string; itemId: string }> {
  return apiJson('/api/paid/market/cancel', {
    method: 'POST',
    body: JSON.stringify({ listingId }),
  });
}

export async function buyP2PMarketListing(
  listingId: string
): Promise<{ ok: boolean; listingId: string; itemId: string; buyerBalanceCents: number }> {
  const idem = makeIdempotencyKey('buy');
  return apiJson('/api/paid/market/buy', {
    method: 'POST',
    headers: { 'Idempotency-Key': idem },
    body: JSON.stringify({ listingId, idempotencyKey: idem }),
  });
}

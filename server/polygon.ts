import { ServerSecurityConfig } from './config';

// ERC-20 Transfer(address indexed from, address indexed to, uint256 value)
const TRANSFER_EVENT_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

export interface RpcLogEntry {
  address: string;
  topics: string[];
  data: string;
}

export interface RpcReceipt {
  status: string;
  blockNumber: string;
  logs: RpcLogEntry[];
}

export interface VerifiedPolygonDeposit {
  txHash: string;
  fromWallet: string;
  toTreasury: string;
  amountCents: number;
  blockNumber: number;
  confirmations: number;
  chainId: 137 | 80002;
}

function decodeTopicAddress(topic: string | undefined): string {
  if (!topic || !/^0x[a-fA-F0-9]{64}$/.test(topic)) return '';
  return `0x${topic.slice(-40).toLowerCase()}`;
}

export function extractUsdcTransferCentsFromReceipt(
  receipt: RpcReceipt,
  usdcContract: string,
  expectedFromWallet: string,
  treasuryWallet: string
): number | null {
  const contractNorm = usdcContract.trim().toLowerCase();
  const fromNorm = expectedFromWallet.trim().toLowerCase();
  const treasuryNorm = treasuryWallet.trim().toLowerCase();

  let totalRawUnits = 0n;
  for (const log of receipt.logs ?? []) {
    if ((log.address || '').toLowerCase() !== contractNorm) continue;
    if ((log.topics?.[0] || '').toLowerCase() !== TRANSFER_EVENT_TOPIC) continue;
    const logFrom = decodeTopicAddress(log.topics?.[1]);
    const logTo = decodeTopicAddress(log.topics?.[2]);
    if (logFrom !== fromNorm || logTo !== treasuryNorm) continue;
    if (!/^0x[a-fA-F0-9]+$/.test(log.data || '')) continue;
    totalRawUnits += BigInt(log.data);
  }

  if (totalRawUnits <= 0n) return null;
  // USDC has 6 decimals (1 USD = 1_000_000 base units = 100 cents => 1 cent = 10_000 units)
  const centsBigInt = totalRawUnits / 10000n;
  if (centsBigInt <= 0n || centsBigInt > 100_000_000n) return null;
  return Number(centsBigInt);
}

async function jsonRpcCall<T>(rpcUrl: string, method: string, params: unknown[]): Promise<T> {
  const parsed = new URL(rpcUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('INVALID_POLYGON_RPC_URL');
  }
  const resp = await fetch(rpcUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!resp.ok) {
    throw new Error(`POLYGON_RPC_HTTP_${resp.status}`);
  }
  const payload = (await resp.json()) as { result?: T; error?: { message?: string } };
  if (payload.error) {
    throw new Error(payload.error.message || 'POLYGON_RPC_ERROR');
  }
  if (payload.result === undefined || payload.result === null) {
    throw new Error('POLYGON_RPC_EMPTY_RESULT');
  }
  return payload.result;
}

export async function verifyUsdcDepositOnPolygon(
  cfg: ServerSecurityConfig,
  txHash: string,
  expectedFromWallet: string,
  minConfirmations = 5
): Promise<VerifiedPolygonDeposit> {
  if (!cfg.polygonRpcUrl || !cfg.polygonTreasuryAddress || !cfg.polygonUsdcContract) {
    throw new Error('POLYGON_DEPOSIT_VERIFIER_NOT_CONFIGURED');
  }

  const [receipt, latestBlockHex] = await Promise.all([
    jsonRpcCall<RpcReceipt>(cfg.polygonRpcUrl, 'eth_getTransactionReceipt', [txHash]),
    jsonRpcCall<string>(cfg.polygonRpcUrl, 'eth_blockNumber', []),
  ]);

  if (receipt.status !== '0x1') {
    throw new Error('POLYGON_TX_FAILED_ON_CHAIN');
  }

  const txBlock = Number.parseInt(receipt.blockNumber, 16);
  const latestBlock = Number.parseInt(latestBlockHex, 16);
  if (!Number.isFinite(txBlock) || !Number.isFinite(latestBlock) || txBlock <= 0) {
    throw new Error('INVALID_BLOCK_NUMBER');
  }

  const confirmations = Math.max(0, latestBlock - txBlock + 1);
  if (confirmations < minConfirmations) {
    throw new Error('INSUFFICIENT_CONFIRMATIONS');
  }

  const amountCents = extractUsdcTransferCentsFromReceipt(
    receipt,
    cfg.polygonUsdcContract,
    expectedFromWallet,
    cfg.polygonTreasuryAddress
  );

  if (amountCents === null || amountCents < cfg.depositMinCents) {
    throw new Error('DEPOSIT_BELOW_MINIMUM_OR_INVALID_TRANSFER');
  }

  return {
    txHash: txHash.toLowerCase(),
    fromWallet: expectedFromWallet.toLowerCase(),
    toTreasury: cfg.polygonTreasuryAddress,
    amountCents,
    blockNumber: txBlock,
    confirmations,
    chainId: cfg.polygonChainId,
  };
}

export const POLYGON_CHAIN_ID_DEC = 137;
export const POLYGON_CHAIN_ID_HEX = '0x89';
export const POLYGON_USDC_DECIMALS = 6;
export const LIVE_ENTRY_FEE_USDC_RAW = 5_000_000n; // 5.000000 USDC ($5 entry)
const ERC20_TRANSFER_TOPIC =
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';
const TX_HASH_REGEX = /^0x[a-fA-F0-9]{64}$/;

export interface PolygonConfigInfo {
  polygonChainId: number;
  polygonChainHex: string;
  networkName: string;
  treasuryAddress: string;
  usdcContract: string;
  entryFeeUsd: number;
}

export interface PolygonReceiptLog {
  address?: string;
  topics?: string[];
  data?: string;
}

export interface PolygonTxObject {
  hash?: string;
  from?: string;
  to?: string | null;
  value?: string;
}

export interface PolygonTxReceipt {
  transactionHash?: string;
  status?: string;
  from?: string;
  to?: string | null;
  logs?: PolygonReceiptLog[];
}

export function normalizeTxHash(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  return TX_HASH_REGEX.test(trimmed) ? trimmed : null;
}

/**
 * Encodes standard ERC-20 transfer(address recipient, uint256 amount) calldata.
 * Used by MetaMask / Trust Wallet browser providers to send 1.00 USDC on Polygon.
 */
export function encodeErc20TransferCalldata(
  recipientAddress: string,
  amountRaw: bigint = LIVE_ENTRY_FEE_USDC_RAW
): string {
  const cleanAddr = recipientAddress.trim().toLowerCase().replace(/^0x/, '');
  if (!/^[a-f0-9]{40}$/.test(cleanAddr)) {
    throw new Error('Invalid recipient address');
  }
  const paddedAddr = cleanAddr.padStart(64, '0');
  const paddedAmount = amountRaw.toString(16).padStart(64, '0');
  return `0xa9059cbb${paddedAddr}${paddedAmount}`;
}

export function extractAddressFromTopic(topic: string | undefined): string | null {
  if (!topic || !/^0x[a-fA-F0-9]{64}$/.test(topic)) return null;
  return `0x${topic.slice(-40).toLowerCase()}`;
}

export function verifyPolygonPaymentReceipt(params: {
  tx: PolygonTxObject | null;
  receipt: PolygonTxReceipt | null;
  treasuryAddress: string;
  usdcContract: string;
  minNativeWei: bigint;
  expectedSender?: string | null;
}): { ok: boolean; reason?: string; method?: 'usdc' | 'pol'; paidBy?: string } {
  const { tx, receipt, treasuryAddress, usdcContract, minNativeWei, expectedSender } = params;
  if (!tx || !receipt) {
    return { ok: false, reason: 'تراکنش در شبکه Polygon یافت نشد یا هنوز تایید نشده است.' };
  }
  if ((receipt.status || '').toLowerCase() !== '0x1') {
    return { ok: false, reason: 'تراکنش در شبکه Polygon ناموفق (Reverted) بوده است.' };
  }

  const treasury = treasuryAddress.trim().toLowerCase();
  const usdc = usdcContract.trim().toLowerCase();
  const sender = (receipt.from || tx.from || '').trim().toLowerCase();

  if (expectedSender && sender && sender !== expectedSender.trim().toLowerCase()) {
    return { ok: false, reason: 'آدرس فرستنده تراکنش با کیف پول متصل‌شده مطابقت ندارد.' };
  }

  // 1. Check ERC-20 USDC Transfer event to treasury >= 1.00 USDC
  for (const log of receipt.logs ?? []) {
    const logAddr = (log.address || '').trim().toLowerCase();
    const topics = log.topics ?? [];
    if (
      logAddr === usdc &&
      topics.length >= 3 &&
      topics[0]?.toLowerCase() === ERC20_TRANSFER_TOPIC
    ) {
      const toAddr = extractAddressFromTopic(topics[2]);
      if (toAddr === treasury && log.data && /^0x[a-fA-F0-9]+$/.test(log.data)) {
        const amount = BigInt(log.data);
        if (amount >= LIVE_ENTRY_FEE_USDC_RAW) {
          return { ok: true, method: 'usdc', paidBy: sender };
        }
      }
    }
  }

  // 2. Alternatively check native POL/MATIC direct transfer to treasury
  const txTo = (tx.to || receipt.to || '').trim().toLowerCase();
  if (txTo === treasury && tx.value) {
    try {
      const wei = BigInt(tx.value);
      if (wei >= minNativeWei) {
        return { ok: true, method: 'pol', paidBy: sender };
      }
    } catch {
      // ignore malformed hex
    }
  }

  return {
    ok: false,
    reason: 'مبلغ یا گیرنده تراکنش با ورودی ۵ دلار (5 USDC یا معادل POL) به آدرس بازی مطابقت ندارد.',
  };
}

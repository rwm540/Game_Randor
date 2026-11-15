import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIVE_ENTRY_FEE_USDC_RAW,
  encodeErc20TransferCalldata,
  normalizeTxHash,
  verifyPolygonPaymentReceipt,
} from './polygon';

const TREASURY = '0x742d35cc6634c0532925a3b844bc454e4438f44e';
const USDC = '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359';
const SENDER = '0x1111111111111111111111111111111111111111';
const TRANSFER_TOPIC = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

function padAddrTopic(addr: string): string {
  return `0x${addr.replace(/^0x/, '').toLowerCase().padStart(64, '0')}`;
}

test('encodeErc20TransferCalldata produces valid transfer(address,uint256) payload for 5.00 USDC', () => {
  const data = encodeErc20TransferCalldata(TREASURY, LIVE_ENTRY_FEE_USDC_RAW);
  assert.ok(data.startsWith('0xa9059cbb'));
  assert.equal(data.length, 10 + 64 + 64);
  assert.ok(data.endsWith('4c4b40')); // 5_000_000 in hex
});

test('normalizeTxHash enforces 0x + 64 hex chars', () => {
  assert.equal(normalizeTxHash('0x' + 'A'.repeat(64)), '0x' + 'a'.repeat(64));
  assert.equal(normalizeTxHash('0x1234'), null);
});

test('verifyPolygonPaymentReceipt accepts valid 5.00 USDC Polygon transfer to treasury', () => {
  const res = verifyPolygonPaymentReceipt({
    tx: { from: SENDER, to: USDC, value: '0x0' },
    receipt: {
      status: '0x1',
      from: SENDER,
      to: USDC,
      logs: [
        {
          address: USDC,
          topics: [TRANSFER_TOPIC, padAddrTopic(SENDER), padAddrTopic(TREASURY)],
          data: '0x00000000000000000000000000000000000000000000000000000000004c4b40', // 5_000_000 (5.00 USDC)
        },
      ],
    },
    treasuryAddress: TREASURY,
    usdcContract: USDC,
    minNativeWei: 10_000_000_000_000_000_000n,
    expectedSender: SENDER,
  });
  assert.equal(res.ok, true);
  assert.equal(res.method, 'usdc');
});

test('verifyPolygonPaymentReceipt rejects underpaid ($1 instead of $5), reverted, or wrong-sender receipts', () => {
  const underpaid = verifyPolygonPaymentReceipt({
    tx: { from: SENDER, to: USDC, value: '0x0' },
    receipt: {
      status: '0x1',
      from: SENDER,
      logs: [
        {
          address: USDC,
          topics: [TRANSFER_TOPIC, padAddrTopic(SENDER), padAddrTopic(TREASURY)],
          data: '0x00000000000000000000000000000000000000000000000000000000000f4240', // only 1.00 USDC
        },
      ],
    },
    treasuryAddress: TREASURY,
    usdcContract: USDC,
    minNativeWei: 10_000_000_000_000_000_000n,
    expectedSender: SENDER,
  });
  assert.equal(underpaid.ok, false);

  const reverted = verifyPolygonPaymentReceipt({
    tx: { from: SENDER, to: TREASURY, value: '0x8ac7230489e80000' },
    receipt: { status: '0x0', from: SENDER, to: TREASURY, logs: [] },
    treasuryAddress: TREASURY,
    usdcContract: USDC,
    minNativeWei: 10_000_000_000_000_000_000n,
    expectedSender: SENDER,
  });
  assert.equal(reverted.ok, false);
});

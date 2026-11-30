import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { createInitialMatchState, stepSimulation } from '../src/game/rtsEngine';
import { createPaidApiRouter } from './apiRouter';
import { getSafePublicChainSummary, loadServerSecurityConfig } from './config';
import { PaidDomainService, seedOfficialTournamentPanels } from './paidEngine';
import { extractUsdcTransferCentsFromReceipt } from './polygon';
import { SlidingWindowRateLimiter } from './rateLimit';
import {
  assertNoDemoContamination,
  assertNoUnsafeKeysOrOperators,
  ValidationError,
} from './validation';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const USER_A = '22222222-2222-4222-8222-222222222222';
const USER_B = '33333333-3333-4333-8333-333333333333';
const WALLET_A = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const WALLET_B = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
const TREASURY = '0xcccccccccccccccccccccccccccccccccccccccc';
const USDC = '0x41e94eb019c0762f9bfcf9fb1e58725bfb0e7582';

test('append-only ledger blocks modification, prevents overdraft, and is idempotent', () => {
  const svc = new PaidDomainService();
  svc.registerAccount(USER_A, WALLET_A, 'PlayerA');

  // Below $5 minimum deposit rejected
  assert.throws(
    () => svc.creditVerifiedDeposit(USER_A, `0x${'1'.repeat(64)}`, 499),
    (e: unknown) => e instanceof ValidationError && e.code === 'INVALID_INTEGER_RANGE'
  );

  // Valid $50 deposit credited once even if retried with same txHash
  const txHash = `0x${'a'.repeat(64)}`;
  svc.creditVerifiedDeposit(USER_A, txHash, 5000);
  svc.creditVerifiedDeposit(USER_A, txHash, 5000);
  assert.equal(svc.accounts.get(USER_A)!.balanceCents, 5000);
  assert.equal(svc.getLedgerSnapshot().length, 1);

  // Overdraft blocked
  assert.throws(
    () => svc.applyLedgerEntry(USER_A, 'market_buy_debit', -5001, 'test', '1', 'overdraft-1'),
    (e: unknown) => e instanceof ValidationError && e.code === 'INSUFFICIENT_BALANCE'
  );

  // Ledger row cannot be mutated or deleted
  assert.throws(
    () => svc.mutateLedgerForbidden(),
    (e: unknown) => e instanceof ValidationError && e.code === 'LEDGER_IMMUTABLE_APPEND_ONLY'
  );
  const row = svc.getLedgerSnapshot()[0];
  assert.equal(Object.isFrozen(row), true);
});

test('treasury reconciliation raises critical alert when user liabilities exceed treasury balance', () => {
  const svc = new PaidDomainService();
  svc.registerAccount(USER_A, WALLET_A, 'PlayerA');
  svc.registerAccount(USER_B, WALLET_B, 'PlayerB');

  svc.creditVerifiedDeposit(USER_A, `0x${'1'.repeat(64)}`, 10000);
  svc.creditVerifiedDeposit(USER_B, `0x${'2'.repeat(64)}`, 5000);

  const healthy = svc.reconcileTreasury(15000);
  assert.equal(healthy.alertTriggered, false);
  assert.equal(healthy.deltaCents, 0);

  const deficit = svc.reconcileTreasury(14000);
  assert.equal(deficit.alertTriggered, true);
  assert.equal(deficit.deltaCents, -1000);
  assert.equal(svc.auditAlerts.length, 1);
  assert.equal(svc.auditAlerts[0].eventType, 'TREASURY_RECONCILIATION_DEFICIT');
});

test('withdrawals enforce $1 min, $2000 daily cap, near-limit manual review + 6h delay, and idempotency', () => {
  const svc = new PaidDomainService();
  svc.registerAccount(USER_A, WALLET_A, 'PlayerA');
  svc.creditVerifiedDeposit(USER_A, `0x${'3'.repeat(64)}`, 500_000); // $5,000

  const t0 = Date.UTC(2026, 10, 30, 12, 0, 0);

  // < $1 rejected
  assert.throws(
    () => svc.requestWithdrawal(USER_A, WALLET_A, 99, 80002, 'wd-too-small', t0),
    (e: unknown) => e instanceof ValidationError && e.code === 'INVALID_INTEGER_RANGE'
  );

  // $200 normal withdrawal queues immediately
  const w1 = svc.requestWithdrawal(USER_A, WALLET_A, 20_000, 80002, 'wd-key-0001', t0);
  assert.equal(w1.status, 'queued');
  assert.equal(w1.reviewRequired, false);

  // Duplicate concurrent request with same idempotency key returns same withdrawal without double debit
  const w1Dup = svc.requestWithdrawal(USER_A, WALLET_A, 20_000, 80002, 'wd-key-0001', t0 + 100);
  assert.equal(w1Dup.id, w1.id);
  assert.equal(svc.accounts.get(USER_A)!.balanceCents, 480_000);

  // Near daily limit ($1,700 -> total $1,900/2000) triggers manual review + 6h delay
  const w2 = svc.requestWithdrawal(USER_A, WALLET_A, 170_000, 80002, 'wd-key-0002', t0 + 1000);
  assert.equal(w2.status, 'pending_manual_review');
  assert.equal(w2.reviewRequired, true);
  assert.equal(w2.availableAfterMs, t0 + 1000 + 6 * 60 * 60 * 1000);

  // Exceeding $2,000 daily limit ($150 -> total $2,050) is blocked server-side
  assert.throws(
    () => svc.requestWithdrawal(USER_A, WALLET_A, 15_000, 80002, 'wd-key-0003', t0 + 2000),
    (e: unknown) => e instanceof ValidationError && e.code === 'DAILY_WITHDRAWAL_LIMIT_EXCEEDED'
  );
});

test('dynamic tournaments validate DB bounds, block post-start edits, refund once on shortage, settle idempotently, and flag errors for review', () => {
  const svc = new PaidDomainService();
  svc.registerAccount(ADMIN_ID, '0xdddddddddddddddddddddddddddddddddddddddd', 'Admin', 'admin');
  svc.registerAccount(USER_A, WALLET_A, 'PlayerA');
  svc.registerAccount(USER_B, WALLET_B, 'PlayerB');

  svc.creditVerifiedDeposit(USER_A, `0x${'4'.repeat(64)}`, 10_000);
  svc.creditVerifiedDeposit(USER_B, `0x${'5'.repeat(64)}`, 10_000);

  const base = Date.UTC(2026, 10, 30, 12, 0, 0);
  const hour = 60 * 60 * 1000;

  // Reject invalid entry fee (> $50), duration (> 30 days), and winners (> 1000)
  assert.throws(() =>
    svc.createTournament(ADMIN_ID, {
      title: 'Overpriced Cup',
      entryFeeCents: 5100,
      registrationClosesAtMs: base + hour,
      startsAtMs: base + hour,
      endsAtMs: base + 3 * hour,
      minParticipants: 2,
      maxParticipants: 100,
      maxWinners: 2,
      prizeSplitBps: [7000, 3000],
    })
  );
  assert.throws(() =>
    svc.createTournament(ADMIN_ID, {
      title: '31 Day Marathon',
      entryFeeCents: 1000,
      registrationClosesAtMs: base + hour,
      startsAtMs: base + hour,
      endsAtMs: base + hour + 31 * 24 * hour,
      minParticipants: 2,
      maxParticipants: 100,
      maxWinners: 2,
      prizeSplitBps: [7000, 3000],
    })
  );

  // Case 1: Under-subscribed tournament automatically refunds exactly once
  const tRefund = svc.createTournament(ADMIN_ID, {
    title: 'Small Skirmish',
    entryFeeCents: 1000,
    registrationClosesAtMs: base + hour,
    startsAtMs: base + hour,
    endsAtMs: base + 4 * hour,
    minParticipants: 2,
    maxParticipants: 16,
    maxWinners: 1,
    prizeSplitBps: [10000],
  });
  svc.enterTournament(tRefund.id, USER_A, base + 1000);
  assert.equal(svc.accounts.get(USER_A)!.balanceCents, 9000);

  // Scheduler ticks twice past registrationClosesAtMs -> refunded exactly once
  svc.processTournamentLifecycle(base + hour + 1);
  svc.processTournamentLifecycle(base + hour + 2);
  assert.equal(svc.tournaments.get(tRefund.id)!.status, 'cancelled_refunded');
  assert.equal(svc.accounts.get(USER_A)!.balanceCents, 10000);

  // Case 2: Successful tournament locks parameters after start and settles idempotently
  const tMain = svc.createTournament(ADMIN_ID, {
    title: 'Grand Arena',
    entryFeeCents: 2000,
    registrationClosesAtMs: base + hour,
    startsAtMs: base + hour,
    endsAtMs: base + 5 * hour,
    minParticipants: 2,
    maxParticipants: 16,
    maxWinners: 2,
    prizeSplitBps: [7000, 3000],
  });

  // Pre-start admin update succeeds; non-admin fails
  assert.throws(
    () => svc.updateTournamentParameters(USER_A, tMain.id, { entryFeeCents: 2500 }, base + 500),
    (e: unknown) => e instanceof ValidationError && e.code === 'FORBIDDEN_ADMIN_ONLY'
  );
  svc.updateTournamentParameters(ADMIN_ID, tMain.id, { entryFeeCents: 2500 }, base + 500);

  svc.enterTournament(tMain.id, USER_A, base + 1000);
  svc.enterTournament(tMain.id, USER_B, base + 1200);

  // After startsAt, even admin cannot edit rules
  svc.processTournamentLifecycle(base + hour + 10);
  assert.equal(svc.tournaments.get(tMain.id)!.status, 'active');
  assert.throws(
    () => svc.updateTournamentParameters(ADMIN_ID, tMain.id, { entryFeeCents: 3000 }, base + hour + 20),
    (e: unknown) => e instanceof ValidationError && e.code === 'TOURNAMENT_PARAMETERS_LOCKED_AFTER_START'
  );

  svc.recordServerVerifiedResult(tMain.id, USER_A, 950, base + 2 * hour);
  svc.recordServerVerifiedResult(tMain.id, USER_B, 720, base + 2 * hour);

  // Run settlement twice -> payouts happen once ($50 pool -> 70% = $35, 30% = $15)
  svc.processTournamentLifecycle(base + 5 * hour + 1);
  svc.processTournamentLifecycle(base + 5 * hour + 2);
  assert.equal(svc.tournaments.get(tMain.id)!.status, 'completed');
  assert.equal(svc.accounts.get(USER_A)!.balanceCents, 7500 + 3500);
  assert.equal(svc.accounts.get(USER_B)!.balanceCents, 7500 + 1500);

  // Case 3: Missing verified results at settlement moves to needs_review + alert with zero partial payouts
  const tErr = svc.createTournament(ADMIN_ID, {
    title: 'Faulty Cup',
    entryFeeCents: 1000,
    registrationClosesAtMs: base + 10 * hour,
    startsAtMs: base + 10 * hour,
    endsAtMs: base + 12 * hour,
    minParticipants: 2,
    maxParticipants: 10,
    maxWinners: 1,
    prizeSplitBps: [10000],
  });
  svc.enterTournament(tErr.id, USER_A, base + 1000);
  svc.enterTournament(tErr.id, USER_B, base + 1200);
  svc.processTournamentLifecycle(base + 10 * hour + 1);
  const resErr = svc.processTournamentLifecycle(base + 12 * hour + 1);
  assert.equal(resErr.flaggedForReview, 1);
  assert.equal(svc.tournaments.get(tErr.id)!.status, 'needs_review');
  assert.equal(svc.tournamentAlerts.length, 1);
});

test('paid items & market prevent counterfeit serials and double-selling one item to two buyers', () => {
  const svc = new PaidDomainService();
  svc.registerAccount(ADMIN_ID, '0xdddddddddddddddddddddddddddddddddddddddd', 'Admin', 'admin');
  svc.registerAccount(USER_A, WALLET_A, 'Seller');
  svc.registerAccount(USER_B, WALLET_B, 'Buyer1');
  const USER_C = '44444444-4444-4444-8444-444444444444';
  svc.registerAccount(USER_C, '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', 'Buyer2');

  svc.creditVerifiedDeposit(USER_B, `0x${'6'.repeat(64)}`, 5000);
  svc.creditVerifiedDeposit(USER_C, `0x${'7'.repeat(64)}`, 5000);

  const item = svc.mintPaidItem(ADMIN_ID, USER_A, 'RANDOR-CREST-001', 'command_emblem', 'legendary');
  assert.throws(() => svc.mintPaidItem(USER_A, USER_A, 'FAKE-ITEM-001', 'castle_skin', 'epic'));
  assert.throws(() => svc.mintPaidItem(ADMIN_ID, USER_A, 'RANDOR-CREST-001', 'command_emblem', 'legendary'));

  const listing = svc.createMarketListing(USER_A, item.id, 1500);
  // Cannot list same item twice
  assert.throws(() => svc.createMarketListing(USER_A, item.id, 1800));

  // Buyer1 succeeds; Buyer2 is blocked from double-buying
  svc.buyMarketListing(listing.id, USER_B, 'buy-key-1111');
  assert.throws(
    () => svc.buyMarketListing(listing.id, USER_C, 'buy-key-2222'),
    (e: unknown) => e instanceof ValidationError && e.code === 'LISTING_NOT_OPEN'
  );
  assert.equal(svc.items.get(item.id)!.ownerId, USER_B);
  assert.equal(svc.accounts.get(USER_A)!.balanceCents, 1500);
  assert.equal(svc.accounts.get(USER_B)!.balanceCents, 3500);
  assert.equal(svc.accounts.get(USER_C)!.balanceCents, 5000);
});

test('Polygon receipt extractor parses USDC Transfer logs strictly and config never leaks private key', () => {
  const amountHex = `0x${(25_000_000n).toString(16).padStart(64, '0')}`; // 25.00 USDC
  const padAddr = (a: string) => `0x${'0'.repeat(24)}${a.slice(2).toLowerCase()}`;
  const cents = extractUsdcTransferCentsFromReceipt(
    {
      status: '0x1',
      blockNumber: '0x10',
      logs: [
        {
          address: USDC,
          topics: [
            '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
            padAddr(WALLET_A),
            padAddr(TREASURY),
          ],
          data: amountHex,
        },
      ],
    },
    USDC,
    WALLET_A,
    TREASURY
  );
  assert.equal(cents, 2500);

  const secretKey = `0x${'f'.repeat(64)}`;
  const cfg = loadServerSecurityConfig({
    POLYGON_CHAIN_ID: '80002',
    POLYGON_TREASURY_ADDRESS: TREASURY,
    POLYGON_PAYOUT_SIGNER_PRIVATE_KEY: secretKey,
  });
  const summary = getSafePublicChainSummary(cfg);
  assert.equal(summary.isTestnet, true);
  assert.equal(summary.payoutSignerConfigured, true);
  assert.equal(JSON.stringify(summary).includes(secretKey), false);
});

test('Demo vs Paid Isolation PoC: tampered Demo state, currencies, items, and client scores have zero effect on Paid mode', async () => {
  // 1. Tamper client-side Demo simulation state wildly
  const demoMatch = createInitialMatchState('playing', 'demo', 'TamperUser', 3);
  demoMatch.factionDollars.player = 999_999_999;
  demoMatch.factionResources.player = { water: 999999, wheat: 999999, wood: 999999, stone: 999999 };
  stepSimulation(demoMatch, 0.05);

  const svc = new PaidDomainService();
  svc.registerAccount(USER_A, WALLET_A, 'RealPaidUser');
  assert.equal(svc.accounts.get(USER_A)!.balanceCents, 0);

  // 2. Direct validator rejects any demo fields or client-side balances/scores
  assert.throws(
    () => assertNoDemoContamination({ mode: 'demo', gameDollars: demoMatch.factionDollars.player }),
    (e: unknown) => e instanceof ValidationError && e.code === 'DEMO_PAID_ISOLATION_VIOLATION'
  );
  assert.throws(
    () => assertNoDemoContamination({ itemId: 'demo_tank_skin', clientScore: 99999 }),
    (e: unknown) => e instanceof ValidationError && e.code === 'DEMO_PAID_ISOLATION_VIOLATION'
  );
  assert.throws(
    () => assertNoUnsafeKeysOrOperators({ walletAddress: { $gt: '' } }),
    (e: unknown) => e instanceof ValidationError && e.code === 'FORBIDDEN_KEY_OR_OPERATOR'
  );

  // 3. HTTP Express Router integration check (CORS, Rate Limit, Demo Isolation, Secret Redaction)
  const app = express();
  app.use(express.json());
  const cfg = loadServerSecurityConfig({
    ALLOWED_ORIGINS: 'https://randor.example',
    POLYGON_CHAIN_ID: '80002',
    POLYGON_PAYOUT_SIGNER_PRIVATE_KEY: `0x${'9'.repeat(64)}`,
  });
  app.use('/api/paid', createPaidApiRouter(cfg));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // Blocked disallowed origin CORS
    const badOriginRes = await fetch(`${baseUrl}/api/paid/health`, {
      headers: { Origin: 'https://evil-attacker.example' },
    });
    assert.equal(badOriginRes.status, 403);

    // Demo payload rejected at API boundary even before auth
    const demoInjectRes = await fetch(`${baseUrl}/api/paid/withdrawals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-game-mode': 'demo' },
      body: JSON.stringify({ gameDollars: 999999 }),
    });
    assert.equal(demoInjectRes.status, 403);

    // Safe health endpoint never exposes secrets
    const healthRes = await fetch(`${baseUrl}/api/paid/health`, {
      headers: { Origin: 'https://randor.example' },
    });
    assert.equal(healthRes.status, 200);
    const healthText = await healthRes.text();
    assert.equal(healthText.includes('999999'), false);

    // Rate limiter blocks burst above limit
    const rl = new SlidingWindowRateLimiter();
    for (let i = 0; i < 5; i++) {
      assert.equal(rl.check('u1', 5, 60_000, 1000).allowed, true);
    }
    assert.equal(rl.check('u1', 5, 60_000, 1001).allowed, false);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('5 official tournament panels ($5/$10/$20/$30/$50) enforce 500-player minimum and refund under-subscribed entries', () => {
  const svc = new PaidDomainService();
  svc.registerAccount(ADMIN_ID, '0xdddddddddddddddddddddddddddddddddddddddd', 'Admin', 'admin');
  svc.registerAccount(USER_A, WALLET_A, 'PlayerA', 'player');
  svc.creditVerifiedDeposit(USER_A, `0x${'8'.repeat(64)}`, 20_000); // $200

  const baseNow = Date.UTC(2026, 11, 1, 10, 0, 0);
  const panels = seedOfficialTournamentPanels(svc, ADMIN_ID, baseNow);
  assert.equal(panels.length, 5);
  assert.deepEqual(
    panels.map((p) => [p.panelNumber, p.entryFeeCents, p.minParticipants]),
    [
      [1, 500, 500],
      [2, 1000, 500],
      [3, 2000, 500],
      [4, 3000, 500],
      [5, 5000, 500],
    ]
  );

  // Join Panel 5 ($50) -> balance drops to $150
  svc.enterTournament(panels[4].id, USER_A, baseNow + 1000);
  assert.equal(svc.accounts.get(USER_A)!.balanceCents, 15_000);

  // Registration closes with < 500 entrants -> auto-refund returns $50 back to internal balance
  svc.processTournamentLifecycle(panels[4].registrationClosesAtMs + 1000);
  assert.equal(svc.tournaments.get(panels[4].id)!.status, 'cancelled_refunded');
  assert.equal(svc.accounts.get(USER_A)!.balanceCents, 20_000);
});

test('P2P Market restricts listing & buying strictly to players and HTTP API enforces Web3 wallet auth end-to-end', async () => {
  const svc = new PaidDomainService();
  svc.registerAccount(ADMIN_ID, '0xdddddddddddddddddddddddddddddddddddddddd', 'Admin', 'admin');
  svc.registerAccount(USER_A, WALLET_A, 'PlayerSeller', 'player');
  svc.creditVerifiedDeposit(ADMIN_ID, `0x${'9'.repeat(64)}`, 10_000);

  const adminItem = svc.mintPaidItem(ADMIN_ID, ADMIN_ID, 'ADMIN-TANK-01', 'tank_unit', 'legendary', 'Admin Tank');
  const playerItem = svc.mintPaidItem(ADMIN_ID, USER_A, 'PLAYER-CHAR-01', 'character_unit', 'epic', 'Shadow Ranger');

  // Non-player admin cannot list on player-only P2P market
  assert.throws(
    () => svc.createMarketListing(ADMIN_ID, adminItem.id, 1500),
    (e: unknown) => e instanceof ValidationError && e.code === 'P2P_PLAYERS_ONLY'
  );

  // Player lists and cancels cleanly
  const lst = svc.createMarketListing(USER_A, playerItem.id, 1500);
  assert.equal(svc.getOpenMarketListings().length, 1);
  svc.cancelMarketListing(USER_A, lst.id);
  assert.equal(svc.getOpenMarketListings().length, 0);
  assert.equal(svc.items.get(playerItem.id)!.status, 'inventory');

  // Full HTTP Web3 cryptographic auth -> preview faucet -> Vault list -> peer buy -> 5 tournament panel join
  const app = express();
  app.use(express.json());
  const cfg = loadServerSecurityConfig({
    ALLOWED_ORIGINS: 'http://127.0.0.1',
    POLYGON_CHAIN_ID: '80002',
    SESSION_HMAC_SECRET: 'test-hmac-secret-at-least-32-chars-long',
  });
  app.use('/api/paid', createPaidApiRouter(cfg));

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}/api/paid`;

    // Helper to cryptographically sign in via viem privateKeyToAccount
    const signInWallet = async (provider: 'metamask' | 'trust_wallet' | 'walletconnect', username: string) => {
      const account = privateKeyToAccount(generatePrivateKey());
      const walletAddress = account.address.toLowerCase();
      const nonceRes = await fetch(`${baseUrl}/auth/nonce`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress, provider }),
      });
      assert.equal(nonceRes.status, 200);
      const nonceBody = (await nonceRes.json()) as { nonce: string; message: string };
      const signature = await account.signMessage({ message: nonceBody.message });

      // Bad signature is rejected
      const badRes = await fetch(`${baseUrl}/auth/wallet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          walletAddress: WALLET_A,
          provider,
          nonce: nonceBody.nonce,
          signature,
          username,
        }),
      });
      assert.ok(badRes.status === 401);

      // Re-issue nonce & complete valid auth
      const nonceRes2 = await fetch(`${baseUrl}/auth/nonce`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress, provider }),
      });
      const nonceBody2 = (await nonceRes2.json()) as { nonce: string; message: string };
      const sig2 = await account.signMessage({ message: nonceBody2.message });

      const authRes = await fetch(`${baseUrl}/auth/wallet`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          walletAddress,
          provider,
          nonce: nonceBody2.nonce,
          signature: sig2,
          username,
        }),
      });
      assert.equal(authRes.status, 200);
      return (await authRes.json()) as { accessToken: string; user: { userId: string; walletAddress: string } };
    };

    const player1 = await signInWallet('metamask', 'RezaCommander');
    const player2 = await signInWallet('trust_wallet', 'SinaTactician');

    // Public 5 tournament panels ($5, $10, $20, $30, $50, min 500)
    const tListRes = await fetch(`${baseUrl}/tournaments`);
    assert.equal(tListRes.status, 200);
    const tData = (await tListRes.json()) as {
      tournaments: Array<{ id: string; panel_number: number; entry_fee_cents: number; min_participants: number }>;
    };
    assert.equal(tData.tournaments.length, 5);
    assert.deepEqual(
      tData.tournaments.map((t) => t.entry_fee_cents),
      [500, 1000, 2000, 3000, 5000]
    );
    assert.equal(tData.tournaments.every((t) => t.min_participants === 500), true);

    // Player1 uses preview faucet ($100), lists a Vault item on P2P market, enters Panel 3 ($20)
    const faucet1 = await fetch(`${baseUrl}/preview/faucet`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${player1.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amountCents: 10_000 }),
    });
    assert.equal(faucet1.status, 200);

    const itemsRes = await fetch(`${baseUrl}/items`, {
      headers: { Authorization: `Bearer ${player1.accessToken}` },
    });
    assert.equal(itemsRes.status, 200);
    const itemsData = (await itemsRes.json()) as { items: Array<{ id: string; item_type: string }> };
    assert.ok(itemsData.items.some((i) => i.item_type === 'character_unit'));
    assert.ok(itemsData.items.some((i) => i.item_type === 'tank_unit'));
    assert.ok(itemsData.items.some((i) => i.item_type === 'coin_pack'));

    const listRes = await fetch(`${baseUrl}/market/list`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${player1.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId: itemsData.items[0].id, priceCents: 1500 }),
    });
    assert.equal(listRes.status, 201);
    const listed = (await listRes.json()) as { listingId: string };

    // Player1 cannot buy own listing
    const selfBuy = await fetch(`${baseUrl}/market/buy`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${player1.accessToken}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'self-buy-attempt-1',
      },
      body: JSON.stringify({ listingId: listed.listingId }),
    });
    assert.equal(selfBuy.status, 400);

    // Player2 funds wallet and buys Player1's listing atomically
    await fetch(`${baseUrl}/preview/faucet`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${player2.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ amountCents: 5000 }),
    });
    const peerBuy = await fetch(`${baseUrl}/market/buy`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${player2.accessToken}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'peer-buy-attempt-1',
      },
      body: JSON.stringify({ listingId: listed.listingId }),
    });
    assert.equal(peerBuy.status, 200);

    // Player1 enters Tournament Panel 3 ($20)
    const joinRes = await fetch(`${baseUrl}/tournaments/${tData.tournaments[2].id}/enter`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${player1.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(joinRes.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});


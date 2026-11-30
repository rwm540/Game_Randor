import crypto from 'node:crypto';
import {
  ValidationError,
  assertNoDemoContamination,
  validateIdempotencyKey,
  validatePositiveInt,
  validateSafeTitle,
  validateTxHash,
  validateWalletAddress,
} from './validation';

export type LedgerEntryType =
  | 'deposit_credit'
  | 'tournament_entry_debit'
  | 'tournament_refund_credit'
  | 'tournament_prize_credit'
  | 'market_buy_debit'
  | 'market_sell_credit'
  | 'withdrawal_hold_debit'
  | 'withdrawal_reject_credit'
  | 'admin_adjustment';

export interface PaidAccount {
  userId: string;
  walletAddress: string;
  username: string;
  role: 'player' | 'admin';
  balanceCents: number;
  totalDepositedCents: number;
  totalWithdrawnCents: number;
  isFrozen: boolean;
}

export interface PaidLedgerRow {
  readonly id: string;
  readonly userId: string;
  readonly entryType: LedgerEntryType;
  readonly amountCents: number;
  readonly balanceAfterCents: number;
  readonly referenceType: string;
  readonly referenceId: string;
  readonly idempotencyKey: string;
  readonly createdAtMs: number;
}

export interface PaidWithdrawal {
  id: string;
  userId: string;
  destinationWallet: string;
  amountCents: number;
  idempotencyKey: string;
  chainId: 137 | 80002;
  status: 'queued' | 'pending_manual_review' | 'approved' | 'settled' | 'rejected';
  reviewRequired: boolean;
  availableAfterMs: number;
  createdAtMs: number;
}

export type TournamentStatus =
  | 'registration_open'
  | 'registration_closed'
  | 'active'
  | 'settling'
  | 'completed'
  | 'cancelled_refunding'
  | 'cancelled_refunded'
  | 'needs_review';

export interface PaidTournament {
  id: string;
  panelNumber?: number;
  title: string;
  entryFeeCents: number;
  registrationClosesAtMs: number;
  startsAtMs: number;
  endsAtMs: number;
  minParticipants: number;
  maxParticipants: number;
  maxWinners: number;
  prizeSplitBps: number[];
  status: TournamentStatus;
  prizePoolCents: number;
  createdBy: string;
  lastError: string | null;
}

export type PaidItemType =
  | 'character_unit'
  | 'tank_unit'
  | 'coin_pack'
  | 'banner_skin'
  | 'castle_skin'
  | 'command_emblem'
  | 'siege_kit';

export interface PaidItem {
  id: string;
  serialCode: string;
  itemType: PaidItemType;
  title: string;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  ownerId: string;
  status: 'inventory' | 'listed' | 'locked' | 'burned';
  metadata: Record<string, string | number>;
}

export interface PaidMarketListing {
  id: string;
  itemId: string;
  sellerId: string;
  buyerId: string | null;
  priceCents: number;
  status: 'open' | 'sold' | 'cancelled';
}

export const OFFICIAL_TOURNAMENT_PANELS: ReadonlyArray<{
  panelNumber: 1 | 2 | 3 | 4 | 5;
  title: string;
  entryFeeCents: number;
  minParticipants: number;
  maxParticipants: number;
  maxWinners: number;
  prizeSplitBps: number[];
}> = [
  {
    panelNumber: 1,
    title: 'پنل ۱ · نبرد مقدماتی',
    entryFeeCents: 500,
    minParticipants: 500,
    maxParticipants: 2000,
    maxWinners: 5,
    prizeSplitBps: [4500, 2500, 1500, 1000, 500],
  },
  {
    panelNumber: 2,
    title: 'پنل ۲ · جام تاکتیکی',
    entryFeeCents: 1000,
    minParticipants: 500,
    maxParticipants: 2000,
    maxWinners: 5,
    prizeSplitBps: [4500, 2500, 1500, 1000, 500],
  },
  {
    panelNumber: 3,
    title: 'پنل ۳ · لیگ فرماندهان',
    entryFeeCents: 2000,
    minParticipants: 500,
    maxParticipants: 2000,
    maxWinners: 5,
    prizeSplitBps: [4500, 2500, 1500, 1000, 500],
  },
  {
    panelNumber: 4,
    title: 'پنل ۴ · نبرد زرهی نخبه',
    entryFeeCents: 3000,
    minParticipants: 500,
    maxParticipants: 2000,
    maxWinners: 5,
    prizeSplitBps: [4500, 2500, 1500, 1000, 500],
  },
  {
    panelNumber: 5,
    title: 'پنل ۵ · کاپ امپراتوری',
    entryFeeCents: 5000,
    minParticipants: 500,
    maxParticipants: 2000,
    maxWinners: 5,
    prizeSplitBps: [4500, 2500, 1500, 1000, 500],
  },
];

export interface ReconciliationResult {
  userBalancesCents: number;
  reservedPoolsCents: number;
  totalLiabilitiesCents: number;
  actualTreasuryCents: number;
  deltaCents: number;
  alertTriggered: boolean;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MAX_TOURNAMENT_DURATION_MS = 30 * DAY_MS;
const DAILY_WITHDRAWAL_LIMIT_CENTS = 200_000; // $2,000.00
const MIN_WITHDRAWAL_CENTS = 100; // $1.00
const MIN_DEPOSIT_CENTS = 500; // $5.00
const NEAR_LIMIT_SINGLE_CENTS = 150_000; // $1,500.00
const NEAR_LIMIT_CUMULATIVE_CENTS = 160_000; // 80% of daily $2,000 cap
const REVIEW_DELAY_HOURS = 6;

export class PaidDomainService {
  readonly accounts = new Map<string, PaidAccount>();
  private readonly ledger: PaidLedgerRow[] = [];
  private readonly ledgerByIdempotency = new Map<string, PaidLedgerRow>();
  private readonly usedDepositTxHashes = new Set<string>();
  readonly withdrawals = new Map<string, PaidWithdrawal>();
  private readonly withdrawalByUserIdem = new Map<string, PaidWithdrawal>();
  readonly tournaments = new Map<string, PaidTournament>();
  private readonly tournamentEntries = new Map<string, Map<string, { feePaidCents: number; status: 'active' | 'refunded' }>>();
  private readonly tournamentResults = new Map<string, Array<{ userId: string; score: number; verifiedAtMs: number }>>();
  readonly tournamentPayouts = new Map<string, Array<{ userId: string; rank: number; amountCents: number }>>();
  readonly tournamentAlerts: Array<{ tournamentId: string; severity: 'critical'; message: string; atMs: number }> = [];
  readonly auditAlerts: Array<{ eventType: string; details: Record<string, number>; atMs: number }> = [];
  readonly items = new Map<string, PaidItem>();
  private readonly itemSerials = new Set<string>();
  readonly listings = new Map<string, PaidMarketListing>();

  private activeAccountLocks = new Set<string>();
  private activeListingLocks = new Set<string>();

  registerAccount(userId: string, walletAddress: string, username: string, role: 'player' | 'admin' = 'player'): PaidAccount {
    const cleanWallet = validateWalletAddress(walletAddress);
    const existing = this.accounts.get(userId);
    if (existing) return existing;
    const acct: PaidAccount = {
      userId,
      walletAddress: cleanWallet,
      username,
      role,
      balanceCents: 0,
      totalDepositedCents: 0,
      totalWithdrawnCents: 0,
      isFrozen: false,
    };
    this.accounts.set(userId, acct);
    return acct;
  }

  getLedgerSnapshot(): ReadonlyArray<PaidLedgerRow> {
    return this.ledger.map((row) => Object.freeze({ ...row }));
  }

  getUserLedger(userId: string, limit = 50): PaidLedgerRow[] {
    return this.ledger
      .filter((r) => r.userId === userId)
      .slice(-limit)
      .reverse();
  }

  getUserItems(userId: string): PaidItem[] {
    const out: PaidItem[] = [];
    for (const item of this.items.values()) {
      if (item.ownerId === userId && item.status !== 'burned') {
        out.push({ ...item, metadata: { ...item.metadata } });
      }
    }
    return out;
  }

  getTournamentsWithCounts(userId?: string) {
    const rows: Array<
      PaidTournament & {
        participantsCount: number;
        entered: boolean;
      }
    > = [];
    for (const t of this.tournaments.values()) {
      if (t.status === 'needs_review') continue;
      const entries = this.tournamentEntries.get(t.id);
      let participantsCount = 0;
      let entered = false;
      if (entries) {
        for (const [uid, entry] of entries.entries()) {
          if (entry.status === 'active') {
            participantsCount += 1;
            if (userId && uid === userId) entered = true;
          }
        }
      }
      rows.push({
        ...t,
        prizeSplitBps: [...t.prizeSplitBps],
        participantsCount,
        entered,
      });
    }
    return rows.sort((a, b) => (a.panelNumber ?? 99) - (b.panelNumber ?? 99) || a.entryFeeCents - b.entryFeeCents);
  }

  getOpenMarketListings() {
    const rows: Array<{
      id: string;
      itemId: string;
      sellerId: string;
      sellerUsername: string;
      priceCents: number;
      status: 'open';
      serialCode: string;
      itemType: PaidItemType;
      title: string;
      rarity: PaidItem['rarity'];
      metadata: Record<string, string | number>;
    }> = [];
    for (const lst of this.listings.values()) {
      if (lst.status !== 'open') continue;
      const seller = this.accounts.get(lst.sellerId);
      const item = this.items.get(lst.itemId);
      if (!seller || seller.role !== 'player' || !item || item.status !== 'listed') continue;
      rows.push({
        id: lst.id,
        itemId: lst.itemId,
        sellerId: lst.sellerId,
        sellerUsername: seller.username,
        priceCents: lst.priceCents,
        status: 'open',
        serialCode: item.serialCode,
        itemType: item.itemType,
        title: item.title,
        rarity: item.rarity,
        metadata: { ...item.metadata },
      });
    }
    return rows.reverse();
  }

  mutateLedgerForbidden(): never {
    throw new ValidationError('LEDGER_IMMUTABLE_APPEND_ONLY', 'Ledger rows cannot be modified or deleted.', 403);
  }

  private withAccountLock<T>(userId: string, fn: () => T): T {
    if (this.activeAccountLocks.has(userId)) {
      throw new ValidationError('CONCURRENT_LOCK_CONFLICT', 'Account mutation already in flight.', 409);
    }
    this.activeAccountLocks.add(userId);
    try {
      return fn();
    } finally {
      this.activeAccountLocks.delete(userId);
    }
  }

  applyLedgerEntry(
    userId: string,
    entryType: LedgerEntryType,
    amountCents: number,
    referenceType: string,
    referenceId: string,
    idempotencyKey: string,
    nowMs = Date.now()
  ): PaidLedgerRow {
    if (!Number.isInteger(amountCents) || amountCents === 0) {
      throw new ValidationError('INVALID_LEDGER_AMOUNT', 'Ledger delta must be a non-zero integer.');
    }
    const existing = this.ledgerByIdempotency.get(idempotencyKey);
    if (existing) return existing;

    return this.withAccountLock(userId, () => {
      const acct = this.accounts.get(userId);
      if (!acct) throw new ValidationError('ACCOUNT_NOT_FOUND', 'Paid account not found.', 404);
      if (acct.isFrozen && amountCents < 0) {
        throw new ValidationError('ACCOUNT_FROZEN', 'Account is frozen.', 403);
      }
      const nextBalance = acct.balanceCents + amountCents;
      if (nextBalance < 0) {
        throw new ValidationError('INSUFFICIENT_BALANCE', 'Insufficient paid wallet balance.', 400);
      }

      acct.balanceCents = nextBalance;
      const row: PaidLedgerRow = Object.freeze({
        id: crypto.randomUUID(),
        userId,
        entryType,
        amountCents,
        balanceAfterCents: nextBalance,
        referenceType,
        referenceId,
        idempotencyKey,
        createdAtMs: nowMs,
      });
      this.ledger.push(row);
      this.ledgerByIdempotency.set(idempotencyKey, row);
      return row;
    });
  }

  creditVerifiedDeposit(userId: string, txHash: string, amountCents: number, nowMs = Date.now()): PaidLedgerRow {
    const cleanHash = validateTxHash(txHash);
    validatePositiveInt(amountCents, MIN_DEPOSIT_CENTS, 100_000_000, 'amountCents');
    if (this.usedDepositTxHashes.has(cleanHash)) {
      const existing = this.ledgerByIdempotency.get(`deposit:${cleanHash}`);
      if (existing) return existing;
      throw new ValidationError('TX_HASH_ALREADY_USED', 'Deposit transaction hash already used.', 409);
    }
    this.usedDepositTxHashes.add(cleanHash);
    const ledgerRow = this.applyLedgerEntry(
      userId,
      'deposit_credit',
      amountCents,
      'polygon_deposit',
      cleanHash,
      `deposit:${cleanHash}`,
      nowMs
    );
    const acct = this.accounts.get(userId)!;
    acct.totalDepositedCents += amountCents;
    return ledgerRow;
  }

  requestWithdrawal(
    userId: string,
    destinationWallet: string,
    amountCents: number,
    chainId: 137 | 80002,
    rawIdempotencyKey: string,
    nowMs = Date.now()
  ): PaidWithdrawal {
    const wallet = validateWalletAddress(destinationWallet);
    validatePositiveInt(amountCents, MIN_WITHDRAWAL_CENTS, DAILY_WITHDRAWAL_LIMIT_CENTS, 'amountCents');
    const idem = validateIdempotencyKey(rawIdempotencyKey);
    const lookupKey = `${userId}:${idem}`;

    const existing = this.withdrawalByUserIdem.get(lookupKey);
    if (existing) return existing;

    const cutoff = nowMs - DAY_MS;
    let dailyUsed = 0;
    for (const wd of this.withdrawals.values()) {
      if (wd.userId === userId && wd.status !== 'rejected' && wd.createdAtMs >= cutoff) {
        dailyUsed += wd.amountCents;
      }
    }
    if (dailyUsed + amountCents > DAILY_WITHDRAWAL_LIMIT_CENTS) {
      throw new ValidationError('DAILY_WITHDRAWAL_LIMIT_EXCEEDED', 'Daily $2,000 withdrawal limit exceeded.', 400);
    }

    const reviewRequired =
      amountCents >= NEAR_LIMIT_SINGLE_CENTS || dailyUsed + amountCents >= NEAR_LIMIT_CUMULATIVE_CENTS;
    const wdId = crypto.randomUUID();

    this.applyLedgerEntry(
      userId,
      'withdrawal_hold_debit',
      -amountCents,
      'withdrawal',
      wdId,
      `withdrawal:${lookupKey}`,
      nowMs
    );

    const wd: PaidWithdrawal = {
      id: wdId,
      userId,
      destinationWallet: wallet,
      amountCents,
      idempotencyKey: idem,
      chainId,
      status: reviewRequired ? 'pending_manual_review' : 'queued',
      reviewRequired,
      availableAfterMs: reviewRequired ? nowMs + REVIEW_DELAY_HOURS * HOUR_MS : nowMs,
      createdAtMs: nowMs,
    };
    this.withdrawals.set(wd.id, wd);
    this.withdrawalByUserIdem.set(lookupKey, wd);
    return wd;
  }

  reconcileTreasury(actualTreasuryCents: number, nowMs = Date.now()): ReconciliationResult {
    let userBalancesCents = 0;
    for (const acct of this.accounts.values()) {
      userBalancesCents += acct.balanceCents;
    }
    let reservedPoolsCents = 0;
    for (const t of this.tournaments.values()) {
      if (
        t.status === 'registration_open' ||
        t.status === 'registration_closed' ||
        t.status === 'active' ||
        t.status === 'settling' ||
        t.status === 'cancelled_refunding' ||
        t.status === 'needs_review'
      ) {
        reservedPoolsCents += t.prizePoolCents;
      }
    }
    const totalLiabilitiesCents = userBalancesCents + reservedPoolsCents;
    const deltaCents = actualTreasuryCents - totalLiabilitiesCents;
    const alertTriggered = totalLiabilitiesCents > actualTreasuryCents;
    if (alertTriggered) {
      this.auditAlerts.push({
        eventType: 'TREASURY_RECONCILIATION_DEFICIT',
        details: {
          userBalancesCents,
          reservedPoolsCents,
          totalLiabilitiesCents,
          actualTreasuryCents,
          deficitCents: totalLiabilitiesCents - actualTreasuryCents,
        },
        atMs: nowMs,
      });
    }
    return {
      userBalancesCents,
      reservedPoolsCents,
      totalLiabilitiesCents,
      actualTreasuryCents,
      deltaCents,
      alertTriggered,
    };
  }

  createTournament(
    actorUserId: string,
    params: {
      panelNumber?: number;
      title: string;
      entryFeeCents: number;
      registrationClosesAtMs: number;
      startsAtMs: number;
      endsAtMs: number;
      minParticipants: number;
      maxParticipants: number;
      maxWinners: number;
      prizeSplitBps: number[];
    }
  ): PaidTournament {
    assertNoDemoContamination(params);
    const actor = this.accounts.get(actorUserId);
    if (!actor || actor.role !== 'admin') {
      throw new ValidationError('FORBIDDEN_ADMIN_ONLY', 'Only administrators can create tournaments.', 403);
    }
    const title = validateSafeTitle(params.title);
    const entryFeeCents = validatePositiveInt(params.entryFeeCents, 100, 5000, 'entryFeeCents');
    const minParticipants = validatePositiveInt(params.minParticipants, 2, 10000, 'minParticipants');
    const maxParticipants = validatePositiveInt(params.maxParticipants, minParticipants, 10000, 'maxParticipants');
    const maxWinners = validatePositiveInt(params.maxWinners, 1, 1000, 'maxWinners');
    const panelNumber =
      params.panelNumber !== undefined
        ? validatePositiveInt(params.panelNumber, 1, 5, 'panelNumber')
        : undefined;

    if (params.registrationClosesAtMs > params.startsAtMs) {
      throw new ValidationError('INVALID_SCHEDULE', 'registrationClosesAt must be <= startsAt.');
    }
    const duration = params.endsAtMs - params.startsAtMs;
    if (duration < HOUR_MS || duration > MAX_TOURNAMENT_DURATION_MS) {
      throw new ValidationError('INVALID_TOURNAMENT_DURATION', 'Duration must be between 1 hour and 30 days.');
    }
    if (
      !Array.isArray(params.prizeSplitBps) ||
      params.prizeSplitBps.length < 1 ||
      params.prizeSplitBps.length > maxWinners ||
      params.prizeSplitBps.some((b) => !Number.isInteger(b) || b <= 0) ||
      params.prizeSplitBps.reduce((acc, b) => acc + b, 0) !== 10000
    ) {
      throw new ValidationError('INVALID_PRIZE_SPLIT', 'Prize split must sum strictly to 10000 bps (100%).');
    }

    const t: PaidTournament = {
      id: crypto.randomUUID(),
      ...(panelNumber !== undefined ? { panelNumber } : {}),
      title,
      entryFeeCents,
      registrationClosesAtMs: params.registrationClosesAtMs,
      startsAtMs: params.startsAtMs,
      endsAtMs: params.endsAtMs,
      minParticipants,
      maxParticipants,
      maxWinners,
      prizeSplitBps: [...params.prizeSplitBps],
      status: 'registration_open',
      prizePoolCents: 0,
      createdBy: actorUserId,
      lastError: null,
    };
    this.tournaments.set(t.id, t);
    this.tournamentEntries.set(t.id, new Map());
    this.tournamentResults.set(t.id, []);
    return t;
  }

  updateTournamentParameters(
    actorUserId: string,
    tournamentId: string,
    patch: Partial<Pick<PaidTournament, 'entryFeeCents' | 'prizeSplitBps' | 'maxWinners' | 'minParticipants' | 'endsAtMs'>>,
    nowMs = Date.now()
  ): PaidTournament {
    const actor = this.accounts.get(actorUserId);
    if (!actor || actor.role !== 'admin') {
      throw new ValidationError('FORBIDDEN_ADMIN_ONLY', 'Only administrators can edit tournaments.', 403);
    }
    const t = this.tournaments.get(tournamentId);
    if (!t) throw new ValidationError('TOURNAMENT_NOT_FOUND', 'Tournament not found.', 404);
    if (t.status !== 'registration_open' || nowMs >= t.startsAtMs) {
      throw new ValidationError('TOURNAMENT_PARAMETERS_LOCKED_AFTER_START', 'Parameters cannot change after tournament start.', 409);
    }
    if (patch.entryFeeCents !== undefined) {
      t.entryFeeCents = validatePositiveInt(patch.entryFeeCents, 100, 5000, 'entryFeeCents');
    }
    if (patch.maxWinners !== undefined) {
      t.maxWinners = validatePositiveInt(patch.maxWinners, 1, 1000, 'maxWinners');
    }
    if (patch.minParticipants !== undefined) {
      t.minParticipants = validatePositiveInt(patch.minParticipants, 2, t.maxParticipants, 'minParticipants');
    }
    if (patch.endsAtMs !== undefined) {
      const dur = patch.endsAtMs - t.startsAtMs;
      if (dur < HOUR_MS || dur > MAX_TOURNAMENT_DURATION_MS) {
        throw new ValidationError('INVALID_TOURNAMENT_DURATION', 'Duration must be 1 hour to 30 days.');
      }
      t.endsAtMs = patch.endsAtMs;
    }
    if (patch.prizeSplitBps !== undefined) {
      if (
        patch.prizeSplitBps.length < 1 ||
        patch.prizeSplitBps.length > t.maxWinners ||
        patch.prizeSplitBps.some((b) => !Number.isInteger(b) || b <= 0) ||
        patch.prizeSplitBps.reduce((a, b) => a + b, 0) !== 10000
      ) {
        throw new ValidationError('INVALID_PRIZE_SPLIT', 'Prize split must sum strictly to 10000 bps.');
      }
      t.prizeSplitBps = [...patch.prizeSplitBps];
    }
    return t;
  }

  enterTournament(tournamentId: string, userId: string, nowMs = Date.now()): void {
    const t = this.tournaments.get(tournamentId);
    if (!t) throw new ValidationError('TOURNAMENT_NOT_FOUND', 'Tournament not found.', 404);
    if (t.status !== 'registration_open' || nowMs >= t.registrationClosesAtMs || nowMs >= t.startsAtMs) {
      throw new ValidationError('TOURNAMENT_REGISTRATION_CLOSED', 'Registration is closed.', 400);
    }
    const entries = this.tournamentEntries.get(tournamentId)!;
    if (entries.has(userId)) return;
    if (entries.size >= t.maxParticipants) {
      throw new ValidationError('TOURNAMENT_FULL', 'Tournament is full.', 400);
    }

    this.applyLedgerEntry(
      userId,
      'tournament_entry_debit',
      -t.entryFeeCents,
      'tournament_entry',
      t.id,
      `entry:${t.id}:${userId}`,
      nowMs
    );
    entries.set(userId, { feePaidCents: t.entryFeeCents, status: 'active' });
    t.prizePoolCents += t.entryFeeCents;
  }

  recordServerVerifiedResult(tournamentId: string, userId: string, score: number, nowMs = Date.now()): void {
    const t = this.tournaments.get(tournamentId);
    if (!t) throw new ValidationError('TOURNAMENT_NOT_FOUND', 'Tournament not found.', 404);
    const entries = this.tournamentEntries.get(tournamentId)!;
    const entry = entries.get(userId);
    if (!entry || entry.status !== 'active') {
      throw new ValidationError('NOT_REGISTERED', 'User is not an active participant.', 403);
    }
    const list = this.tournamentResults.get(tournamentId)!;
    const existing = list.find((r) => r.userId === userId);
    if (existing) {
      if (score > existing.score) {
        existing.score = score;
        existing.verifiedAtMs = nowMs;
      }
    } else {
      list.push({ userId, score, verifiedAtMs: nowMs });
    }
  }

  processTournamentLifecycle(nowMs: number): { processed: number; flaggedForReview: number } {
    let processed = 0;
    let flaggedForReview = 0;

    for (const t of this.tournaments.values()) {
      if (t.status !== 'registration_open' && t.status !== 'registration_closed' && t.status !== 'active') {
        continue;
      }

      try {
        if (t.status === 'registration_open' && nowMs >= t.registrationClosesAtMs) {
          const entries = this.tournamentEntries.get(t.id)!;
          const activeEntries = [...entries.entries()].filter(([, e]) => e.status === 'active');

          if (activeEntries.length < t.minParticipants) {
            t.status = 'cancelled_refunding';
            for (const [uid, entry] of activeEntries) {
              this.applyLedgerEntry(
                uid,
                'tournament_refund_credit',
                entry.feePaidCents,
                'tournament_refund',
                t.id,
                `refund:${t.id}:${uid}`,
                nowMs
              );
              entry.status = 'refunded';
            }
            t.prizePoolCents = 0;
            t.status = 'cancelled_refunded';
          } else {
            t.status = nowMs >= t.startsAtMs ? 'active' : 'registration_closed';
          }
          processed += 1;
          continue;
        }

        if (t.status === 'registration_closed' && nowMs >= t.startsAtMs) {
          t.status = 'active';
          processed += 1;
          continue;
        }

        if (t.status === 'active' && nowMs >= t.endsAtMs) {
          t.status = 'settling';
          const results = [...(this.tournamentResults.get(t.id) ?? [])]
            .filter((r) => this.tournamentEntries.get(t.id)?.get(r.userId)?.status === 'active')
            .sort((a, b) => b.score - a.score || a.verifiedAtMs - b.verifiedAtMs || a.userId.localeCompare(b.userId));

          const winnerCap = Math.min(t.maxWinners, t.prizeSplitBps.length);
          const winners = results.slice(0, winnerCap);
          if (winners.length === 0) {
            throw new Error('NO_VERIFIED_RESULTS_AT_SETTLEMENT');
          }

          // Compute all payouts before applying so errors never cause partial payout
          const planned = winners.map((w, idx) => {
            const rank = idx + 1;
            const amountCents = Math.floor((t.prizePoolCents * t.prizeSplitBps[idx]) / 10000);
            return { userId: w.userId, rank, amountCents };
          });

          const payoutRows: Array<{ userId: string; rank: number; amountCents: number }> = [];
          for (const p of planned) {
            if (p.amountCents > 0) {
              this.applyLedgerEntry(
                p.userId,
                'tournament_prize_credit',
                p.amountCents,
                'tournament_payout',
                t.id,
                `payout:${t.id}:${p.rank}:${p.userId}`,
                nowMs
              );
              payoutRows.push(p);
            }
          }
          this.tournamentPayouts.set(t.id, payoutRows);
          t.status = 'completed';
          processed += 1;
        }
      } catch (err) {
        t.status = 'needs_review';
        t.lastError = err instanceof Error ? err.message : 'SETTLEMENT_ERROR';
        this.tournamentAlerts.push({
          tournamentId: t.id,
          severity: 'critical',
          message: t.lastError,
          atMs: nowMs,
        });
        flaggedForReview += 1;
      }
    }

    return { processed, flaggedForReview };
  }

  mintPaidItem(
    actorUserId: string,
    ownerId: string,
    serialCode: string,
    itemType: PaidItem['itemType'],
    rarity: PaidItem['rarity'],
    title?: string,
    metadata?: Record<string, string | number>
  ): PaidItem {
    const actor = this.accounts.get(actorUserId);
    if (!actor || actor.role !== 'admin') {
      throw new ValidationError('FORBIDDEN_ADMIN_ONLY', 'Only server/admin can mint paid items.', 403);
    }
    if (!/^[A-Z0-9-]{8,48}$/.test(serialCode)) {
      throw new ValidationError('INVALID_SERIAL_CODE', 'Invalid serial code.');
    }
    if (this.itemSerials.has(serialCode)) {
      throw new ValidationError('DUPLICATE_ITEM_SERIAL', 'Item serial already exists.', 409);
    }
    if (!this.accounts.has(ownerId)) {
      throw new ValidationError('OWNER_NOT_FOUND', 'Owner account not found.', 404);
    }
    this.itemSerials.add(serialCode);
    const item: PaidItem = {
      id: crypto.randomUUID(),
      serialCode,
      itemType,
      title: title ? validateSafeTitle(title) : serialCode,
      rarity,
      ownerId,
      status: 'inventory',
      metadata: metadata ? { ...metadata } : {},
    };
    this.items.set(item.id, item);
    return item;
  }

  createMarketListing(sellerId: string, itemId: string, priceCents: number): PaidMarketListing {
    validatePositiveInt(priceCents, 100, 10_000_000, 'priceCents');
    const seller = this.accounts.get(sellerId);
    if (!seller || seller.role !== 'player' || seller.isFrozen) {
      throw new ValidationError('P2P_PLAYERS_ONLY', 'Only active players can list items on the P2P market.', 403);
    }
    const item = this.items.get(itemId);
    if (!item || item.ownerId !== sellerId) {
      throw new ValidationError('ITEM_OWNERSHIP_INVALID', 'You do not own this item.', 403);
    }
    if (item.status !== 'inventory') {
      throw new ValidationError('ITEM_NOT_LISTABLE', 'Item is already listed or locked.', 409);
    }
    for (const lst of this.listings.values()) {
      if (lst.itemId === itemId && lst.status === 'open') {
        throw new ValidationError('ALREADY_LISTED', 'Item already has an open listing.', 409);
      }
    }
    item.status = 'listed';
    const listing: PaidMarketListing = {
      id: crypto.randomUUID(),
      itemId,
      sellerId,
      buyerId: null,
      priceCents,
      status: 'open',
    };
    this.listings.set(listing.id, listing);
    return listing;
  }

  cancelMarketListing(sellerId: string, listingId: string): PaidMarketListing {
    const listing = this.listings.get(listingId);
    if (!listing || listing.status !== 'open') {
      throw new ValidationError('LISTING_NOT_OPEN', 'Listing is no longer open.', 409);
    }
    if (listing.sellerId !== sellerId) {
      throw new ValidationError('ITEM_OWNERSHIP_INVALID', 'Only the owner can cancel this listing.', 403);
    }
    const item = this.items.get(listing.itemId);
    if (item && item.ownerId === sellerId) {
      item.status = 'inventory';
    }
    listing.status = 'cancelled';
    return listing;
  }

  buyMarketListing(listingId: string, buyerId: string, rawIdempotencyKey: string, nowMs = Date.now()): PaidMarketListing {
    const idem = validateIdempotencyKey(rawIdempotencyKey);
    if (this.activeListingLocks.has(listingId)) {
      throw new ValidationError('CONCURRENT_LISTING_CONFLICT', 'Listing purchase already in progress.', 409);
    }
    this.activeListingLocks.add(listingId);
    try {
      const listing = this.listings.get(listingId);
      if (!listing || listing.status !== 'open') {
        throw new ValidationError('LISTING_NOT_OPEN', 'Listing is no longer open.', 409);
      }
      if (listing.sellerId === buyerId) {
        throw new ValidationError('CANNOT_BUY_OWN_LISTING', 'Cannot buy your own listing.', 400);
      }
      const seller = this.accounts.get(listing.sellerId);
      const buyer = this.accounts.get(buyerId);
      if (!seller || seller.role !== 'player' || !buyer || buyer.role !== 'player') {
        throw new ValidationError('P2P_PLAYERS_ONLY', 'Marketplace trades occur strictly between players.', 403);
      }
      const item = this.items.get(listing.itemId);
      if (!item || item.ownerId !== listing.sellerId || item.status !== 'listed') {
        throw new ValidationError('ITEM_OWNERSHIP_INVALID', 'Item ownership mismatch.', 409);
      }

      // Debit buyer first (throws on insufficient balance before crediting seller)
      this.applyLedgerEntry(
        buyerId,
        'market_buy_debit',
        -listing.priceCents,
        'market_listing',
        listing.id,
        `mkt_buy:${listing.id}:${idem}`,
        nowMs
      );
      this.applyLedgerEntry(
        listing.sellerId,
        'market_sell_credit',
        listing.priceCents,
        'market_listing',
        listing.id,
        `mkt_sell:${listing.id}:${idem}`,
        nowMs
      );

      item.ownerId = buyerId;
      item.status = 'inventory';
      listing.buyerId = buyerId;
      listing.status = 'sold';
      return listing;
    } finally {
      this.activeListingLocks.delete(listingId);
    }
  }
}

export function seedOfficialTournamentPanels(
  svc: PaidDomainService,
  adminId: string,
  nowMs = Date.now()
): PaidTournament[] {
  const existingPanels = new Set(
    Array.from(svc.tournaments.values())
      .filter((t) => t.status === 'registration_open' && typeof t.panelNumber === 'number')
      .map((t) => t.panelNumber!)
  );
  const created: PaidTournament[] = [];
  for (const spec of OFFICIAL_TOURNAMENT_PANELS) {
    if (existingPanels.has(spec.panelNumber)) continue;
    const closeOffsetMs = (4 + spec.panelNumber * 2) * HOUR_MS;
    const t = svc.createTournament(adminId, {
      panelNumber: spec.panelNumber,
      title: spec.title,
      entryFeeCents: spec.entryFeeCents,
      registrationClosesAtMs: nowMs + closeOffsetMs,
      startsAtMs: nowMs + closeOffsetMs + 15 * 60 * 1000,
      endsAtMs: nowMs + closeOffsetMs + 3 * HOUR_MS,
      minParticipants: spec.minParticipants,
      maxParticipants: spec.maxParticipants,
      maxWinners: spec.maxWinners,
      prizeSplitBps: [...spec.prizeSplitBps],
    });
    created.push(t);
  }
  return created;
}

-- ============================================================================
-- Randor 2D RTS — Hardened Paid-Mode Supabase Schema, RLS, Ledger & Scheduler
-- Zero shared tables with client-side Demo mode.
-- Zero client mutations: all writes restricted strictly to server service_role.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 0. Cleanup Legacy Insecure Policies & Exposed Client-Callable RPCs
-- ----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.rts_register_wallet(TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.rts_register_wallet(TEXT, TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.rts_register_wallet(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.rts_update_crest(TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.rts_update_language(TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.rts_get_my_state(TEXT, TEXT);
DROP FUNCTION IF EXISTS public.rts_deposit_live_usd(TEXT, TEXT, NUMERIC, TEXT);
DROP FUNCTION IF EXISTS public.rts_buy_coins(TEXT, TEXT, INTEGER, NUMERIC);
DROP FUNCTION IF EXISTS public.rts_earn_live_coins(TEXT, TEXT, INTEGER);
DROP FUNCTION IF EXISTS public.rts_spend_coins(TEXT, TEXT, INTEGER);
DROP FUNCTION IF EXISTS public.rts_sync_resources(TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, TEXT);
DROP FUNCTION IF EXISTS public.rts_sync_resources(TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, TEXT, BIGINT, TEXT, INTEGER);
DROP FUNCTION IF EXISTS public.rts_mark_live_entry_paid(TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public._rts_hash_secret(TEXT);

DROP POLICY IF EXISTS players_own_update ON public.players;
DROP POLICY IF EXISTS resources_own_all ON public.player_resources;
DROP POLICY IF EXISTS saves_own_all ON public.match_saves;
DROP TABLE IF EXISTS public.multiplayer_rooms CASCADE;
DROP TABLE IF EXISTS public.p2p_market_listings CASCADE;

-- ----------------------------------------------------------------------------
-- 1. Paid Accounts & Roles (Completely Separate from Client-Side Demo)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.paid_accounts (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  wallet_address TEXT NOT NULL UNIQUE
    CONSTRAINT chk_paid_wallet_hex CHECK (wallet_address ~ '^0x[a-f0-9]{40}$'),
  username TEXT NOT NULL
    CONSTRAINT chk_paid_username_len CHECK (char_length(username) BETWEEN 2 AND 24)
    CONSTRAINT chk_paid_username_safe CHECK (username !~ '[<>"''`&/\\;]'),
  role TEXT NOT NULL DEFAULT 'player'
    CONSTRAINT chk_paid_role CHECK (role IN ('player', 'admin')),
  balance_cents BIGINT NOT NULL DEFAULT 0
    CONSTRAINT chk_paid_balance_nonneg CHECK (balance_cents >= 0),
  total_deposited_cents BIGINT NOT NULL DEFAULT 0
    CONSTRAINT chk_paid_deposited_nonneg CHECK (total_deposited_cents >= 0),
  total_withdrawn_cents BIGINT NOT NULL DEFAULT 0
    CONSTRAINT chk_paid_withdrawn_nonneg CHECK (total_withdrawn_cents >= 0),
  is_frozen BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. Append-Only Immutable Wallet Ledger
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.paid_wallet_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.paid_accounts(user_id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL
    CONSTRAINT chk_ledger_entry_type CHECK (entry_type IN (
      'deposit_credit',
      'tournament_entry_debit',
      'tournament_refund_credit',
      'tournament_prize_credit',
      'market_buy_debit',
      'market_sell_credit',
      'withdrawal_hold_debit',
      'withdrawal_reject_credit',
      'admin_adjustment'
    )),
  amount_cents BIGINT NOT NULL
    CONSTRAINT chk_ledger_nonzero CHECK (amount_cents <> 0),
  balance_after_cents BIGINT NOT NULL
    CONSTRAINT chk_ledger_bal_nonneg CHECK (balance_after_cents >= 0),
  reference_type TEXT NOT NULL,
  reference_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_paid_ledger_user_created
  ON public.paid_wallet_ledger(user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public._paid_block_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION 'LEDGER_IMMUTABLE_APPEND_ONLY';
END;
$$;

DROP TRIGGER IF EXISTS trg_paid_ledger_immutable ON public.paid_wallet_ledger;
CREATE TRIGGER trg_paid_ledger_immutable
  BEFORE UPDATE OR DELETE ON public.paid_wallet_ledger
  FOR EACH ROW EXECUTE FUNCTION public._paid_block_ledger_mutation();

-- ----------------------------------------------------------------------------
-- 3. On-Chain Verified Polygon Deposits (Min $5.00 = 500 cents)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.paid_deposits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.paid_accounts(user_id) ON DELETE RESTRICT,
  wallet_address TEXT NOT NULL
    CONSTRAINT chk_dep_wallet_hex CHECK (wallet_address ~ '^0x[a-f0-9]{40}$'),
  chain_id INTEGER NOT NULL
    CONSTRAINT chk_dep_chain_id CHECK (chain_id IN (137, 80002)),
  chain_tx_hash TEXT NOT NULL UNIQUE
    CONSTRAINT chk_dep_tx_hash CHECK (chain_tx_hash ~ '^0x[a-f0-9]{64}$'),
  amount_cents BIGINT NOT NULL
    CONSTRAINT chk_dep_min_5_usd CHECK (amount_cents >= 500),
  block_number BIGINT NOT NULL CONSTRAINT chk_dep_block_pos CHECK (block_number > 0),
  confirmations INTEGER NOT NULL CONSTRAINT chk_dep_conf_pos CHECK (confirmations >= 1),
  status TEXT NOT NULL DEFAULT 'confirmed'
    CONSTRAINT chk_dep_status CHECK (status IN ('confirmed', 'flagged')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_paid_deposits_user_created
  ON public.paid_deposits(user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. Withdrawals ($1.00 Min, $2,000/day Server Cap, Manual Review & Idempotency)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.paid_withdrawals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.paid_accounts(user_id) ON DELETE RESTRICT,
  destination_wallet TEXT NOT NULL
    CONSTRAINT chk_wd_wallet_hex CHECK (destination_wallet ~ '^0x[a-f0-9]{40}$'),
  amount_cents BIGINT NOT NULL
    CONSTRAINT chk_wd_bounds CHECK (amount_cents >= 100 AND amount_cents <= 200000),
  idempotency_key TEXT NOT NULL,
  chain_id INTEGER NOT NULL
    CONSTRAINT chk_wd_chain_id CHECK (chain_id IN (137, 80002)),
  status TEXT NOT NULL DEFAULT 'queued'
    CONSTRAINT chk_wd_status CHECK (status IN (
      'queued',
      'pending_manual_review',
      'approved',
      'broadcasting',
      'settled',
      'rejected',
      'failed'
    )),
  review_required BOOLEAN NOT NULL DEFAULT false,
  reviewed_by UUID NULL REFERENCES public.paid_accounts(user_id),
  reviewed_at TIMESTAMPTZ NULL,
  available_after TIMESTAMPTZ NOT NULL DEFAULT now(),
  chain_tx_hash TEXT NULL UNIQUE
    CONSTRAINT chk_wd_tx_hash CHECK (chain_tx_hash IS NULL OR chain_tx_hash ~ '^0x[a-f0-9]{64}$'),
  failure_reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_wd_user_idempotency UNIQUE (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_paid_withdrawals_user_window
  ON public.paid_withdrawals(user_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. Dynamic Server-Scheduled Tournaments
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.paid_tournaments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  panel_number SMALLINT NULL
    CONSTRAINT chk_tourn_panel_number CHECK (panel_number IS NULL OR panel_number BETWEEN 1 AND 5),
  title TEXT NOT NULL
    CONSTRAINT chk_tourn_title_len CHECK (char_length(title) BETWEEN 3 AND 80)
    CONSTRAINT chk_tourn_title_safe CHECK (title !~ '[<>"''`&\\;]'),
  entry_fee_cents INTEGER NOT NULL
    CONSTRAINT chk_tourn_entry_fee CHECK (entry_fee_cents BETWEEN 100 AND 5000),
  registration_closes_at TIMESTAMPTZ NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  min_participants INTEGER NOT NULL
    CONSTRAINT chk_tourn_min_participants CHECK (min_participants >= 2),
  max_participants INTEGER NOT NULL
    CONSTRAINT chk_tourn_max_participants CHECK (max_participants >= min_participants AND max_participants <= 10000),
  max_winners INTEGER NOT NULL
    CONSTRAINT chk_tourn_max_winners CHECK (max_winners BETWEEN 1 AND 1000),
  prize_split_bps INTEGER[] NOT NULL,
  status TEXT NOT NULL DEFAULT 'registration_open'
    CONSTRAINT chk_tourn_status CHECK (status IN (
      'registration_open',
      'registration_closed',
      'active',
      'settling',
      'completed',
      'cancelled_refunding',
      'cancelled_refunded',
      'needs_review'
    )),
  prize_pool_cents BIGINT NOT NULL DEFAULT 0
    CONSTRAINT chk_tourn_pool_nonneg CHECK (prize_pool_cents >= 0),
  created_by UUID NOT NULL REFERENCES public.paid_accounts(user_id),
  settled_at TIMESTAMPTZ NULL,
  last_error TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_tourn_reg_before_start CHECK (registration_closes_at <= starts_at),
  CONSTRAINT chk_tourn_duration_bounds CHECK (
    ends_at >= starts_at + interval '1 hour'
    AND ends_at <= starts_at + interval '30 days'
  )
);

ALTER TABLE public.paid_tournaments
  ADD COLUMN IF NOT EXISTS panel_number SMALLINT NULL;

CREATE OR REPLACE FUNCTION public._paid_validate_tournament()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_bps INTEGER;
  v_sum INTEGER := 0;
BEGIN
  IF array_length(NEW.prize_split_bps, 1) IS NULL
     OR array_length(NEW.prize_split_bps, 1) < 1
     OR array_length(NEW.prize_split_bps, 1) > NEW.max_winners THEN
    RAISE EXCEPTION 'INVALID_PRIZE_SPLIT_LENGTH';
  END IF;

  FOREACH v_bps IN ARRAY NEW.prize_split_bps LOOP
    IF v_bps <= 0 THEN
      RAISE EXCEPTION 'INVALID_PRIZE_SPLIT_VALUE';
    END IF;
    v_sum := v_sum + v_bps;
  END LOOP;

  IF v_sum <> 10000 THEN
    RAISE EXCEPTION 'PRIZE_SPLIT_MUST_SUM_TO_10000_BPS';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF (
      NEW.entry_fee_cents IS DISTINCT FROM OLD.entry_fee_cents OR
      NEW.registration_closes_at IS DISTINCT FROM OLD.registration_closes_at OR
      NEW.starts_at IS DISTINCT FROM OLD.starts_at OR
      NEW.ends_at IS DISTINCT FROM OLD.ends_at OR
      NEW.min_participants IS DISTINCT FROM OLD.min_participants OR
      NEW.max_participants IS DISTINCT FROM OLD.max_participants OR
      NEW.max_winners IS DISTINCT FROM OLD.max_winners OR
      NEW.prize_split_bps IS DISTINCT FROM OLD.prize_split_bps
    ) THEN
      IF OLD.status <> 'registration_open' OR now() >= OLD.starts_at THEN
        RAISE EXCEPTION 'TOURNAMENT_PARAMETERS_LOCKED_AFTER_START';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_paid_tournament_guard ON public.paid_tournaments;
CREATE TRIGGER trg_paid_tournament_guard
  BEFORE INSERT OR UPDATE ON public.paid_tournaments
  FOR EACH ROW EXECUTE FUNCTION public._paid_validate_tournament();

CREATE TABLE IF NOT EXISTS public.paid_tournament_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.paid_tournaments(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES public.paid_accounts(user_id) ON DELETE RESTRICT,
  fee_paid_cents INTEGER NOT NULL CONSTRAINT chk_entry_fee_pos CHECK (fee_paid_cents >= 100),
  status TEXT NOT NULL DEFAULT 'active'
    CONSTRAINT chk_entry_status CHECK (status IN ('active', 'refunded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_tourn_entry_user UNIQUE (tournament_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.paid_tournament_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.paid_tournaments(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES public.paid_accounts(user_id) ON DELETE RESTRICT,
  score BIGINT NOT NULL CONSTRAINT chk_tourn_score_nonneg CHECK (score >= 0),
  replay_digest TEXT NOT NULL
    CONSTRAINT chk_replay_digest CHECK (replay_digest ~ '^[a-f0-9]{64}$'),
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_tourn_result_user UNIQUE (tournament_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.paid_tournament_payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.paid_tournaments(id) ON DELETE RESTRICT,
  user_id UUID NOT NULL REFERENCES public.paid_accounts(user_id) ON DELETE RESTRICT,
  rank INTEGER NOT NULL CONSTRAINT chk_payout_rank_pos CHECK (rank BETWEEN 1 AND 1000),
  amount_cents BIGINT NOT NULL CONSTRAINT chk_payout_amount_pos CHECK (amount_cents > 0),
  ledger_id UUID NOT NULL REFERENCES public.paid_wallet_ledger(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_tourn_payout_user UNIQUE (tournament_id, user_id),
  CONSTRAINT uq_tourn_payout_rank UNIQUE (tournament_id, rank)
);

CREATE TABLE IF NOT EXISTS public.paid_tournament_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tournament_id UUID NOT NULL REFERENCES public.paid_tournaments(id) ON DELETE RESTRICT,
  severity TEXT NOT NULL DEFAULT 'critical' CHECK (severity IN ('warning', 'critical')),
  message TEXT NOT NULL,
  resolved BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 6. Paid Items & Internal Marketplace (Unique Ownership + Anti-Double-Sell)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.paid_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  serial_code TEXT NOT NULL UNIQUE
    CONSTRAINT chk_item_serial CHECK (serial_code ~ '^[A-Z0-9-]{8,48}$'),
  item_type TEXT NOT NULL
    CONSTRAINT chk_item_type CHECK (item_type IN (
      'character_unit',
      'tank_unit',
      'coin_pack',
      'banner_skin',
      'castle_skin',
      'command_emblem',
      'siege_kit'
    )),
  title TEXT NOT NULL DEFAULT '',
  rarity TEXT NOT NULL
    CONSTRAINT chk_item_rarity CHECK (rarity IN ('common', 'rare', 'epic', 'legendary')),
  owner_id UUID NOT NULL REFERENCES public.paid_accounts(user_id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'inventory'
    CONSTRAINT chk_item_status CHECK (status IN ('inventory', 'listed', 'locked', 'burned')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  mint_source TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.paid_items
  ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.paid_items DROP CONSTRAINT IF EXISTS chk_item_type;
ALTER TABLE public.paid_items
  ADD CONSTRAINT chk_item_type CHECK (item_type IN (
    'character_unit',
    'tank_unit',
    'coin_pack',
    'banner_skin',
    'castle_skin',
    'command_emblem',
    'siege_kit'
  ));

CREATE INDEX IF NOT EXISTS idx_paid_items_owner ON public.paid_items(owner_id);

CREATE TABLE IF NOT EXISTS public.paid_market_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID NOT NULL REFERENCES public.paid_items(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES public.paid_accounts(user_id) ON DELETE RESTRICT,
  buyer_id UUID NULL REFERENCES public.paid_accounts(user_id) ON DELETE RESTRICT,
  price_cents BIGINT NOT NULL
    CONSTRAINT chk_mkt_price_min CHECK (price_cents >= 100 AND price_cents <= 10000000),
  status TEXT NOT NULL DEFAULT 'open'
    CONSTRAINT chk_mkt_status CHECK (status IN ('open', 'sold', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_paid_market_one_open_per_item
  ON public.paid_market_listings(item_id) WHERE status = 'open';

-- ----------------------------------------------------------------------------
-- 7. Treasury Reconciliation & Security Audit Logs
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.paid_reconciliation_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  total_user_balances_cents BIGINT NOT NULL,
  reserved_tournament_pools_cents BIGINT NOT NULL,
  total_liabilities_cents BIGINT NOT NULL,
  actual_treasury_cents BIGINT NOT NULL,
  delta_cents BIGINT NOT NULL,
  alert_triggered BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.paid_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID NULL,
  event_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 8. Strict Row Level Security (RLS) Across ALL Tables
-- ----------------------------------------------------------------------------

ALTER TABLE public.paid_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_accounts FORCE ROW LEVEL SECURITY;

ALTER TABLE public.paid_wallet_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_wallet_ledger FORCE ROW LEVEL SECURITY;

ALTER TABLE public.paid_deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_deposits FORCE ROW LEVEL SECURITY;

ALTER TABLE public.paid_withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_withdrawals FORCE ROW LEVEL SECURITY;

ALTER TABLE public.paid_tournaments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_tournaments FORCE ROW LEVEL SECURITY;

ALTER TABLE public.paid_tournament_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_tournament_entries FORCE ROW LEVEL SECURITY;

ALTER TABLE public.paid_tournament_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_tournament_results FORCE ROW LEVEL SECURITY;

ALTER TABLE public.paid_tournament_payouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_tournament_payouts FORCE ROW LEVEL SECURITY;

ALTER TABLE public.paid_tournament_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_tournament_alerts FORCE ROW LEVEL SECURITY;

ALTER TABLE public.paid_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_items FORCE ROW LEVEL SECURITY;

ALTER TABLE public.paid_market_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_market_listings FORCE ROW LEVEL SECURITY;

ALTER TABLE public.paid_reconciliation_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_reconciliation_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.paid_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paid_audit_logs FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.paid_accounts,
  public.paid_wallet_ledger,
  public.paid_deposits,
  public.paid_withdrawals,
  public.paid_tournaments,
  public.paid_tournament_entries,
  public.paid_tournament_results,
  public.paid_tournament_payouts,
  public.paid_tournament_alerts,
  public.paid_items,
  public.paid_market_listings,
  public.paid_reconciliation_logs,
  public.paid_audit_logs
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
  public.paid_accounts,
  public.paid_wallet_ledger,
  public.paid_deposits,
  public.paid_withdrawals,
  public.paid_tournaments,
  public.paid_tournament_entries,
  public.paid_tournament_results,
  public.paid_tournament_payouts,
  public.paid_items,
  public.paid_market_listings
TO authenticated;

CREATE POLICY paid_accounts_deny_anon ON public.paid_accounts AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY paid_ledger_deny_anon ON public.paid_wallet_ledger AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY paid_deposits_deny_anon ON public.paid_deposits AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY paid_withdrawals_deny_anon ON public.paid_withdrawals AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY paid_tournaments_deny_anon ON public.paid_tournaments AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY paid_entries_deny_anon ON public.paid_tournament_entries AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY paid_results_deny_anon ON public.paid_tournament_results AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY paid_payouts_deny_anon ON public.paid_tournament_payouts AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY paid_alerts_deny_anon ON public.paid_tournament_alerts AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY paid_items_deny_anon ON public.paid_items AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY paid_listings_deny_anon ON public.paid_market_listings AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY paid_recon_deny_anon ON public.paid_reconciliation_logs AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY paid_audit_deny_anon ON public.paid_audit_logs AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);

CREATE POLICY paid_accounts_own_select ON public.paid_accounts
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY paid_ledger_own_select ON public.paid_wallet_ledger
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY paid_deposits_own_select ON public.paid_deposits
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY paid_withdrawals_own_select ON public.paid_withdrawals
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY paid_tournaments_auth_select ON public.paid_tournaments
  FOR SELECT TO authenticated USING (status <> 'needs_review');

CREATE POLICY paid_entries_own_select ON public.paid_tournament_entries
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY paid_results_own_select ON public.paid_tournament_results
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY paid_payouts_own_select ON public.paid_tournament_payouts
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY paid_items_own_select ON public.paid_items
  FOR SELECT TO authenticated USING (auth.uid() = owner_id);

CREATE POLICY paid_listings_auth_select ON public.paid_market_listings
  FOR SELECT TO authenticated USING (status = 'open' OR auth.uid() = seller_id OR auth.uid() = buyer_id);

-- ----------------------------------------------------------------------------
-- 9. Atomic Service-Role-Only Financial, Market & Tournament Functions
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.paid_apply_ledger_entry(
  p_user_id UUID,
  p_entry_type TEXT,
  p_amount_cents BIGINT,
  p_reference_type TEXT,
  p_reference_id TEXT,
  p_idempotency_key TEXT,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS public.paid_wallet_ledger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_existing public.paid_wallet_ledger%ROWTYPE;
  v_acct public.paid_accounts%ROWTYPE;
  v_new_balance BIGINT;
  v_inserted public.paid_wallet_ledger%ROWTYPE;
BEGIN
  IF p_amount_cents = 0 THEN
    RAISE EXCEPTION 'ZERO_AMOUNT_NOT_ALLOWED';
  END IF;

  SELECT * INTO v_existing
  FROM public.paid_wallet_ledger
  WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_acct
  FROM public.paid_accounts
  WHERE user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ACCOUNT_NOT_FOUND';
  END IF;

  IF v_acct.is_frozen AND p_amount_cents < 0 THEN
    RAISE EXCEPTION 'ACCOUNT_FROZEN';
  END IF;

  v_new_balance := v_acct.balance_cents + p_amount_cents;
  IF v_new_balance < 0 THEN
    RAISE EXCEPTION 'INSUFFICIENT_BALANCE';
  END IF;

  UPDATE public.paid_accounts
  SET balance_cents = v_new_balance,
      updated_at = now()
  WHERE user_id = p_user_id;

  INSERT INTO public.paid_wallet_ledger (
    user_id, entry_type, amount_cents, balance_after_cents,
    reference_type, reference_id, idempotency_key, metadata
  )
  VALUES (
    p_user_id, p_entry_type, p_amount_cents, v_new_balance,
    p_reference_type, p_reference_id, p_idempotency_key, COALESCE(p_metadata, '{}'::jsonb)
  )
  RETURNING * INTO v_inserted;

  RETURN v_inserted;
END;
$$;

CREATE OR REPLACE FUNCTION public.paid_credit_verified_deposit(
  p_user_id UUID,
  p_wallet_address TEXT,
  p_chain_id INTEGER,
  p_chain_tx_hash TEXT,
  p_amount_cents BIGINT,
  p_block_number BIGINT,
  p_confirmations INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_wallet TEXT := lower(trim(p_wallet_address));
  v_tx TEXT := lower(trim(p_chain_tx_hash));
  v_dep_id UUID;
  v_ledger public.paid_wallet_ledger%ROWTYPE;
BEGIN
  IF p_amount_cents < 500 THEN
    RAISE EXCEPTION 'MINIMUM_DEPOSIT_IS_5_USD';
  END IF;

  SELECT id INTO v_dep_id FROM public.paid_deposits WHERE chain_tx_hash = v_tx;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'idempotent', true, 'depositId', v_dep_id);
  END IF;

  INSERT INTO public.paid_deposits (
    user_id, wallet_address, chain_id, chain_tx_hash, amount_cents, block_number, confirmations
  )
  VALUES (
    p_user_id, v_wallet, p_chain_id, v_tx, p_amount_cents, p_block_number, p_confirmations
  )
  RETURNING id INTO v_dep_id;

  v_ledger := public.paid_apply_ledger_entry(
    p_user_id,
    'deposit_credit',
    p_amount_cents,
    'polygon_deposit',
    v_dep_id::text,
    'deposit:' || v_tx,
    jsonb_build_object('chainId', p_chain_id, 'txHash', v_tx)
  );

  UPDATE public.paid_accounts
  SET total_deposited_cents = total_deposited_cents + p_amount_cents,
      updated_at = now()
  WHERE user_id = p_user_id;

  RETURN jsonb_build_object('ok', true, 'idempotent', false, 'depositId', v_dep_id, 'balanceCents', v_ledger.balance_after_cents);
END;
$$;

CREATE OR REPLACE FUNCTION public.paid_request_withdrawal(
  p_user_id UUID,
  p_destination_wallet TEXT,
  p_amount_cents BIGINT,
  p_chain_id INTEGER,
  p_idempotency_key TEXT,
  p_review_threshold_cents BIGINT DEFAULT 150000,
  p_review_delay_hours INTEGER DEFAULT 6
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_wallet TEXT := lower(trim(p_destination_wallet));
  v_existing public.paid_withdrawals%ROWTYPE;
  v_acct public.paid_accounts%ROWTYPE;
  v_daily_used BIGINT;
  v_review_required BOOLEAN;
  v_status TEXT;
  v_available_after TIMESTAMPTZ;
  v_wd public.paid_withdrawals%ROWTYPE;
  v_ledger public.paid_wallet_ledger%ROWTYPE;
BEGIN
  IF p_amount_cents < 100 OR p_amount_cents > 200000 THEN
    RAISE EXCEPTION 'INVALID_WITHDRAWAL_AMOUNT';
  END IF;
  IF v_wallet !~ '^0x[a-f0-9]{40}$' THEN
    RAISE EXCEPTION 'INVALID_DESTINATION_WALLET';
  END IF;

  SELECT * INTO v_acct FROM public.paid_accounts WHERE user_id = p_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ACCOUNT_NOT_FOUND';
  END IF;

  SELECT * INTO v_existing
  FROM public.paid_withdrawals
  WHERE user_id = p_user_id AND idempotency_key = p_idempotency_key;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'idempotent', true,
      'withdrawalId', v_existing.id,
      'status', v_existing.status,
      'availableAfter', v_existing.available_after,
      'balanceCents', v_acct.balance_cents
    );
  END IF;

  SELECT COALESCE(SUM(amount_cents), 0) INTO v_daily_used
  FROM public.paid_withdrawals
  WHERE user_id = p_user_id
    AND status NOT IN ('rejected', 'failed')
    AND created_at >= now() - interval '24 hours';

  IF v_daily_used + p_amount_cents > 200000 THEN
    RAISE EXCEPTION 'DAILY_WITHDRAWAL_LIMIT_EXCEEDED';
  END IF;

  v_review_required := (p_amount_cents >= p_review_threshold_cents) OR (v_daily_used + p_amount_cents >= 160000);
  v_status := CASE WHEN v_review_required THEN 'pending_manual_review' ELSE 'queued' END;
  v_available_after := CASE
    WHEN v_review_required THEN now() + make_interval(hours => GREATEST(1, p_review_delay_hours))
    ELSE now()
  END;

  INSERT INTO public.paid_withdrawals (
    user_id, destination_wallet, amount_cents, idempotency_key, chain_id,
    status, review_required, available_after
  )
  VALUES (
    p_user_id, v_wallet, p_amount_cents, p_idempotency_key, p_chain_id,
    v_status, v_review_required, v_available_after
  )
  RETURNING * INTO v_wd;

  v_ledger := public.paid_apply_ledger_entry(
    p_user_id,
    'withdrawal_hold_debit',
    -p_amount_cents,
    'withdrawal',
    v_wd.id::text,
    'withdrawal:' || p_user_id::text || ':' || p_idempotency_key,
    jsonb_build_object('reviewRequired', v_review_required, 'chainId', p_chain_id)
  );

  INSERT INTO public.paid_audit_logs (actor_user_id, event_type, severity, details)
  VALUES (
    p_user_id,
    'withdrawal_requested',
    CASE WHEN v_review_required THEN 'warning' ELSE 'info' END,
    jsonb_build_object('withdrawalId', v_wd.id, 'amountCents', p_amount_cents, 'status', v_status)
  );

  RETURN jsonb_build_object(
    'idempotent', false,
    'withdrawalId', v_wd.id,
    'status', v_wd.status,
    'reviewRequired', v_review_required,
    'availableAfter', v_wd.available_after,
    'balanceCents', v_ledger.balance_after_cents
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.paid_enter_tournament(
  p_tournament_id UUID,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_t public.paid_tournaments%ROWTYPE;
  v_entry_count INTEGER;
  v_existing UUID;
  v_ledger public.paid_wallet_ledger%ROWTYPE;
BEGIN
  SELECT * INTO v_t FROM public.paid_tournaments WHERE id = p_tournament_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TOURNAMENT_NOT_FOUND';
  END IF;

  IF v_t.status <> 'registration_open' OR now() >= v_t.registration_closes_at OR now() >= v_t.starts_at THEN
    RAISE EXCEPTION 'TOURNAMENT_REGISTRATION_CLOSED';
  END IF;

  SELECT id INTO v_existing
  FROM public.paid_tournament_entries
  WHERE tournament_id = p_tournament_id AND user_id = p_user_id;

  IF FOUND THEN
    RETURN jsonb_build_object('ok', true, 'idempotent', true, 'entryId', v_existing);
  END IF;

  SELECT COUNT(*) INTO v_entry_count
  FROM public.paid_tournament_entries
  WHERE tournament_id = p_tournament_id AND status = 'active';

  IF v_entry_count >= v_t.max_participants THEN
    RAISE EXCEPTION 'TOURNAMENT_FULL';
  END IF;

  v_ledger := public.paid_apply_ledger_entry(
    p_user_id,
    'tournament_entry_debit',
    -v_t.entry_fee_cents,
    'tournament_entry',
    p_tournament_id::text,
    'entry:' || p_tournament_id::text || ':' || p_user_id::text,
    jsonb_build_object('tournamentId', p_tournament_id)
  );

  INSERT INTO public.paid_tournament_entries (tournament_id, user_id, fee_paid_cents)
  VALUES (p_tournament_id, p_user_id, v_t.entry_fee_cents)
  RETURNING id INTO v_existing;

  UPDATE public.paid_tournaments
  SET prize_pool_cents = prize_pool_cents + v_t.entry_fee_cents,
      updated_at = now()
  WHERE id = p_tournament_id;

  RETURN jsonb_build_object('ok', true, 'idempotent', false, 'entryId', v_existing, 'balanceCents', v_ledger.balance_after_cents);
END;
$$;

CREATE OR REPLACE FUNCTION public.paid_process_tournament_lifecycle()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_t RECORD;
  v_entry RECORD;
  v_res RECORD;
  v_active_count INTEGER;
  v_winner_cap INTEGER;
  v_rank INTEGER;
  v_payout BIGINT;
  v_distributed BIGINT;
  v_ledger public.paid_wallet_ledger%ROWTYPE;
  v_processed INTEGER := 0;
  v_flagged INTEGER := 0;
BEGIN
  FOR v_t IN
    SELECT *
    FROM public.paid_tournaments
    WHERE status IN ('registration_open', 'registration_closed', 'active')
      AND (
        (status = 'registration_open' AND now() >= registration_closes_at) OR
        (status = 'registration_closed' AND now() >= starts_at) OR
        (status = 'active' AND now() >= ends_at)
      )
    FOR UPDATE SKIP LOCKED
  LOOP
    BEGIN
      IF v_t.status = 'registration_open' AND now() >= v_t.registration_closes_at THEN
        SELECT COUNT(*) INTO v_active_count
        FROM public.paid_tournament_entries
        WHERE tournament_id = v_t.id AND status = 'active';

        IF v_active_count < v_t.min_participants THEN
          UPDATE public.paid_tournaments
          SET status = 'cancelled_refunding', updated_at = now()
          WHERE id = v_t.id;

          FOR v_entry IN
            SELECT * FROM public.paid_tournament_entries
            WHERE tournament_id = v_t.id AND status = 'active'
            FOR UPDATE
          LOOP
            PERFORM public.paid_apply_ledger_entry(
              v_entry.user_id,
              'tournament_refund_credit',
              v_entry.fee_paid_cents,
              'tournament_refund',
              v_t.id::text,
              'refund:' || v_t.id::text || ':' || v_entry.user_id::text,
              jsonb_build_object('reason', 'min_participants_not_met')
            );
            UPDATE public.paid_tournament_entries
            SET status = 'refunded'
            WHERE id = v_entry.id;
          END LOOP;

          UPDATE public.paid_tournaments
          SET status = 'cancelled_refunded', prize_pool_cents = 0, settled_at = now(), updated_at = now()
          WHERE id = v_t.id;
        ELSIF now() >= v_t.starts_at THEN
          UPDATE public.paid_tournaments SET status = 'active', updated_at = now() WHERE id = v_t.id;
        ELSE
          UPDATE public.paid_tournaments SET status = 'registration_closed', updated_at = now() WHERE id = v_t.id;
        END IF;
        v_processed := v_processed + 1;

      ELSIF v_t.status = 'registration_closed' AND now() >= v_t.starts_at THEN
        UPDATE public.paid_tournaments SET status = 'active', updated_at = now() WHERE id = v_t.id;
        v_processed := v_processed + 1;

      ELSIF v_t.status = 'active' AND now() >= v_t.ends_at THEN
        UPDATE public.paid_tournaments SET status = 'settling', updated_at = now() WHERE id = v_t.id;

        v_winner_cap := LEAST(v_t.max_winners, array_length(v_t.prize_split_bps, 1));
        v_rank := 0;
        v_distributed := 0;

        FOR v_res IN
          SELECT r.user_id, r.score, r.verified_at
          FROM public.paid_tournament_results r
          JOIN public.paid_tournament_entries e
            ON e.tournament_id = r.tournament_id AND e.user_id = r.user_id AND e.status = 'active'
          WHERE r.tournament_id = v_t.id
          ORDER BY r.score DESC, r.verified_at ASC, r.user_id ASC
          LIMIT v_winner_cap
        LOOP
          v_rank := v_rank + 1;
          v_payout := floor((v_t.prize_pool_cents * v_t.prize_split_bps[v_rank])::numeric / 10000)::bigint;
          IF v_payout > 0 THEN
            v_ledger := public.paid_apply_ledger_entry(
              v_res.user_id,
              'tournament_prize_credit',
              v_payout,
              'tournament_payout',
              v_t.id::text,
              'payout:' || v_t.id::text || ':' || v_rank::text || ':' || v_res.user_id::text,
              jsonb_build_object('rank', v_rank, 'score', v_res.score)
            );
            INSERT INTO public.paid_tournament_payouts (tournament_id, user_id, rank, amount_cents, ledger_id)
            VALUES (v_t.id, v_res.user_id, v_rank, v_payout, v_ledger.id)
            ON CONFLICT (tournament_id, user_id) DO NOTHING;
            v_distributed := v_distributed + v_payout;
          END IF;
        END LOOP;

        IF v_rank = 0 THEN
          RAISE EXCEPTION 'NO_VERIFIED_RESULTS_AT_SETTLEMENT';
        END IF;

        UPDATE public.paid_tournaments
        SET status = 'completed', settled_at = now(), updated_at = now()
        WHERE id = v_t.id;
        v_processed := v_processed + 1;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      -- Subtransaction rolls back any partial ledger/payout mutations for v_t.id automatically
      UPDATE public.paid_tournaments
      SET status = 'needs_review', last_error = SQLERRM, updated_at = now()
      WHERE id = v_t.id;

      INSERT INTO public.paid_tournament_alerts (tournament_id, severity, message)
      VALUES (v_t.id, 'critical', SQLERRM);
      v_flagged := v_flagged + 1;
    END;
  END LOOP;

  RETURN jsonb_build_object('processed', v_processed, 'flaggedForReview', v_flagged, 'serverTime', now());
END;
$$;

CREATE OR REPLACE FUNCTION public.paid_create_market_listing(
  p_item_id UUID,
  p_seller_id UUID,
  p_price_cents BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_seller public.paid_accounts%ROWTYPE;
  v_item public.paid_items%ROWTYPE;
  v_listing public.paid_market_listings%ROWTYPE;
BEGIN
  IF p_price_cents < 100 OR p_price_cents > 10000000 THEN
    RAISE EXCEPTION 'INVALID_LISTING_PRICE';
  END IF;

  SELECT * INTO v_seller FROM public.paid_accounts WHERE user_id = p_seller_id;
  IF NOT FOUND OR v_seller.role <> 'player' OR v_seller.is_frozen THEN
    RAISE EXCEPTION 'P2P_PLAYERS_ONLY';
  END IF;

  SELECT * INTO v_item
  FROM public.paid_items
  WHERE id = p_item_id
  FOR UPDATE;

  IF NOT FOUND OR v_item.owner_id <> p_seller_id THEN
    RAISE EXCEPTION 'ITEM_OWNERSHIP_INVALID';
  END IF;

  IF v_item.status <> 'inventory' THEN
    RAISE EXCEPTION 'ITEM_NOT_LISTABLE';
  END IF;

  UPDATE public.paid_items
  SET status = 'listed', updated_at = now()
  WHERE id = v_item.id;

  INSERT INTO public.paid_market_listings (item_id, seller_id, price_cents, status)
  VALUES (v_item.id, p_seller_id, p_price_cents, 'open')
  RETURNING * INTO v_listing;

  RETURN jsonb_build_object(
    'ok', true,
    'listingId', v_listing.id,
    'itemId', v_item.id,
    'priceCents', v_listing.price_cents
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.paid_cancel_market_listing(
  p_listing_id UUID,
  p_seller_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_listing public.paid_market_listings%ROWTYPE;
BEGIN
  SELECT * INTO v_listing
  FROM public.paid_market_listings
  WHERE id = p_listing_id
  FOR UPDATE;

  IF NOT FOUND OR v_listing.status <> 'open' THEN
    RAISE EXCEPTION 'LISTING_NOT_OPEN';
  END IF;

  IF v_listing.seller_id <> p_seller_id THEN
    RAISE EXCEPTION 'ITEM_OWNERSHIP_INVALID';
  END IF;

  UPDATE public.paid_market_listings
  SET status = 'cancelled', updated_at = now()
  WHERE id = v_listing.id;

  UPDATE public.paid_items
  SET status = 'inventory', updated_at = now()
  WHERE id = v_listing.item_id AND owner_id = p_seller_id;

  RETURN jsonb_build_object('ok', true, 'listingId', v_listing.id, 'itemId', v_listing.item_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.paid_buy_market_listing(
  p_listing_id UUID,
  p_buyer_id UUID,
  p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_listing public.paid_market_listings%ROWTYPE;
  v_item public.paid_items%ROWTYPE;
  v_seller public.paid_accounts%ROWTYPE;
  v_buyer public.paid_accounts%ROWTYPE;
  v_buyer_ledger public.paid_wallet_ledger%ROWTYPE;
  v_seller_ledger public.paid_wallet_ledger%ROWTYPE;
BEGIN
  SELECT * INTO v_listing
  FROM public.paid_market_listings
  WHERE id = p_listing_id
  FOR UPDATE;

  IF NOT FOUND OR v_listing.status <> 'open' THEN
    RAISE EXCEPTION 'LISTING_NOT_OPEN';
  END IF;

  IF v_listing.seller_id = p_buyer_id THEN
    RAISE EXCEPTION 'CANNOT_BUY_OWN_LISTING';
  END IF;

  SELECT * INTO v_seller FROM public.paid_accounts WHERE user_id = v_listing.seller_id;
  SELECT * INTO v_buyer FROM public.paid_accounts WHERE user_id = p_buyer_id;
  IF NOT FOUND OR v_seller.role <> 'player' OR v_buyer.role <> 'player' THEN
    RAISE EXCEPTION 'P2P_PLAYERS_ONLY';
  END IF;

  SELECT * INTO v_item
  FROM public.paid_items
  WHERE id = v_listing.item_id
  FOR UPDATE;

  IF NOT FOUND OR v_item.owner_id <> v_listing.seller_id OR v_item.status <> 'listed' THEN
    RAISE EXCEPTION 'ITEM_OWNERSHIP_INVALID';
  END IF;

  v_buyer_ledger := public.paid_apply_ledger_entry(
    p_buyer_id,
    'market_buy_debit',
    -v_listing.price_cents,
    'market_listing',
    p_listing_id::text,
    'mkt_buy:' || p_listing_id::text || ':' || p_idempotency_key,
    jsonb_build_object('itemId', v_item.id)
  );

  v_seller_ledger := public.paid_apply_ledger_entry(
    v_listing.seller_id,
    'market_sell_credit',
    v_listing.price_cents,
    'market_listing',
    p_listing_id::text,
    'mkt_sell:' || p_listing_id::text || ':' || p_idempotency_key,
    jsonb_build_object('itemId', v_item.id, 'buyerId', p_buyer_id)
  );

  UPDATE public.paid_items
  SET owner_id = p_buyer_id, status = 'inventory', updated_at = now()
  WHERE id = v_item.id;

  UPDATE public.paid_market_listings
  SET status = 'sold', buyer_id = p_buyer_id, updated_at = now()
  WHERE id = v_listing.id;

  RETURN jsonb_build_object(
    'ok', true,
    'listingId', v_listing.id,
    'itemId', v_item.id,
    'buyerBalanceCents', v_buyer_ledger.balance_after_cents
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.paid_reconcile_treasury(
  p_actual_treasury_cents BIGINT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_user_sum BIGINT;
  v_pools_sum BIGINT;
  v_liabilities BIGINT;
  v_delta BIGINT;
  v_alert BOOLEAN;
BEGIN
  SELECT COALESCE(SUM(balance_cents), 0) INTO v_user_sum FROM public.paid_accounts;
  SELECT COALESCE(SUM(prize_pool_cents), 0) INTO v_pools_sum
  FROM public.paid_tournaments
  WHERE status IN ('registration_open', 'registration_closed', 'active', 'settling', 'cancelled_refunding', 'needs_review');

  v_liabilities := v_user_sum + v_pools_sum;
  v_delta := p_actual_treasury_cents - v_liabilities;
  v_alert := (v_liabilities > p_actual_treasury_cents);

  INSERT INTO public.paid_reconciliation_logs (
    total_user_balances_cents,
    reserved_tournament_pools_cents,
    total_liabilities_cents,
    actual_treasury_cents,
    delta_cents,
    alert_triggered
  )
  VALUES (
    v_user_sum, v_pools_sum, v_liabilities, p_actual_treasury_cents, v_delta, v_alert
  );

  IF v_alert THEN
    INSERT INTO public.paid_audit_logs (actor_user_id, event_type, severity, details)
    VALUES (
      NULL,
      'TREASURY_RECONCILIATION_DEFICIT',
      'critical',
      jsonb_build_object(
        'userBalancesCents', v_user_sum,
        'reservedPoolsCents', v_pools_sum,
        'liabilitiesCents', v_liabilities,
        'actualTreasuryCents', p_actual_treasury_cents,
        'deficitCents', v_liabilities - p_actual_treasury_cents
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'userBalancesCents', v_user_sum,
    'reservedPoolsCents', v_pools_sum,
    'totalLiabilitiesCents', v_liabilities,
    'actualTreasuryCents', p_actual_treasury_cents,
    'deltaCents', v_delta,
    'alertTriggered', v_alert
  );
END;
$$;

-- Restrict ALL RPC execution exclusively to service_role (zero client access)
REVOKE ALL ON FUNCTION
  public._paid_block_ledger_mutation(),
  public._paid_validate_tournament(),
  public.paid_apply_ledger_entry(UUID, TEXT, BIGINT, TEXT, TEXT, TEXT, JSONB),
  public.paid_credit_verified_deposit(UUID, TEXT, INTEGER, TEXT, BIGINT, BIGINT, INTEGER),
  public.paid_request_withdrawal(UUID, TEXT, BIGINT, INTEGER, TEXT, BIGINT, INTEGER),
  public.paid_enter_tournament(UUID, UUID),
  public.paid_process_tournament_lifecycle(),
  public.paid_create_market_listing(UUID, UUID, BIGINT),
  public.paid_cancel_market_listing(UUID, UUID),
  public.paid_buy_market_listing(UUID, UUID, TEXT),
  public.paid_reconcile_treasury(BIGINT)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.paid_apply_ledger_entry(UUID, TEXT, BIGINT, TEXT, TEXT, TEXT, JSONB),
  public.paid_credit_verified_deposit(UUID, TEXT, INTEGER, TEXT, BIGINT, BIGINT, INTEGER),
  public.paid_request_withdrawal(UUID, TEXT, BIGINT, INTEGER, TEXT, BIGINT, INTEGER),
  public.paid_enter_tournament(UUID, UUID),
  public.paid_process_tournament_lifecycle(),
  public.paid_create_market_listing(UUID, UUID, BIGINT),
  public.paid_cancel_market_listing(UUID, UUID),
  public.paid_buy_market_listing(UUID, UUID, TEXT),
  public.paid_reconcile_treasury(BIGINT)
TO service_role;

-- Optional pg_cron schedule (uncomment if pg_cron extension is enabled in Supabase):
-- SELECT cron.schedule(
--   'randor-paid-tournament-tick',
--   '* * * * *',
--   $$SELECT public.paid_process_tournament_lifecycle();$$
-- );

NOTIFY pgrst, 'reload schema';

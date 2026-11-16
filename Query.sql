-- ============================================================================
-- Randor 2D RTS — Hardened Supabase PostgreSQL Schema, RLS & RPCs
-- Security Features:
--   1. Row Level Security (ENABLE + FORCE RLS) on every table
--   2. Direct anon table access completely denied (USING (false))
--   3. Per-user strict isolation via SHA-256 session secret verification
--   4. Anti-SQL-Injection: 100% typed PL/pgSQL + regex domain checks
--   5. Anti-XSS: strict character whitelist on usernames, crests & room codes
--   6. Support for $1-$1000 Live Polygon deposits (4x Game $), 7 languages,
--      P2P Resource Market listings, and Multiplayer Room persistence
--   7. Explicit DROP FUNCTION IF EXISTS before recreating upgraded RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Tables & Idempotent Upgrades
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.players (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID NULL,
  wallet_address TEXT NOT NULL UNIQUE
    CONSTRAINT chk_wallet_hex CHECK (wallet_address ~ '^0x[a-f0-9]{40}$'),
  username TEXT NOT NULL
    CONSTRAINT chk_username_len CHECK (char_length(username) BETWEEN 2 AND 24)
    CONSTRAINT chk_username_no_xss CHECK (username !~ '[<>"''`&/\\;]'),
  provider_type TEXT NOT NULL DEFAULT 'local-web3'
    CONSTRAINT chk_provider_type CHECK (provider_type IN ('metamask', 'trustwallet', 'local-web3')),
  selected_crest TEXT NOT NULL DEFAULT 'crest5'
    CONSTRAINT chk_selected_crest CHECK (selected_crest ~ '^[a-z0-9_]{2,32}$'),
  preferred_language TEXT NOT NULL DEFAULT 'fa'
    CONSTRAINT chk_preferred_language CHECK (preferred_language IN ('fa', 'en', 'ru', 'uk', 'zh', 'ja', 'de')),
  coin_balance INTEGER NOT NULL DEFAULT 6
    CONSTRAINT chk_coin_balance_nonneg CHECK (coin_balance >= 0),
  game_dollars NUMERIC(12, 2) NOT NULL DEFAULT 0.00
    CONSTRAINT chk_game_dollars_nonneg CHECK (game_dollars >= 0),
  earned_coins INTEGER NOT NULL DEFAULT 0
    CONSTRAINT chk_earned_coins_nonneg CHECK (earned_coins >= 0),
  earned_usd NUMERIC(12, 2) NOT NULL DEFAULT 0.00
    CONSTRAINT chk_earned_usd_nonneg CHECK (earned_usd >= 0),
  total_deposited_usd NUMERIC(12, 2) NOT NULL DEFAULT 0.00
    CONSTRAINT chk_total_deposited_nonneg CHECK (total_deposited_usd >= 0),
  total_usd_spent NUMERIC(12, 2) NOT NULL DEFAULT 0.00
    CONSTRAINT chk_total_usd_nonneg CHECK (total_usd_spent >= 0),
  live_entry_paid BOOLEAN NOT NULL DEFAULT false,
  polygon_entry_tx_hash TEXT NULL UNIQUE
    CONSTRAINT chk_polygon_tx_hash CHECK (polygon_entry_tx_hash IS NULL OR polygon_entry_tx_hash ~ '^0x[a-f0-9]{64}$'),
  live_entry_paid_at TIMESTAMPTZ NULL,
  session_secret_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.players ADD COLUMN IF NOT EXISTS selected_crest TEXT NOT NULL DEFAULT 'crest5';
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS preferred_language TEXT NOT NULL DEFAULT 'fa';
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS game_dollars NUMERIC(12, 2) NOT NULL DEFAULT 0.00;
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS earned_coins INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS earned_usd NUMERIC(12, 2) NOT NULL DEFAULT 0.00;
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS total_deposited_usd NUMERIC(12, 2) NOT NULL DEFAULT 0.00;
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS live_entry_paid BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS polygon_entry_tx_hash TEXT NULL;
ALTER TABLE public.players ADD COLUMN IF NOT EXISTS live_entry_paid_at TIMESTAMPTZ NULL;

ALTER TABLE public.players DROP CONSTRAINT IF EXISTS chk_provider_type;
ALTER TABLE public.players ADD CONSTRAINT chk_provider_type
  CHECK (provider_type IN ('metamask', 'trustwallet', 'local-web3'));

ALTER TABLE public.players DROP CONSTRAINT IF EXISTS chk_selected_crest;
ALTER TABLE public.players ADD CONSTRAINT chk_selected_crest
  CHECK (selected_crest ~ '^[a-z0-9_]{2,32}$');

ALTER TABLE public.players DROP CONSTRAINT IF EXISTS chk_preferred_language;
ALTER TABLE public.players ADD CONSTRAINT chk_preferred_language
  CHECK (preferred_language IN ('fa', 'en', 'ru', 'uk', 'zh', 'ja', 'de'));

ALTER TABLE public.players DROP CONSTRAINT IF EXISTS chk_polygon_tx_hash;
ALTER TABLE public.players ADD CONSTRAINT chk_polygon_tx_hash
  CHECK (polygon_entry_tx_hash IS NULL OR polygon_entry_tx_hash ~ '^0x[a-f0-9]{64}$');

CREATE UNIQUE INDEX IF NOT EXISTS idx_players_polygon_tx_unique
  ON public.players(polygon_entry_tx_hash) WHERE polygon_entry_tx_hash IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.player_resources (
  player_id UUID PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  water INTEGER NOT NULL DEFAULT 280 CONSTRAINT chk_water_nonneg CHECK (water >= 0),
  wheat INTEGER NOT NULL DEFAULT 280 CONSTRAINT chk_wheat_nonneg CHECK (wheat >= 0),
  wood INTEGER NOT NULL DEFAULT 340 CONSTRAINT chk_wood_nonneg CHECK (wood >= 0),
  stone INTEGER NOT NULL DEFAULT 280 CONSTRAINT chk_stone_nonneg CHECK (stone >= 0),
  pop_cap INTEGER NOT NULL DEFAULT 20 CONSTRAINT chk_pop_cap_pos CHECK (pop_cap >= 8),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.coin_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  tx_type TEXT NOT NULL DEFAULT 'purchase'
    CONSTRAINT chk_tx_type CHECK (tx_type IN ('purchase', 'earned_reward', 'live_entry', 'live_deposit')),
  coins_bought INTEGER NOT NULL CONSTRAINT chk_coins_pos CHECK (coins_bought >= 0 AND coins_bought <= 100000),
  price_per_coin_usd NUMERIC(6, 2) NOT NULL CONSTRAINT chk_price_bounds CHECK (price_per_coin_usd >= 0.00 AND price_per_coin_usd <= 10.00),
  total_usd NUMERIC(12, 2) NOT NULL CONSTRAINT chk_tx_usd_nonneg CHECK (total_usd >= 0),
  chain_tx_hash TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.coin_transactions DROP CONSTRAINT IF EXISTS chk_tx_type;
ALTER TABLE public.coin_transactions ADD CONSTRAINT chk_tx_type
  CHECK (tx_type IN ('purchase', 'earned_reward', 'live_entry', 'live_deposit'));

ALTER TABLE public.coin_transactions DROP CONSTRAINT IF EXISTS chk_price_bounds;
ALTER TABLE public.coin_transactions ADD CONSTRAINT chk_price_bounds
  CHECK (price_per_coin_usd >= 0.00 AND price_per_coin_usd <= 10.00);

CREATE TABLE IF NOT EXISTS public.match_saves (
  player_id UUID PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  elapsed_seconds INTEGER NOT NULL DEFAULT 0 CONSTRAINT chk_elapsed_nonneg CHECK (elapsed_seconds >= 0),
  units_trained INTEGER NOT NULL DEFAULT 0 CONSTRAINT chk_trained_nonneg CHECK (units_trained >= 0),
  enemy_units_defeated INTEGER NOT NULL DEFAULT 0 CONSTRAINT chk_defeated_nonneg CHECK (enemy_units_defeated >= 0),
  buildings_constructed INTEGER NOT NULL DEFAULT 0 CONSTRAINT chk_buildings_nonneg CHECK (buildings_constructed >= 0),
  outcome TEXT NOT NULL DEFAULT 'none' CONSTRAINT chk_outcome_valid CHECK (outcome IN ('none', 'victory', 'defeat')),
  last_map_seed BIGINT NOT NULL DEFAULT 0 CONSTRAINT chk_map_seed_nonneg CHECK (last_map_seed >= 0),
  last_difficulty TEXT NOT NULL DEFAULT 'hard' CONSTRAINT chk_difficulty_valid CHECK (last_difficulty IN ('normal', 'hard', 'brutal')),
  last_enemy_count INTEGER NOT NULL DEFAULT 3 CONSTRAINT chk_enemy_count_valid CHECK (last_enemy_count BETWEEN 1 AND 12),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.p2p_market_listings (
  id TEXT PRIMARY KEY,
  seller_name TEXT NOT NULL
    CONSTRAINT chk_seller_name_len CHECK (char_length(seller_name) BETWEEN 2 AND 24)
    CONSTRAINT chk_seller_name_safe CHECK (seller_name !~ '[<>"''`&/\\;]'),
  seller_wallet TEXT NOT NULL,
  room_code TEXT NULL,
  resource_kind TEXT NOT NULL
    CONSTRAINT chk_resource_kind CHECK (resource_kind IN ('water', 'wheat', 'wood', 'stone')),
  quantity INTEGER NOT NULL CONSTRAINT chk_listing_qty CHECK (quantity BETWEEN 1 AND 10000),
  price_dollars NUMERIC(12, 2) NOT NULL CONSTRAINT chk_listing_price CHECK (price_dollars > 0 AND price_dollars <= 10000000),
  game_mode TEXT NOT NULL DEFAULT 'demo' CONSTRAINT chk_listing_mode CHECK (game_mode IN ('demo', 'live')),
  status TEXT NOT NULL DEFAULT 'open' CONSTRAINT chk_listing_status CHECK (status IN ('open', 'filled', 'cancelled')),
  buyer_wallet TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.multiplayer_rooms (
  room_code TEXT PRIMARY KEY CONSTRAINT chk_room_code CHECK (room_code ~ '^[A-Z0-9]{4,12}$'),
  host_name TEXT NOT NULL,
  game_mode TEXT NOT NULL DEFAULT 'demo' CONSTRAINT chk_room_mode CHECK (game_mode IN ('demo', 'live')),
  difficulty TEXT NOT NULL DEFAULT 'hard' CONSTRAINT chk_room_diff CHECK (difficulty IN ('normal', 'hard', 'brutal')),
  enemy_count INTEGER NOT NULL DEFAULT 3 CONSTRAINT chk_room_enemies CHECK (enemy_count BETWEEN 1 AND 12),
  status TEXT NOT NULL DEFAULT 'lobby' CONSTRAINT chk_room_status CHECK (status IN ('lobby', 'playing', 'gameover')),
  player_count INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_coin_tx_player_created
  ON public.coin_transactions(player_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_p2p_listings_open
  ON public.p2p_market_listings(status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 2. Strict Row Level Security (RLS) & Privilege Revocation
-- ----------------------------------------------------------------------------

ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.players FORCE ROW LEVEL SECURITY;

ALTER TABLE public.player_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_resources FORCE ROW LEVEL SECURITY;

ALTER TABLE public.coin_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.coin_transactions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.match_saves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_saves FORCE ROW LEVEL SECURITY;

ALTER TABLE public.p2p_market_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.p2p_market_listings FORCE ROW LEVEL SECURITY;

ALTER TABLE public.multiplayer_rooms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.multiplayer_rooms FORCE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.players,
  public.player_resources,
  public.coin_transactions,
  public.match_saves,
  public.p2p_market_listings,
  public.multiplayer_rooms
FROM anon, public;

DROP POLICY IF EXISTS players_deny_anon ON public.players;
DROP POLICY IF EXISTS players_own_select ON public.players;
DROP POLICY IF EXISTS players_own_update ON public.players;
DROP POLICY IF EXISTS resources_deny_anon ON public.player_resources;
DROP POLICY IF EXISTS resources_own_all ON public.player_resources;
DROP POLICY IF EXISTS tx_deny_anon ON public.coin_transactions;
DROP POLICY IF EXISTS tx_own_select ON public.coin_transactions;
DROP POLICY IF EXISTS saves_deny_anon ON public.match_saves;
DROP POLICY IF EXISTS saves_own_all ON public.match_saves;
DROP POLICY IF EXISTS market_deny_anon ON public.p2p_market_listings;
DROP POLICY IF EXISTS rooms_deny_anon ON public.multiplayer_rooms;

CREATE POLICY players_deny_anon ON public.players AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY resources_deny_anon ON public.player_resources AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY tx_deny_anon ON public.coin_transactions AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY saves_deny_anon ON public.match_saves AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY market_deny_anon ON public.p2p_market_listings AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);
CREATE POLICY rooms_deny_anon ON public.multiplayer_rooms AS RESTRICTIVE FOR ALL TO anon USING (false) WITH CHECK (false);

CREATE POLICY players_own_select ON public.players FOR SELECT TO authenticated USING (auth.uid() = auth_user_id);
CREATE POLICY players_own_update ON public.players FOR UPDATE TO authenticated USING (auth.uid() = auth_user_id) WITH CHECK (auth.uid() = auth_user_id);

CREATE POLICY resources_own_all ON public.player_resources FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.players p WHERE p.id = player_resources.player_id AND p.auth_user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.players p WHERE p.id = player_resources.player_id AND p.auth_user_id = auth.uid()));

CREATE POLICY tx_own_select ON public.coin_transactions FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.players p WHERE p.id = coin_transactions.player_id AND p.auth_user_id = auth.uid()));

CREATE POLICY saves_own_all ON public.match_saves FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.players p WHERE p.id = match_saves.player_id AND p.auth_user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.players p WHERE p.id = match_saves.player_id AND p.auth_user_id = auth.uid()));

-- ----------------------------------------------------------------------------
-- 3. Internal Helper: Native PostgreSQL SHA-256 Session Secret Hashing
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public._rts_hash_secret(p_secret TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = public, pg_catalog, pg_temp
AS $$
  SELECT encode(pg_catalog.sha256(pg_catalog.convert_to(p_secret, 'UTF8')), 'hex');
$$;

REVOKE ALL ON FUNCTION public._rts_hash_secret(TEXT) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Drop Previous Signatures (Avoid PostgREST PGRST203 Overload Ambiguity)
-- ----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.rts_register_wallet(TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.rts_register_wallet(TEXT, TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.rts_register_wallet(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.rts_update_crest(TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.rts_update_language(TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.rts_deposit_live_usd(TEXT, TEXT, NUMERIC, TEXT);
DROP FUNCTION IF EXISTS public.rts_sync_resources(TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, TEXT);
DROP FUNCTION IF EXISTS public.rts_sync_resources(TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, TEXT, BIGINT, TEXT, INTEGER);

-- ----------------------------------------------------------------------------
-- 5. Hardened SECURITY DEFINER RPCs
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.rts_get_my_state(
  p_wallet_address TEXT,
  p_session_secret TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_wallet TEXT;
  v_secret_hash TEXT;
  v_player public.players%ROWTYPE;
  v_res public.player_resources%ROWTYPE;
  v_tx JSONB;
BEGIN
  v_wallet := lower(trim(p_wallet_address));
  v_secret_hash := public._rts_hash_secret(p_session_secret);

  SELECT * INTO v_player
  FROM public.players
  WHERE wallet_address = v_wallet AND session_secret_hash = v_secret_hash;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'UNAUTHORIZED_OR_NOT_FOUND';
  END IF;

  SELECT * INTO v_res FROM public.player_resources WHERE player_id = v_player.id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id::text,
        'txType', t.tx_type,
        'coinsBought', t.coins_bought,
        'pricePerCoinUsd', t.price_per_coin_usd::float8,
        'totalUsd', t.total_usd::float8,
        'chainTxHash', t.chain_tx_hash,
        'timestamp', t.created_at
      )
      ORDER BY t.created_at DESC
    ),
    '[]'::jsonb
  ) INTO v_tx
  FROM (
    SELECT id, tx_type, coins_bought, price_per_coin_usd, total_usd, chain_tx_hash, created_at
    FROM public.coin_transactions
    WHERE player_id = v_player.id
    ORDER BY created_at DESC
    LIMIT 25
  ) t;

  RETURN jsonb_build_object(
    'username', v_player.username,
    'walletAddress', v_player.wallet_address,
    'providerType', v_player.provider_type,
    'selectedCrest', COALESCE(v_player.selected_crest, 'crest5'),
    'preferredLanguage', COALESCE(v_player.preferred_language, 'fa'),
    'coinBalance', v_player.coin_balance,
    'gameDollars', COALESCE(v_player.game_dollars, 0)::float8,
    'earnedCoins', v_player.earned_coins,
    'earnedUsd', v_player.earned_usd::float8,
    'totalDepositedUsd', COALESCE(v_player.total_deposited_usd, 0)::float8,
    'totalUsdSpent', v_player.total_usd_spent::float8,
    'liveEntryPaid', v_player.live_entry_paid,
    'liveEntryTxHash', v_player.polygon_entry_tx_hash,
    'createdAt', v_player.created_at,
    'purchases', v_tx,
    'resources', jsonb_build_object(
      'water', COALESCE(v_res.water, 280),
      'wheat', COALESCE(v_res.wheat, 280),
      'wood', COALESCE(v_res.wood, 340),
      'stone', COALESCE(v_res.stone, 280)
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.rts_register_wallet(
  p_username TEXT,
  p_wallet_address TEXT,
  p_provider_type TEXT,
  p_session_secret TEXT,
  p_selected_crest TEXT DEFAULT 'crest5',
  p_preferred_language TEXT DEFAULT 'fa'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_wallet TEXT;
  v_username TEXT;
  v_provider TEXT;
  v_crest TEXT;
  v_lang TEXT;
  v_secret_hash TEXT;
  v_player public.players%ROWTYPE;
BEGIN
  v_wallet := lower(trim(p_wallet_address));
  IF v_wallet !~ '^0x[a-f0-9]{40}$' THEN
    RAISE EXCEPTION 'INVALID_WALLET_ADDRESS';
  END IF;

  v_username := regexp_replace(trim(p_username), '[<>"''`&/\\;]', '', 'g');
  IF char_length(v_username) < 2 OR char_length(v_username) > 24 THEN
    RAISE EXCEPTION 'INVALID_USERNAME';
  END IF;

  v_provider := CASE
    WHEN p_provider_type IN ('metamask', 'trustwallet') THEN p_provider_type
    ELSE 'local-web3'
  END;

  v_crest := CASE
    WHEN p_selected_crest IS NOT NULL AND p_selected_crest ~ '^[a-z0-9_]{2,32}$' THEN p_selected_crest
    ELSE 'crest5'
  END;

  v_lang := CASE
    WHEN p_preferred_language IN ('fa', 'en', 'ru', 'uk', 'zh', 'ja', 'de') THEN p_preferred_language
    ELSE 'fa'
  END;

  IF p_session_secret IS NULL OR char_length(p_session_secret) < 32 THEN
    RAISE EXCEPTION 'INVALID_SESSION_SECRET';
  END IF;
  v_secret_hash := public._rts_hash_secret(p_session_secret);

  SELECT * INTO v_player FROM public.players WHERE wallet_address = v_wallet FOR UPDATE;

  IF FOUND THEN
    IF v_player.session_secret_hash <> v_secret_hash THEN
      RAISE EXCEPTION 'UNAUTHORIZED_SESSION';
    END IF;
    UPDATE public.players
    SET username = v_username,
        provider_type = v_provider,
        selected_crest = v_crest,
        preferred_language = v_lang,
        updated_at = now()
    WHERE id = v_player.id;
  ELSE
    INSERT INTO public.players (
      wallet_address, username, provider_type, selected_crest, preferred_language,
      coin_balance, game_dollars, earned_coins, earned_usd, total_deposited_usd, total_usd_spent, session_secret_hash
    )
    VALUES (
      v_wallet, v_username, v_provider, v_crest, v_lang,
      6, 0.00, 0, 0.00, 0.00, 0.00, v_secret_hash
    )
    RETURNING * INTO v_player;

    INSERT INTO public.player_resources (player_id, water, wheat, wood, stone, pop_cap)
    VALUES (v_player.id, 280, 280, 340, 280, 20)
    ON CONFLICT (player_id) DO NOTHING;

    INSERT INTO public.match_saves (player_id)
    VALUES (v_player.id)
    ON CONFLICT (player_id) DO NOTHING;
  END IF;

  RETURN public.rts_get_my_state(v_wallet, p_session_secret);
END;
$$;

CREATE OR REPLACE FUNCTION public.rts_update_crest(
  p_wallet_address TEXT,
  p_session_secret TEXT,
  p_selected_crest TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_wallet TEXT;
  v_secret_hash TEXT;
  v_player public.players%ROWTYPE;
BEGIN
  v_wallet := lower(trim(p_wallet_address));
  v_secret_hash := public._rts_hash_secret(p_session_secret);

  IF p_selected_crest IS NULL OR p_selected_crest !~ '^[a-z0-9_]{2,32}$' THEN
    RAISE EXCEPTION 'INVALID_CREST_ID';
  END IF;

  SELECT * INTO v_player
  FROM public.players
  WHERE wallet_address = v_wallet AND session_secret_hash = v_secret_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'UNAUTHORIZED_OR_NOT_FOUND';
  END IF;

  UPDATE public.players
  SET selected_crest = p_selected_crest,
      updated_at = now()
  WHERE id = v_player.id;

  RETURN public.rts_get_my_state(v_wallet, p_session_secret);
END;
$$;

CREATE OR REPLACE FUNCTION public.rts_update_language(
  p_wallet_address TEXT,
  p_session_secret TEXT,
  p_language TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_wallet TEXT;
  v_secret_hash TEXT;
  v_player public.players%ROWTYPE;
BEGIN
  v_wallet := lower(trim(p_wallet_address));
  v_secret_hash := public._rts_hash_secret(p_session_secret);

  IF p_language NOT IN ('fa', 'en', 'ru', 'uk', 'zh', 'ja', 'de') THEN
    RAISE EXCEPTION 'INVALID_LANGUAGE';
  END IF;

  SELECT * INTO v_player
  FROM public.players
  WHERE wallet_address = v_wallet AND session_secret_hash = v_secret_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'UNAUTHORIZED_OR_NOT_FOUND';
  END IF;

  UPDATE public.players
  SET preferred_language = p_language,
      updated_at = now()
  WHERE id = v_player.id;

  RETURN public.rts_get_my_state(v_wallet, p_session_secret);
END;
$$;

CREATE OR REPLACE FUNCTION public.rts_deposit_live_usd(
  p_wallet_address TEXT,
  p_session_secret TEXT,
  p_deposit_usd NUMERIC,
  p_tx_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_wallet TEXT;
  v_secret_hash TEXT;
  v_tx_hash TEXT;
  v_player public.players%ROWTYPE;
  v_game_dollars NUMERIC(12, 2);
  v_coins INTEGER;
BEGIN
  v_wallet := lower(trim(p_wallet_address));
  v_secret_hash := public._rts_hash_secret(p_session_secret);
  v_tx_hash := lower(trim(p_tx_hash));

  IF p_deposit_usd IS NULL OR p_deposit_usd < 1 OR p_deposit_usd > 1000 THEN
    RAISE EXCEPTION 'INVALID_DEPOSIT_RANGE';
  END IF;
  IF v_tx_hash !~ '^0x[a-f0-9]{64}$' THEN
    RAISE EXCEPTION 'INVALID_POLYGON_TX_HASH';
  END IF;

  SELECT * INTO v_player
  FROM public.players
  WHERE wallet_address = v_wallet AND session_secret_hash = v_secret_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'UNAUTHORIZED_OR_NOT_FOUND';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.coin_transactions WHERE chain_tx_hash = v_tx_hash
  ) OR EXISTS (
    SELECT 1 FROM public.players WHERE polygon_entry_tx_hash = v_tx_hash AND id <> v_player.id
  ) THEN
    RAISE EXCEPTION 'TX_HASH_ALREADY_USED';
  END IF;

  -- $10 deposit => 20 coins base -> 2x inside game => $40 Game Dollars
  v_game_dollars := round((p_deposit_usd * 4)::numeric, 2);
  v_coins := GREATEST(1, round((p_deposit_usd * 2)::numeric)::integer);

  UPDATE public.players
  SET live_entry_paid = true,
      polygon_entry_tx_hash = COALESCE(polygon_entry_tx_hash, v_tx_hash),
      live_entry_paid_at = COALESCE(live_entry_paid_at, now()),
      game_dollars = game_dollars + v_game_dollars,
      total_deposited_usd = total_deposited_usd + round(p_deposit_usd::numeric, 2),
      coin_balance = coin_balance + v_coins,
      updated_at = now()
  WHERE id = v_player.id;

  INSERT INTO public.coin_transactions (
    player_id, tx_type, coins_bought, price_per_coin_usd, total_usd, chain_tx_hash
  )
  VALUES (
    v_player.id, 'live_deposit', v_coins, 0.50, round(p_deposit_usd::numeric, 2), v_tx_hash
  );

  RETURN public.rts_get_my_state(v_wallet, p_session_secret);
END;
$$;

CREATE OR REPLACE FUNCTION public.rts_buy_coins(
  p_wallet_address TEXT,
  p_session_secret TEXT,
  p_coins_to_buy INTEGER,
  p_price_per_coin_usd NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_wallet TEXT;
  v_secret_hash TEXT;
  v_player public.players%ROWTYPE;
  v_total_usd NUMERIC(12, 2);
BEGIN
  v_wallet := lower(trim(p_wallet_address));
  v_secret_hash := public._rts_hash_secret(p_session_secret);

  IF p_coins_to_buy IS NULL OR p_coins_to_buy <= 0 OR p_coins_to_buy > 100000 THEN
    RAISE EXCEPTION 'INVALID_COIN_AMOUNT';
  END IF;
  IF p_price_per_coin_usd IS NULL OR p_price_per_coin_usd < 0.25 OR p_price_per_coin_usd > 0.50 THEN
    RAISE EXCEPTION 'INVALID_COIN_PRICE';
  END IF;

  SELECT * INTO v_player
  FROM public.players
  WHERE wallet_address = v_wallet AND session_secret_hash = v_secret_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'UNAUTHORIZED_OR_NOT_FOUND';
  END IF;

  v_total_usd := round((p_coins_to_buy * p_price_per_coin_usd)::numeric, 2);

  UPDATE public.players
  SET coin_balance = coin_balance + p_coins_to_buy,
      total_usd_spent = total_usd_spent + v_total_usd,
      updated_at = now()
  WHERE id = v_player.id;

  INSERT INTO public.coin_transactions (player_id, tx_type, coins_bought, price_per_coin_usd, total_usd)
  VALUES (v_player.id, 'purchase', p_coins_to_buy, p_price_per_coin_usd, v_total_usd);

  RETURN public.rts_get_my_state(v_wallet, p_session_secret);
END;
$$;

CREATE OR REPLACE FUNCTION public.rts_earn_live_coins(
  p_wallet_address TEXT,
  p_session_secret TEXT,
  p_coins_earned INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_wallet TEXT;
  v_secret_hash TEXT;
  v_player public.players%ROWTYPE;
  v_earned_usd NUMERIC(12, 2);
BEGIN
  v_wallet := lower(trim(p_wallet_address));
  v_secret_hash := public._rts_hash_secret(p_session_secret);

  IF p_coins_earned IS NULL OR p_coins_earned <= 0 OR p_coins_earned > 500 THEN
    RAISE EXCEPTION 'INVALID_EARNED_AMOUNT';
  END IF;

  SELECT * INTO v_player
  FROM public.players
  WHERE wallet_address = v_wallet AND session_secret_hash = v_secret_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'UNAUTHORIZED_OR_NOT_FOUND';
  END IF;

  IF NOT v_player.live_entry_paid THEN
    RAISE EXCEPTION 'LIVE_ENTRY_NOT_PAID';
  END IF;

  v_earned_usd := round((p_coins_earned * 0.50)::numeric, 2);

  UPDATE public.players
  SET coin_balance = coin_balance + p_coins_earned,
      earned_coins = earned_coins + p_coins_earned,
      earned_usd = earned_usd + v_earned_usd,
      game_dollars = game_dollars + v_earned_usd,
      updated_at = now()
  WHERE id = v_player.id;

  INSERT INTO public.coin_transactions (player_id, tx_type, coins_bought, price_per_coin_usd, total_usd)
  VALUES (v_player.id, 'earned_reward', p_coins_earned, 0.50, v_earned_usd);

  RETURN public.rts_get_my_state(v_wallet, p_session_secret);
END;
$$;

CREATE OR REPLACE FUNCTION public.rts_spend_coins(
  p_wallet_address TEXT,
  p_session_secret TEXT,
  p_coin_cost INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_wallet TEXT;
  v_secret_hash TEXT;
  v_player public.players%ROWTYPE;
BEGIN
  v_wallet := lower(trim(p_wallet_address));
  v_secret_hash := public._rts_hash_secret(p_session_secret);

  IF p_coin_cost IS NULL OR p_coin_cost <= 0 THEN
    RAISE EXCEPTION 'INVALID_COIN_COST';
  END IF;

  SELECT * INTO v_player
  FROM public.players
  WHERE wallet_address = v_wallet AND session_secret_hash = v_secret_hash
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'UNAUTHORIZED_OR_NOT_FOUND';
  END IF;

  IF v_player.coin_balance < p_coin_cost THEN
    RAISE EXCEPTION 'INSUFFICIENT_COINS';
  END IF;

  UPDATE public.players
  SET coin_balance = coin_balance - p_coin_cost,
      updated_at = now()
  WHERE id = v_player.id;

  RETURN public.rts_get_my_state(v_wallet, p_session_secret);
END;
$$;

CREATE OR REPLACE FUNCTION public.rts_sync_resources(
  p_wallet_address TEXT,
  p_session_secret TEXT,
  p_water INTEGER,
  p_wheat INTEGER,
  p_wood INTEGER,
  p_stone INTEGER,
  p_pop_cap INTEGER,
  p_elapsed_seconds INTEGER,
  p_units_trained INTEGER,
  p_enemy_defeated INTEGER,
  p_buildings_built INTEGER,
  p_outcome TEXT,
  p_map_seed BIGINT DEFAULT 0,
  p_difficulty TEXT DEFAULT 'hard',
  p_enemy_count INTEGER DEFAULT 3
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
DECLARE
  v_wallet TEXT;
  v_secret_hash TEXT;
  v_player_id UUID;
  v_clean_outcome TEXT;
  v_clean_diff TEXT;
  v_clean_seed BIGINT;
  v_clean_enemies INTEGER;
BEGIN
  v_wallet := lower(trim(p_wallet_address));
  v_secret_hash := public._rts_hash_secret(p_session_secret);

  SELECT id INTO v_player_id
  FROM public.players
  WHERE wallet_address = v_wallet AND session_secret_hash = v_secret_hash;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'UNAUTHORIZED_OR_NOT_FOUND';
  END IF;

  v_clean_outcome := CASE WHEN p_outcome IN ('victory', 'defeat') THEN p_outcome ELSE 'none' END;
  v_clean_diff := CASE WHEN p_difficulty IN ('normal', 'hard', 'brutal') THEN p_difficulty ELSE 'hard' END;
  v_clean_seed := GREATEST(0, COALESCE(p_map_seed, 0));
  v_clean_enemies := GREATEST(1, LEAST(12, COALESCE(p_enemy_count, 3)));

  INSERT INTO public.player_resources (player_id, water, wheat, wood, stone, pop_cap, updated_at)
  VALUES (
    v_player_id,
    GREATEST(0, LEAST(999999, COALESCE(p_water, 0))),
    GREATEST(0, LEAST(999999, COALESCE(p_wheat, 0))),
    GREATEST(0, LEAST(999999, COALESCE(p_wood, 0))),
    GREATEST(0, LEAST(999999, COALESCE(p_stone, 0))),
    GREATEST(8, LEAST(500, COALESCE(p_pop_cap, 20))),
    now()
  )
  ON CONFLICT (player_id) DO UPDATE
  SET water = EXCLUDED.water,
      wheat = EXCLUDED.wheat,
      wood = EXCLUDED.wood,
      stone = EXCLUDED.stone,
      pop_cap = EXCLUDED.pop_cap,
      updated_at = now();

  INSERT INTO public.match_saves (
    player_id, elapsed_seconds, units_trained, enemy_units_defeated, buildings_constructed,
    outcome, last_map_seed, last_difficulty, last_enemy_count, updated_at
  )
  VALUES (
    v_player_id,
    GREATEST(0, COALESCE(p_elapsed_seconds, 0)),
    GREATEST(0, COALESCE(p_units_trained, 0)),
    GREATEST(0, COALESCE(p_enemy_defeated, 0)),
    GREATEST(0, COALESCE(p_buildings_built, 0)),
    v_clean_outcome,
    v_clean_seed,
    v_clean_diff,
    v_clean_enemies,
    now()
  )
  ON CONFLICT (player_id) DO UPDATE
  SET elapsed_seconds = EXCLUDED.elapsed_seconds,
      units_trained = EXCLUDED.units_trained,
      enemy_units_defeated = EXCLUDED.enemy_units_defeated,
      buildings_constructed = EXCLUDED.buildings_constructed,
      outcome = EXCLUDED.outcome,
      last_map_seed = EXCLUDED.last_map_seed,
      last_difficulty = EXCLUDED.last_difficulty,
      last_enemy_count = EXCLUDED.last_enemy_count,
      updated_at = now();

  RETURN jsonb_build_object('ok', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.rts_mark_live_entry_paid(
  p_wallet_address TEXT,
  p_session_secret TEXT,
  p_tx_hash TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, pg_temp
AS $$
BEGIN
  RETURN public.rts_deposit_live_usd(p_wallet_address, p_session_secret, 5.00, p_tx_hash);
END;
$$;

GRANT EXECUTE ON FUNCTION public.rts_register_wallet(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rts_update_crest(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rts_update_language(TEXT, TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rts_get_my_state(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rts_deposit_live_usd(TEXT, TEXT, NUMERIC, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rts_buy_coins(TEXT, TEXT, INTEGER, NUMERIC) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rts_earn_live_coins(TEXT, TEXT, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rts_spend_coins(TEXT, TEXT, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rts_sync_resources(TEXT, TEXT, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, INTEGER, TEXT, BIGINT, TEXT, INTEGER) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rts_mark_live_entry_paid(TEXT, TEXT, TEXT) TO anon, authenticated;

NOTIFY pgrst, 'reload schema';

import 'dotenv/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import http from 'node:http';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { DEFAULT_CREST_ID, isValidCrestId } from './src/game/crests';
import {
  BASE_COIN_PRICE_USD,
  MAX_LIVE_DEPOSIT_USD,
  MIN_LIVE_DEPOSIT_USD,
  applyCoinPurchase,
  calculateNextCoinPrice,
  convertDepositUsdToGameDollars,
  spendWalletCoins,
} from './src/game/economy';
import {
  ENEMY_FACTIONS,
  breakDiplomacyPact,
  clampEnemyCount,
  createInitialMatchState,
  demolishBuilding,
  firePlacedMissile,
  issueMoveArcCommand,
  launchMissile,
  placeBuilding,
  placeMissilePad,
  queueUnitTraining,
  setFactionAutoTradeRules,
  signDiplomacyPact,
  stepSimulation,
  tradeWithSystemMarket,
  transferUnitsToAlliedBase,
} from './src/game/rtsEngine';
import { generateRandomMapSeed } from './src/game/terrain';
import {
  CoinMarketState,
  CrestId,
  DifficultyLevel,
  Faction,
  GameMode,
  MarketListing,
  MultiplayerPlayerSlot,
  MultiplayerRoomSummary,
  ResourceNodeKind,
  Resources,
  RtsMatchState,
  WalletProfile,
} from './src/game/types';
import { isValidLanguage } from './src/i18n/translations';
import {
  ClientWsMessage,
  MultiplayerMatchInitPayload,
  MultiplayerSnapshotPayload,
  ServerWsMessage,
} from './src/utils/multiplayer';
import {
  POLYGON_CHAIN_ID_DEC,
  POLYGON_CHAIN_ID_HEX,
  PolygonTxObject,
  PolygonTxReceipt,
  normalizeTxHash,
  verifyPolygonPaymentReceipt,
} from './src/utils/polygon';
import {
  deriveWalletSessionSecret,
  isValidUsername,
  normalizeWalletAddress,
  parseCookies,
  sanitizeUsername,
  signSessionToken,
  verifySessionToken,
} from './src/utils/security';

const PORT = 3000;
const SESSION_COOKIE_NAME = 'rts_session';
const DATA_DIR = path.resolve(process.cwd(), '.data');
const WALLETS_FILE = path.join(DATA_DIR, 'wallets.json');
const LISTINGS_FILE = path.join(DATA_DIR, 'p2p_market.json');
const SECRET_FILE = path.join(DATA_DIR, '.hmac_secret');

function loadOrCreateHmacSecret(): string {
  const fromEnv = process.env.SESSION_HMAC_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 32) return fromEnv;
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const saved = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const HMAC_SECRET = loadOrCreateHmacSecret();

// Read Supabase credentials strictly from environment variables (.env) — never hardcode keys
const SUPABASE_URL = process.env.SUPABASE_URL?.trim() || '';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
  process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
  '';

const POLYGON_RPC_URL = process.env.POLYGON_RPC_URL?.trim() || 'https://polygon-rpc.com';
const POLYGON_TREASURY_ADDRESS = (
  process.env.POLYGON_TREASURY_ADDRESS?.trim() || '0x742d35Cc6634C0532925a3b844Bc454e4438f44e'
).toLowerCase();
const POLYGON_USDC_CONTRACT = (
  process.env.POLYGON_USDC_CONTRACT?.trim() || '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359'
).toLowerCase();
const POLYGON_MIN_POL_WEI = (() => {
  try {
    return BigInt(process.env.POLYGON_MIN_POL_WEI?.trim() || '10000000000000000000');
  } catch {
    return 10_000_000_000_000_000_000n;
  }
})();

const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      })
    : null;

interface FallbackRecord {
  profile: WalletProfile;
  resources: Resources;
  popCap: number;
}

const fallbackStore = new Map<string, FallbackRecord>();
let p2pListings: MarketListing[] = [];

function loadFallbackStore(): void {
  try {
    if (fs.existsSync(WALLETS_FILE)) {
      const raw = fs.readFileSync(WALLETS_FILE, 'utf8');
      const items = JSON.parse(raw) as Array<FallbackRecord | WalletProfile>;
      for (const item of items) {
        if ('profile' in item && item.profile?.walletAddress) {
          fallbackStore.set(item.profile.walletAddress.toLowerCase(), item);
        } else if ('walletAddress' in item && item.walletAddress) {
          fallbackStore.set(item.walletAddress.toLowerCase(), {
            profile: item,
            resources: { water: 280, wheat: 280, wood: 340, stone: 280 },
            popCap: 20,
          });
        }
      }
    }
    if (fs.existsSync(LISTINGS_FILE)) {
      const rawListings = fs.readFileSync(LISTINGS_FILE, 'utf8');
      const parsed = JSON.parse(rawListings);
      if (Array.isArray(parsed)) p2pListings = parsed;
    }
  } catch {
    // Ignore read errors on first run
  }
}

function saveFallbackStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(WALLETS_FILE, JSON.stringify([...fallbackStore.values()], null, 2), 'utf8');
  } catch {
    // Ignore write errors
  }
}

function saveListingsStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(LISTINGS_FILE, JSON.stringify(p2pListings.slice(0, 100), null, 2), 'utf8');
  } catch {
    // Ignore write errors
  }
}

loadFallbackStore();

let loggedMissingSchema = false;
let missingSchemaUntil = 0;
function isMissingRpcError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code || '';
  const msg = (error.message || '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}
function shouldAttemptSupabase(): boolean {
  return Boolean(supabase) && Date.now() > missingSchemaUntil;
}
function markSchemaMissing(): void {
  missingSchemaUntil = Date.now() + 30_000;
  if (!loggedMissingSchema) {
    loggedMissingSchema = true;
    console.warn('[Supabase] RPC functions missing. Execute Query.sql in Supabase SQL Editor.');
  }
}

let marketTick = 1;
let marketState: CoinMarketState = {
  basePriceUsd: BASE_COIN_PRICE_USD,
  currentPriceUsd: 0.42,
  discountPct: 16,
  trend: 'down',
  history: [0.5, 0.48, 0.45, 0.42],
  updatedAt: Date.now(),
};

setInterval(() => {
  marketTick += 1;
  const next = calculateNextCoinPrice(marketState.currentPriceUsd, marketTick);
  marketState = {
    basePriceUsd: BASE_COIN_PRICE_USD,
    currentPriceUsd: next.nextPrice,
    discountPct: next.discountPct,
    trend: next.trend,
    history: [...marketState.history.slice(-15), next.nextPrice],
    updatedAt: Date.now(),
  };
}, 4500);

function setSessionCookie(res: express.Response, walletAddress: string): void {
  const token = signSessionToken(walletAddress, HMAC_SECRET);
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function getAuthenticatedWallet(req: express.Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  const fromCookie = verifySessionToken(cookies[SESSION_COOKIE_NAME], HMAC_SECRET);
  if (fromCookie) return fromCookie;
  return null;
}

// ============================================================================
// Server-Authoritative Multiplayer Room Manager (WebSockets on /ws)
// ============================================================================

interface ServerRoom {
  roomCode: string;
  mode: GameMode;
  difficulty: DifficultyLevel;
  enemyCount: number;
  status: 'lobby' | 'playing' | 'gameover';
  players: Array<MultiplayerPlayerSlot & { initialLiveDollars?: number }>;
  maxPlayers: number;
  createdAt: string;
  state: RtsMatchState | null;
  tickHandle: NodeJS.Timeout | null;
}

interface ConnectedClient {
  clientId: string;
  ws: WebSocket;
  roomCode: string | null;
}

const clients = new Map<string, ConnectedClient>();
const rooms = new Map<string, ServerRoom>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = 'RND';
    for (let i = 0; i < 3; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `RND${Math.floor(100 + Math.random() * 899)}`;
}

function toRoomSummary(room: ServerRoom): MultiplayerRoomSummary {
  return {
    roomCode: room.roomCode,
    mode: room.mode,
    difficulty: room.difficulty,
    enemyCount: room.enemyCount,
    status: room.status,
    players: room.players.map((p) => ({
      clientId: p.clientId,
      username: p.username,
      crestId: p.crestId,
      faction: p.faction,
      isHost: p.isHost,
      connected: p.connected,
      walletAddress: p.walletAddress,
    })),
    maxPlayers: room.maxPlayers,
    createdAt: room.createdAt,
  };
}

function listOpenRooms(): MultiplayerRoomSummary[] {
  const out: MultiplayerRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (room.status === 'lobby' && room.players.length > 0) {
      out.push(toRoomSummary(room));
    }
  }
  return out;
}

function sendWs(ws: WebSocket, msg: ServerWsMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoomsList(): void {
  const list = listOpenRooms();
  for (const c of clients.values()) {
    if (!c.roomCode) {
      sendWs(c.ws, { type: 'rooms:list', rooms: list });
    }
  }
}

function broadcastMarketListings(): void {
  for (const c of clients.values()) {
    sendWs(c.ws, { type: 'market:listings', listings: p2pListings });
  }
}

function broadcastToRoom(room: ServerRoom, builder: (slot: MultiplayerPlayerSlot) => ServerWsMessage): void {
  for (const slot of room.players) {
    const client = clients.get(slot.clientId);
    if (client) {
      sendWs(client.ws, builder(slot));
    }
  }
}

function buildSnapshotPayload(room: ServerRoom): MultiplayerSnapshotPayload | null {
  if (!room.state) return null;
  const s = room.state;
  return {
    roomCode: room.roomCode,
    phase: s.phase,
    outcome: s.outcome,
    buildings: s.buildings,
    units: s.units,
    projectiles: s.projectiles,
    missiles: s.missiles ?? [],
    placedMissiles: s.placedMissiles ?? [],
    roads: s.roads ?? [],
    tacticalArcs: s.tacticalArcs,
    trainingQueue: s.trainingQueue,
    factionResources: s.factionResources,
    factionDollars: s.factionDollars,
    factionPopCap: s.factionPopCap,
    factionRationEfficiency: s.factionRationEfficiency,
    factionAutoTradeRules: s.factionAutoTradeRules,
    pacts: s.pacts,
    stats: s.stats,
    lastEventMessage: s.lastEventMessage,
    lastEventCounter: s.lastEventCounter,
    humanControlledFactions: s.humanControlledFactions,
  };
}

function buildInitPayload(room: ServerRoom, assignedFaction: Faction): MultiplayerMatchInitPayload | null {
  if (!room.state) return null;
  const s = room.state;
  return {
    roomCode: room.roomCode,
    assignedFaction,
    humanControlledFactions: s.humanControlledFactions,
    factionNames: s.factionNames,
    worldWidth: s.worldWidth,
    worldHeight: s.worldHeight,
    terrainSeed: s.terrainSeed,
    biome: s.biome,
    biomeLabelFa: s.biomeLabelFa,
    difficulty: s.difficulty,
    mode: s.mode,
    activeEnemyFactions: s.activeEnemyFactions,
    factionCrests: s.factionCrests,
    factionLayouts: s.factionLayouts,
    aiDoctrines: s.aiDoctrines,
    diplomacyTerms: s.diplomacyTerms,
    trees: s.trees,
    rivers: s.rivers,
    roads: s.roads ?? [],
    hills: s.hills,
    resourceNodes: s.resourceNodes,
  };
}

function leaveCurrentRoom(clientId: string): void {
  const client = clients.get(clientId);
  if (!client || !client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.players = room.players.filter((p) => p.clientId !== clientId);
  if (room.players.length === 0) {
    if (room.tickHandle) clearInterval(room.tickHandle);
    rooms.delete(room.roomCode);
  } else {
    if (!room.players.some((p) => p.isHost)) {
      room.players[0].isHost = true;
    }
    const summary = toRoomSummary(room);
    broadcastToRoom(room, () => ({ type: 'room:updated', room: summary }));
  }
  sendWs(client.ws, { type: 'room:left' });
  broadcastRoomsList();
}

function startRoomMatch(room: ServerRoom): void {
  if (room.tickHandle) {
    clearInterval(room.tickHandle);
    room.tickHandle = null;
  }

  const effectiveEnemyCount = clampEnemyCount(
    Math.max(room.enemyCount, room.players.length),
    1,
    12
  );
  const host = room.players[0];
  const humanFactions = room.players.map((p) => p.faction);
  const factionNames: Partial<Record<Faction, string>> = {};
  const factionCrestOverrides: Partial<Record<Faction, CrestId>> = {};
  for (const p of room.players) {
    factionNames[p.faction] = p.username;
    factionCrestOverrides[p.faction] = p.crestId;
  }

  const state = createInitialMatchState('playing', room.mode, host.username, effectiveEnemyCount, {
    crestId: host.crestId,
    mapSeed: generateRandomMapSeed(),
    difficulty: room.difficulty,
    initialLiveDollars: host.initialLiveDollars,
    humanControlledFactions: humanFactions,
    controlledFaction: 'player',
    roomCode: room.roomCode,
    factionNames,
    factionCrestOverrides,
  });

  // Override each human slot's Live starting dollars if they deposited different amounts
  for (const p of room.players) {
    if (room.mode === 'live' && typeof p.initialLiveDollars === 'number' && p.initialLiveDollars >= 4) {
      state.factionDollars[p.faction] = p.initialLiveDollars;
    }
  }

  room.state = state;
  room.status = 'playing';

  const snap = buildSnapshotPayload(room);
  if (!snap) return;

  broadcastToRoom(room, (slot) => {
    const init = buildInitPayload(room, slot.faction)!;
    return { type: 'room:started', init, snapshot: snap };
  });

  let lastTick = Date.now();
  room.tickHandle = setInterval(() => {
    if (!room.state || room.state.phase !== 'playing') return;
    const now = Date.now();
    const dt = Math.min(0.05, Math.max(0.016, (now - lastTick) / 1000));
    lastTick = now;

    stepSimulation(room.state, dt);
    const nextSnap = buildSnapshotPayload(room);
    if (!nextSnap) return;

    if ((room.state.phase as string) === 'gameover') {
      room.status = 'gameover';
      if (room.tickHandle) {
        clearInterval(room.tickHandle);
        room.tickHandle = null;
      }
    }

    broadcastToRoom(room, () => ({ type: 'room:state', snapshot: nextSnap }));
  }, 66);

  broadcastRoomsList();
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  app.get('/api/market', (_req, res) => {
    res.json(marketState);
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: listOpenRooms() });
  });

  // --------------------------------------------------------------------------
  // P2P Resource Market Endpoints
  // --------------------------------------------------------------------------
  app.get('/api/market/listings', (req, res) => {
    const modeFilter = req.query.mode;
    const list =
      modeFilter === 'demo' || modeFilter === 'live'
        ? p2pListings.filter((l) => l.mode === modeFilter)
        : p2pListings;
    res.json({ listings: list });
  });

  app.post('/api/market/listings', (req, res) => {
    const sellerName = sanitizeUsername(req.body?.sellerName) || 'Commander';
    const authedWallet = getAuthenticatedWallet(req) || `local_${sellerName.toLowerCase()}`;
    const resource = req.body?.resource as ResourceNodeKind;
    if (!['water', 'wheat', 'wood', 'stone'].includes(resource)) {
      res.status(400).json({ error: 'نوع منبع نامعتبر است.' });
      return;
    }
    const quantity = Math.floor(Number(req.body?.quantity));
    const priceDollars = Math.round(Number(req.body?.priceDollars) * 100) / 100;
    const mode: GameMode = req.body?.mode === 'live' ? 'live' : 'demo';
    const roomCode = typeof req.body?.roomCode === 'string' ? req.body.roomCode.trim().toUpperCase() : null;
    const sellerFaction = (req.body?.sellerFaction as Faction | undefined) ?? 'player';

    if (!Number.isFinite(quantity) || quantity < 10 || quantity > 5000) {
      res.status(400).json({ error: 'تعداد منبع باید بین ۱۰ تا ۵۰۰۰ باشد.' });
      return;
    }
    if (!Number.isFinite(priceDollars) || priceDollars <= 0 || priceDollars > 5_000_000) {
      res.status(400).json({ error: 'قیمت دلاری معتبر وارد کنید.' });
      return;
    }

    // If seller is inside an authoritative multiplayer room, deduct seller resources on server
    if (roomCode && rooms.has(roomCode)) {
      const room = rooms.get(roomCode)!;
      if (room.state) {
        const sRes = room.state.factionResources[sellerFaction];
        if (!sRes || sRes[resource] < quantity) {
          res.status(400).json({ error: 'منبع کافی برای ثبت این آگهی ندارید.' });
          return;
        }
        sRes[resource] -= quantity;
      }
    }

    const listing: MarketListing = {
      id: `lst_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sellerName,
      sellerWallet: authedWallet,
      sellerFaction,
      roomCode,
      resource,
      quantity,
      priceDollars,
      mode,
      createdAt: new Date().toISOString(),
    };

    p2pListings = [listing, ...p2pListings].slice(0, 60);
    saveListingsStore();
    broadcastMarketListings();
    res.json({ listing, listings: p2pListings });
  });

  app.post('/api/market/buy', (req, res) => {
    const listingId = String(req.body?.listingId || '');
    const buyerName = sanitizeUsername(req.body?.buyerName) || 'Buyer';
    const roomCode = typeof req.body?.roomCode === 'string' ? req.body.roomCode.trim().toUpperCase() : null;
    const buyerFaction = (req.body?.buyerFaction as Faction | undefined) ?? 'player';

    const idx = p2pListings.findIndex((l) => l.id === listingId);
    if (idx === -1) {
      res.status(404).json({ error: 'این آگهی قبلاً خریداری یا لغو شده است.' });
      return;
    }

    const listing = p2pListings[idx];

    if (roomCode && rooms.has(roomCode)) {
      const room = rooms.get(roomCode)!;
      if (room.state) {
        const bDollars = room.state.factionDollars[buyerFaction] ?? 0;
        if (bDollars < listing.priceDollars) {
          res.status(400).json({ error: 'دلار بازی کافی برای خرید این آگهی ندارید.' });
          return;
        }
        room.state.factionDollars[buyerFaction] =
          Math.round((bDollars - listing.priceDollars) * 100) / 100;
        room.state.factionResources[buyerFaction][listing.resource] += listing.quantity;

        if (listing.roomCode === roomCode && listing.sellerFaction) {
          room.state.factionDollars[listing.sellerFaction] =
            Math.round(((room.state.factionDollars[listing.sellerFaction] ?? 0) + listing.priceDollars) * 100) /
            100;
          room.state.lastEventMessage = `${buyerName} محموله ${listing.quantity} ${listing.resource} را از ${listing.sellerName} خریداری کرد.`;
          room.state.lastEventCounter += 1;
        }
      }
    }

    p2pListings.splice(idx, 1);
    saveListingsStore();
    broadcastMarketListings();
    res.json({ listing, listings: p2pListings });
  });

  app.post('/api/market/cancel', (req, res) => {
    const listingId = String(req.body?.listingId || '');
    const idx = p2pListings.findIndex((l) => l.id === listingId);
    if (idx === -1) {
      res.status(404).json({ error: 'آگهی یافت نشد.' });
      return;
    }
    const [removed] = p2pListings.splice(idx, 1);
    if (removed.roomCode && rooms.has(removed.roomCode)) {
      const room = rooms.get(removed.roomCode)!;
      if (room.state && removed.sellerFaction) {
        room.state.factionResources[removed.sellerFaction][removed.resource] += removed.quantity;
      }
    }
    saveListingsStore();
    broadcastMarketListings();
    res.json({ ok: true, listings: p2pListings });
  });

  app.get('/api/storage-status', (_req, res) => {
    res.json({
      supabaseConfigured: Boolean(supabase),
      schemaWarning: loggedMissingSchema,
    });
  });

  app.get('/api/live/config', (_req, res) => {
    res.json({
      polygonChainId: POLYGON_CHAIN_ID_DEC,
      polygonChainHex: POLYGON_CHAIN_ID_HEX,
      networkName: 'Polygon Mainnet',
      treasuryAddress: POLYGON_TREASURY_ADDRESS,
      usdcContract: POLYGON_USDC_CONTRACT,
      entryFeeUsd: 5.0,
      minDepositUsd: MIN_LIVE_DEPOSIT_USD,
      maxDepositUsd: MAX_LIVE_DEPOSIT_USD,
    });
  });

  app.get('/api/wallet/me', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.json({ authenticated: false, profile: null, resources: null });
      return;
    }

    if (shouldAttemptSupabase() && supabase) {
      const secret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { data, error } = await supabase.rpc('rts_get_my_state', {
        p_wallet_address: authedWallet,
        p_session_secret: secret,
      });
      if (!error && data) {
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ authenticated: true, profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }
      if (isMissingRpcError(error)) {
        markSchemaMissing();
      }
    }

    const rec = fallbackStore.get(authedWallet);
    if (!rec) {
      res.json({ authenticated: false, profile: null, resources: null });
      return;
    }
    res.json({ authenticated: true, profile: rec.profile, resources: rec.resources, storage: 'local-fallback' });
  });

  app.post('/api/wallet/register', async (req, res) => {
    const cleanUsername = sanitizeUsername(req.body?.username);
    if (!isValidUsername(cleanUsername)) {
      res.status(400).json({ error: 'نام کاربری نامعتبر است (۲ تا ۲۴ کاراکتر مجاز).' });
      return;
    }

    const cleanWallet = normalizeWalletAddress(req.body?.walletAddress);
    if (!cleanWallet) {
      res.status(400).json({ error: 'آدرس کیف پول معتبر نیست.' });
      return;
    }

    const rawProvider = req.body?.providerType;
    const providerType =
      rawProvider === 'metamask'
        ? 'metamask'
        : rawProvider === 'trustwallet'
          ? 'trustwallet'
          : 'local-web3';
    const selectedCrest = isValidCrestId(req.body?.selectedCrest)
      ? req.body.selectedCrest
      : DEFAULT_CREST_ID;
    const preferredLanguage = isValidLanguage(req.body?.preferredLanguage)
      ? req.body.preferredLanguage
      : 'fa';
    const sessionSecret = deriveWalletSessionSecret(cleanWallet, HMAC_SECRET);

    if (shouldAttemptSupabase() && supabase) {
      const { data, error } = await supabase.rpc('rts_register_wallet', {
        p_username: cleanUsername,
        p_wallet_address: cleanWallet,
        p_provider_type: providerType,
        p_session_secret: sessionSecret,
        p_selected_crest: selectedCrest,
        p_preferred_language: preferredLanguage,
      });

      if (!error && data) {
        setSessionCookie(res, cleanWallet);
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }

      if (isMissingRpcError(error)) {
        markSchemaMissing();
      } else if (error) {
        res.status(403).json({ error: 'ثبت کیف پول رد شد.' });
        return;
      }
    }

    const existing = fallbackStore.get(cleanWallet);
    const rec: FallbackRecord = existing
      ? {
          ...existing,
          profile: {
            ...existing.profile,
            username: cleanUsername,
            providerType,
            selectedCrest,
            preferredLanguage,
            gameDollars: Number(existing.profile.gameDollars ?? 0),
            earnedCoins: Number(existing.profile.earnedCoins ?? 0),
            earnedUsd: Number(existing.profile.earnedUsd ?? 0),
            totalDepositedUsd: Number(existing.profile.totalDepositedUsd ?? 0),
            liveEntryPaid: Boolean(existing.profile.liveEntryPaid),
            liveEntryTxHash: existing.profile.liveEntryTxHash ?? null,
          },
        }
      : {
          profile: {
            username: cleanUsername,
            walletAddress: cleanWallet,
            providerType,
            selectedCrest,
            preferredLanguage,
            coinBalance: 6,
            gameDollars: 0,
            earnedCoins: 0,
            earnedUsd: 0,
            totalDepositedUsd: 0,
            totalUsdSpent: 0,
            liveEntryPaid: false,
            liveEntryTxHash: null,
            purchases: [],
            createdAt: new Date().toISOString(),
          },
          resources: { water: 280, wheat: 280, wood: 340, stone: 280 },
          popCap: 20,
        };

    fallbackStore.set(cleanWallet, rec);
    saveFallbackStore();
    setSessionCookie(res, cleanWallet);
    res.json({ profile: rec.profile, resources: rec.resources, storage: 'local-fallback' });
  });

  app.post('/api/wallet/crest', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.status(401).json({ error: 'ابتدا کیف پول خود را متصل کنید.' });
      return;
    }
    const rawCrest = req.body?.selectedCrest;
    if (!isValidCrestId(rawCrest)) {
      res.status(400).json({ error: 'شناسه پرچم انتخاب‌شده معتبر نیست.' });
      return;
    }

    if (shouldAttemptSupabase() && supabase) {
      const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { data, error } = await supabase.rpc('rts_update_crest', {
        p_wallet_address: authedWallet,
        p_session_secret: sessionSecret,
        p_selected_crest: rawCrest,
      });
      if (!error && data) {
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }
      if (isMissingRpcError(error)) {
        markSchemaMissing();
      } else if (error) {
        res.status(400).json({ error: 'خطا در به‌روزرسانی پرچم فرماندهی.' });
        return;
      }
    }

    const rec = fallbackStore.get(authedWallet);
    if (!rec) {
      res.status(404).json({ error: 'کیف پول یافت نشد.' });
      return;
    }
    rec.profile = { ...rec.profile, selectedCrest: rawCrest };
    fallbackStore.set(authedWallet, rec);
    saveFallbackStore();
    res.json({ profile: rec.profile, storage: 'local-fallback' });
  });

  app.post('/api/wallet/language', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.json({ ok: true });
      return;
    }
    const lang = req.body?.language;
    if (!isValidLanguage(lang)) {
      res.status(400).json({ error: 'زبان انتخابی پشتیبانی نمی‌شود.' });
      return;
    }

    if (shouldAttemptSupabase() && supabase) {
      const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { data, error } = await supabase.rpc('rts_update_language', {
        p_wallet_address: authedWallet,
        p_session_secret: sessionSecret,
        p_language: lang,
      });
      if (!error && data) {
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }
      if (isMissingRpcError(error)) markSchemaMissing();
    }

    const rec = fallbackStore.get(authedWallet);
    if (rec) {
      rec.profile = { ...rec.profile, preferredLanguage: lang };
      fallbackStore.set(authedWallet, rec);
      saveFallbackStore();
      res.json({ profile: rec.profile, storage: 'local-fallback' });
      return;
    }
    res.json({ ok: true });
  });

  // Flexible $1–$1,000 Polygon Deposit (converted at 2x coin value = 4x Game Dollars)
  const handleLiveDeposit = async (req: express.Request, res: express.Response) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.status(401).json({ error: 'ابتدا نام کاربری و کیف پول خود را متصل کنید.' });
      return;
    }

    const depositUsd = Math.round(Number(req.body?.depositUsd ?? 5) * 100) / 100;
    if (!Number.isFinite(depositUsd) || depositUsd < MIN_LIVE_DEPOSIT_USD || depositUsd > MAX_LIVE_DEPOSIT_USD) {
      res.status(400).json({
        error: `مبلغ واریز باید بین ${MIN_LIVE_DEPOSIT_USD} تا ${MAX_LIVE_DEPOSIT_USD} دلار باشد.`,
      });
      return;
    }

    const txHash = normalizeTxHash(req.body?.txHash);
    if (!txHash) {
      res.status(400).json({ error: 'فرمت هش تراکنش Polygon (0x...) معتبر نیست.' });
      return;
    }

    for (const [wAddr, rec] of fallbackStore.entries()) {
      if (rec.profile.liveEntryTxHash === txHash && wAddr !== authedWallet) {
        res.status(409).json({ error: 'این تراکنش قبلاً برای حساب دیگری ثبت شده است.' });
        return;
      }
    }

    try {
      const rpcCall = async <T,>(method: string, params: unknown[]): Promise<T | null> => {
        const resp = await fetch(POLYGON_RPC_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
        });
        if (!resp.ok) return null;
        const json = (await resp.json()) as { result?: T | null };
        return json.result ?? null;
      };

      const [tx, receipt] = await Promise.all([
        rpcCall<PolygonTxObject>('eth_getTransactionByHash', [txHash]),
        rpcCall<PolygonTxReceipt>('eth_getTransactionReceipt', [txHash]),
      ]);

      const check = verifyPolygonPaymentReceipt({
        tx,
        receipt,
        treasuryAddress: POLYGON_TREASURY_ADDRESS,
        usdcContract: POLYGON_USDC_CONTRACT,
        minNativeWei: POLYGON_MIN_POL_WEI,
        expectedSender: authedWallet,
        requiredUsd: depositUsd,
      });

      if (!check.ok) {
        res.status(400).json({ error: check.reason || 'تراکنش Polygon تایید نشد.' });
        return;
      }

      const gameDollarsCredited = convertDepositUsdToGameDollars(depositUsd);

      if (shouldAttemptSupabase() && supabase) {
        const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
        const { data, error } = await supabase.rpc('rts_deposit_live_usd', {
          p_wallet_address: authedWallet,
          p_session_secret: sessionSecret,
          p_deposit_usd: depositUsd,
          p_tx_hash: txHash,
        });
        if (!error && data) {
          const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
          res.json({
            profile,
            resources: resources ?? null,
            gameDollarsCredited,
            method: check.method,
            storage: 'supabase',
          });
          return;
        }
        if (isMissingRpcError(error)) {
          markSchemaMissing();
        } else if (error) {
          res.status(400).json({ error: 'هش تراکنش قبلاً ثبت شده یا نامعتبر است.' });
          return;
        }
      }

      const rec = fallbackStore.get(authedWallet);
      if (!rec) {
        res.status(404).json({ error: 'کیف پول یافت نشد.' });
        return;
      }

      const coinsEquivalent = Math.max(1, Math.round(depositUsd * 2));
      rec.profile = {
        ...rec.profile,
        liveEntryPaid: true,
        liveEntryTxHash: rec.profile.liveEntryTxHash || txHash,
        gameDollars: Math.round(((rec.profile.gameDollars ?? 0) + gameDollarsCredited) * 100) / 100,
        totalDepositedUsd: Math.round(((rec.profile.totalDepositedUsd ?? 0) + depositUsd) * 100) / 100,
        coinBalance: rec.profile.coinBalance + coinsEquivalent,
        purchases: [
          {
            id: `dep_${Date.now()}`,
            txType: 'live_deposit',
            coinsBought: coinsEquivalent,
            pricePerCoinUsd: 0.5,
            totalUsd: depositUsd,
            chainTxHash: txHash,
            timestamp: new Date().toISOString(),
          },
          ...rec.profile.purchases.slice(0, 19),
        ],
      };
      fallbackStore.set(authedWallet, rec);
      saveFallbackStore();
      res.json({
        profile: rec.profile,
        gameDollarsCredited,
        method: check.method,
        storage: 'local-fallback',
      });
    } catch {
      res.status(502).json({ error: 'ارتباط با شبکه Polygon برقرار نشد. لطفاً دوباره تلاش کنید.' });
    }
  };

  app.post('/api/live/deposit', handleLiveDeposit);
  app.post('/api/live/verify-polygon-entry', handleLiveDeposit);

  app.post('/api/live/earn', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.status(401).json({ error: 'ابتدا نام کاربری و کیف پول خود را متصل کنید.' });
      return;
    }

    const coinsEarned = Math.floor(Number(req.body?.coinsEarned));
    if (!Number.isFinite(coinsEarned) || coinsEarned <= 0 || coinsEarned > 500) {
      res.status(400).json({ error: 'مقدار کوین جایزه نامعتبر است.' });
      return;
    }

    if (shouldAttemptSupabase() && supabase) {
      const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { data, error } = await supabase.rpc('rts_earn_live_coins', {
        p_wallet_address: authedWallet,
        p_session_secret: sessionSecret,
        p_coins_earned: coinsEarned,
      });
      if (!error && data) {
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }
      if (isMissingRpcError(error)) {
        markSchemaMissing();
      } else if (error) {
        res.status(403).json({ error: 'ثبت درآمد لایو نیازمند تایید واریز Polygon است.' });
        return;
      }
    }

    const rec = fallbackStore.get(authedWallet);
    if (!rec) {
      res.status(404).json({ error: 'کیف پول یافت نشد.' });
      return;
    }
    if (!rec.profile.liveEntryPaid) {
      res.status(403).json({ error: 'حساب لایو فعال نیست.' });
      return;
    }

    const usdValue = Math.round(coinsEarned * 0.5 * 100) / 100;
    rec.profile = {
      ...rec.profile,
      coinBalance: rec.profile.coinBalance + coinsEarned,
      gameDollars: Math.round(((rec.profile.gameDollars ?? 0) + usdValue) * 100) / 100,
      earnedCoins: Number(rec.profile.earnedCoins ?? 0) + coinsEarned,
      earnedUsd: Math.round((Number(rec.profile.earnedUsd ?? 0) + usdValue) * 100) / 100,
      purchases: [
        {
          id: `earn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          txType: 'earned_reward',
          coinsBought: coinsEarned,
          pricePerCoinUsd: 0.5,
          totalUsd: usdValue,
          timestamp: new Date().toISOString(),
        },
        ...rec.profile.purchases.slice(0, 19),
      ],
    };
    fallbackStore.set(authedWallet, rec);
    saveFallbackStore();
    res.json({ profile: rec.profile, storage: 'local-fallback' });
  });

  app.post('/api/wallet/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    res.json({ ok: true });
  });

  app.post('/api/wallet/buy', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.status(401).json({ error: 'ابتدا کیف پول خود را متصل کنید.' });
      return;
    }

    const coinsToBuy = Math.floor(Number(req.body?.coinsToBuy));
    if (!Number.isFinite(coinsToBuy) || coinsToBuy <= 0 || coinsToBuy > 100000) {
      res.status(400).json({ error: 'مقدار کوین نامعتبر است.' });
      return;
    }

    const requestedPrice = Number(req.body?.pricePerCoinUsd);
    const effectivePrice =
      Number.isFinite(requestedPrice) && requestedPrice >= 0.25 && requestedPrice <= 0.5
        ? Math.round(requestedPrice * 100) / 100
        : marketState.currentPriceUsd;

    if (shouldAttemptSupabase() && supabase) {
      const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { data, error } = await supabase.rpc('rts_buy_coins', {
        p_wallet_address: authedWallet,
        p_session_secret: sessionSecret,
        p_coins_to_buy: coinsToBuy,
        p_price_per_coin_usd: effectivePrice,
      });

      if (!error && data) {
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }

      if (isMissingRpcError(error)) {
        markSchemaMissing();
      } else if (error) {
        res.status(400).json({ error: 'خطا در خرید کوین.' });
        return;
      }
    }

    const rec = fallbackStore.get(authedWallet);
    if (!rec) {
      res.status(404).json({ error: 'کیف پول یافت نشد.' });
      return;
    }

    const { updatedProfile, receipt } = applyCoinPurchase(
      rec.profile,
      coinsToBuy,
      effectivePrice
    );
    rec.profile = updatedProfile;
    fallbackStore.set(authedWallet, rec);
    saveFallbackStore();
    res.json({ profile: updatedProfile, receipt, storage: 'local-fallback' });
  });

  app.post('/api/wallet/spend', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.status(401).json({ error: 'ابتدا کیف پول خود را متصل کنید.' });
      return;
    }

    const coinCost = Math.floor(Number(req.body?.coinCost));
    if (!Number.isFinite(coinCost) || coinCost <= 0 || coinCost > 1000) {
      res.status(400).json({ error: 'مقدار هزینه کوین نامعتبر است.' });
      return;
    }

    if (shouldAttemptSupabase() && supabase) {
      const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { data, error } = await supabase.rpc('rts_spend_coins', {
        p_wallet_address: authedWallet,
        p_session_secret: sessionSecret,
        p_coin_cost: coinCost,
      });

      if (!error && data) {
        const { resources, ...profile } = data as WalletProfile & { resources?: Resources };
        res.json({ profile, resources: resources ?? null, storage: 'supabase' });
        return;
      }

      if (isMissingRpcError(error)) {
        markSchemaMissing();
      } else if (error) {
        res.status(400).json({ error: 'موجودی کوین کافی نیست.' });
        return;
      }
    }

    const rec = fallbackStore.get(authedWallet);
    if (!rec) {
      res.status(404).json({ error: 'کیف پول یافت نشد.' });
      return;
    }

    const result = spendWalletCoins(rec.profile, coinCost);
    if (!result.ok) {
      res.status(400).json({ error: 'موجودی کوین کافی نیست.' });
      return;
    }
    rec.profile = result.updatedProfile;
    fallbackStore.set(authedWallet, rec);
    saveFallbackStore();
    res.json({ profile: rec.profile, storage: 'local-fallback' });
  });

  app.post('/api/resources/sync', async (req, res) => {
    const authedWallet = getAuthenticatedWallet(req);
    if (!authedWallet) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const water = Math.max(0, Math.min(999999, Math.round(Number(req.body?.water) || 0)));
    const wheat = Math.max(0, Math.min(999999, Math.round(Number(req.body?.wheat) || 0)));
    const wood = Math.max(0, Math.min(999999, Math.round(Number(req.body?.wood) || 0)));
    const stone = Math.max(0, Math.min(999999, Math.round(Number(req.body?.stone) || 0)));
    const popCap = Math.max(8, Math.min(500, Math.round(Number(req.body?.popCap) || 20)));
    const elapsedSeconds = Math.max(0, Math.round(Number(req.body?.elapsedSeconds) || 0));
    const unitsTrained = Math.max(0, Math.round(Number(req.body?.unitsTrained) || 0));
    const enemyDefeated = Math.max(0, Math.round(Number(req.body?.enemyUnitsDefeated) || 0));
    const buildingsBuilt = Math.max(0, Math.round(Number(req.body?.buildingsConstructed) || 0));
    const outcome =
      req.body?.outcome === 'victory' || req.body?.outcome === 'defeat'
        ? req.body.outcome
        : 'none';
    const mapSeed = Math.max(0, Math.round(Number(req.body?.mapSeed) || 0));
    const difficulty: DifficultyLevel = 'hard';
    const enemyCount = Math.max(1, Math.min(12, Math.round(Number(req.body?.enemyCount) || 3)));

    if (shouldAttemptSupabase() && supabase) {
      const sessionSecret = deriveWalletSessionSecret(authedWallet, HMAC_SECRET);
      const { error } = await supabase.rpc('rts_sync_resources', {
        p_wallet_address: authedWallet,
        p_session_secret: sessionSecret,
        p_water: water,
        p_wheat: wheat,
        p_wood: wood,
        p_stone: stone,
        p_pop_cap: popCap,
        p_elapsed_seconds: elapsedSeconds,
        p_units_trained: unitsTrained,
        p_enemy_defeated: enemyDefeated,
        p_buildings_built: buildingsBuilt,
        p_outcome: outcome,
        p_map_seed: mapSeed,
        p_difficulty: difficulty,
        p_enemy_count: enemyCount,
      });

      if (!error) {
        res.json({ ok: true, storage: 'supabase' });
        return;
      }
      if (isMissingRpcError(error)) {
        markSchemaMissing();
      } else if (error) {
        res.status(400).json({ error: 'Resource sync failed' });
        return;
      }
    }

    const rec = fallbackStore.get(authedWallet);
    if (rec) {
      rec.resources = { water, wheat, wood, stone };
      rec.popCap = popCap;
      fallbackStore.set(authedWallet, rec);
      saveFallbackStore();
    }
    res.json({ ok: true, storage: 'local-fallback' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = `cli_${crypto.randomBytes(6).toString('hex')}`;
    const client: ConnectedClient = { clientId, ws, roomCode: null };
    clients.set(clientId, client);

    sendWs(ws, { type: 'welcome', clientId });
    sendWs(ws, { type: 'rooms:list', rooms: listOpenRooms() });
    sendWs(ws, { type: 'market:listings', listings: p2pListings });

    ws.on('message', (raw) => {
      let msg: ClientWsMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientWsMessage;
      } catch {
        return;
      }

      if (msg.type === 'room:create') {
        leaveCurrentRoom(clientId);
        const cleanName = sanitizeUsername(msg.username) || 'Commander';
        const crestId: CrestId = isValidCrestId(msg.crestId) ? msg.crestId : DEFAULT_CREST_ID;
        const mode: GameMode = msg.mode === 'live' ? 'live' : 'demo';
        const difficulty: DifficultyLevel = 'hard';
        const enemyCount = clampEnemyCount(msg.enemyCount ?? 3, 1, 12);
        const roomCode = generateRoomCode();

        const room: ServerRoom = {
          roomCode,
          mode,
          difficulty,
          enemyCount,
          status: 'lobby',
          players: [
            {
              clientId,
              username: cleanName,
              crestId,
              faction: 'player',
              isHost: true,
              connected: true,
              walletAddress: msg.walletAddress ?? null,
              initialLiveDollars: msg.initialLiveDollars,
            },
          ],
          maxPlayers: Math.min(8, enemyCount + 1),
          createdAt: new Date().toISOString(),
          state: null,
          tickHandle: null,
        };

        rooms.set(roomCode, room);
        client.roomCode = roomCode;
        sendWs(ws, {
          type: 'room:joined',
          room: toRoomSummary(room),
          assignedFaction: 'player',
          clientId,
        });
        broadcastRoomsList();
        return;
      }

      if (msg.type === 'room:join') {
        const targetCode = String(msg.roomCode || '').trim().toUpperCase();
        const room = rooms.get(targetCode);
        if (!room) {
          sendWs(ws, { type: 'error', message: 'اتاق با این کد یافت نشد.' });
          return;
        }
        if (room.status !== 'lobby') {
          sendWs(ws, { type: 'error', message: 'نبرد در این اتاق قبلاً آغاز شده است.' });
          return;
        }
        if (room.players.length >= room.maxPlayers) {
          sendWs(ws, { type: 'error', message: 'ظرفیت این اتاق تکمیل است.' });
          return;
        }

        leaveCurrentRoom(clientId);
        const usedFactions = new Set(room.players.map((p) => p.faction));
        const nextFaction: Faction | undefined =
          !usedFactions.has('player')
            ? 'player'
            : ENEMY_FACTIONS.find((ef) => !usedFactions.has(ef));

        if (!nextFaction) {
          sendWs(ws, { type: 'error', message: 'اسلات خالی در اتاق وجود ندارد.' });
          return;
        }

        const cleanName = sanitizeUsername(msg.username) || `Player_${room.players.length + 1}`;
        const crestId: CrestId = isValidCrestId(msg.crestId) ? msg.crestId : DEFAULT_CREST_ID;

        room.players.push({
          clientId,
          username: cleanName,
          crestId,
          faction: nextFaction,
          isHost: false,
          connected: true,
          walletAddress: msg.walletAddress ?? null,
          initialLiveDollars: msg.initialLiveDollars,
        });
        client.roomCode = room.roomCode;

        sendWs(ws, {
          type: 'room:joined',
          room: toRoomSummary(room),
          assignedFaction: nextFaction,
          clientId,
        });
        const summary = toRoomSummary(room);
        broadcastToRoom(room, () => ({ type: 'room:updated', room: summary }));
        broadcastRoomsList();
        return;
      }

      if (msg.type === 'room:leave') {
        leaveCurrentRoom(clientId);
        return;
      }

      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const slot = room.players.find((p) => p.clientId === clientId);
      if (!slot) return;

      if (msg.type === 'room:start') {
        if (!slot.isHost) {
          sendWs(ws, { type: 'error', message: 'فقط میزبان اتاق می‌تواند نبرد را شروع کند.' });
          return;
        }
        startRoomMatch(room);
        return;
      }

      if (!room.state || room.state.phase !== 'playing') return;

      if (msg.type === 'cmd:build') {
        const res = placeBuilding(room.state, msg.kind, slot.faction, msg.x, msg.y, false, {
          angle: typeof msg.angle === 'number' ? msg.angle : undefined,
          prevSegmentId: typeof msg.prevSegmentId === 'string' ? msg.prevSegmentId : null,
        });
        if (!res.ok && res.reason) {
          sendWs(ws, { type: 'error', message: res.reason });
        }
      } else if (msg.type === 'cmd:train') {
        const res = queueUnitTraining(
          room.state,
          msg.kind,
          slot.faction,
          Math.max(1, Math.min(5, msg.count)),
          typeof msg.barracksId === 'string' ? msg.barracksId : undefined
        );
        if (!res.ok && res.reason) {
          sendWs(ws, { type: 'error', message: res.reason });
        }
      } else if (msg.type === 'cmd:move') {
        issueMoveArcCommand(room.state, msg.unitIds, msg.x, msg.y, slot.faction);
      } else if (msg.type === 'cmd:rally') {
        const bld = room.state.buildings.find(
          (b) => b.id === msg.buildingId && b.faction === slot.faction && b.kind === 'barracks'
        );
        if (bld) {
          bld.rallyX = Math.max(80, Math.min(room.state.worldWidth - 80, msg.x));
          bld.rallyY = Math.max(80, Math.min(room.state.worldHeight - 80, msg.y));
        }
      } else if (msg.type === 'cmd:diplomacy_sign') {
        const res = signDiplomacyPact(
          room.state,
          slot.faction,
          msg.targetFaction,
          msg.kind,
          msg.durationMinutes ?? 5
        );
        if (!res.ok && res.reason) {
          sendWs(ws, { type: 'error', message: res.reason });
        }
      } else if (msg.type === 'cmd:diplomacy_break') {
        breakDiplomacyPact(room.state, slot.faction, msg.targetFaction);
      } else if (msg.type === 'cmd:system_trade') {
        const res = tradeWithSystemMarket(room.state, slot.faction, msg.resource, msg.side, msg.quantity);
        if (!res.ok && res.reason) {
          sendWs(ws, { type: 'error', message: res.reason });
        }
      } else if (msg.type === 'cmd:set_auto_trade') {
        setFactionAutoTradeRules(
          room.state,
          slot.faction,
          Array.isArray(msg.rules) ? msg.rules : []
        );
      } else if (msg.type === 'cmd:demolish') {
        const res = demolishBuilding(room.state, msg.buildingId, slot.faction);
        if (!res.ok && res.reason) {
          sendWs(ws, { type: 'error', message: res.reason });
        }
      } else if (msg.type === 'cmd:missile') {
        const res = launchMissile(room.state, msg.kind, slot.faction, msg.x, msg.y);
        if (!res.ok && res.reason) {
          sendWs(ws, { type: 'error', message: res.reason });
        }
      } else if (msg.type === 'cmd:place_missile') {
        const res = placeMissilePad(room.state, msg.kind, slot.faction, msg.x, msg.y);
        if (!res.ok && res.reason) {
          sendWs(ws, { type: 'error', message: res.reason });
        }
      } else if (msg.type === 'cmd:fire_missile') {
        const res = firePlacedMissile(room.state, msg.padId, slot.faction, msg.x, msg.y);
        if (!res.ok && res.reason) {
          sendWs(ws, { type: 'error', message: res.reason });
        }
      } else if (msg.type === 'cmd:transfer') {
        const res = transferUnitsToAlliedBase(
          room.state,
          msg.unitIds,
          msg.targetBuildingId,
          slot.faction
        );
        if (!res.ok && res.reason) {
          sendWs(ws, { type: 'error', message: res.reason });
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(clientId);
      clients.delete(clientId);
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Randor 2D RTS listening on http://localhost:${PORT} (WS + Supabase: ${supabase ? 'configured via .env' : 'local fallback'})`
    );
  });
}

startServer();

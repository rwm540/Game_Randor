import { DEFAULT_CREST_ID, assignFactionCrests, isValidCrestId } from './crests';
import {
  BUILDING_BLUEPRINTS,
  UNIT_BLUEPRINTS,
  canAffordBuilding,
  canAffordUnitFull,
  computeRationEfficiency,
  deductBuildingCost,
  deductUnitFull,
  getSystemResourcePrices,
  getUnitDollarCost,
} from './economy';
import {
  generateFactionLayouts,
  generateProceduralTerrain,
  generateRandomMapSeed,
} from './terrain';
import {
  AiBuildPlan,
  AiBuildStyle,
  AiDoctrine,
  Building,
  BuildingKind,
  CrestId,
  DifficultyLevel,
  DiplomacyOfferTerms,
  DiplomaticPact,
  EnemyCastleStatus,
  EnemyFaction,
  Faction,
  FactionBaseLayout,
  GameMode,
  PactKind,
  Particle,
  Projectile,
  ResourceNodeKind,
  Resources,
  RtsMatchState,
  TensionPhase,
  Unit,
  UnitKind,
  UnitRole,
} from './types';

export const WORLD_WIDTH = 5200;
export const WORLD_HEIGHT = 3200;
export const BREATHING_PHASE_SECONDS = 0;
export const MIN_LIVE_ENEMIES = 3;
export const MAX_ENEMIES = 12;

export const ENEMY_FACTIONS: EnemyFaction[] = [
  'enemy_1',
  'enemy_2',
  'enemy_3',
  'enemy_4',
  'enemy_5',
  'enemy_6',
  'enemy_7',
  'enemy_8',
  'enemy_9',
  'enemy_10',
  'enemy_11',
  'enemy_12',
];

export const ALL_FACTIONS: Faction[] = ['player', ...ENEMY_FACTIONS];
export const AI_DOCTRINES: AiDoctrine[] = ['rush', 'turtle', 'boom', 'raider', 'diplomat'];
export const AI_BUILD_STYLES: AiBuildStyle[] = [
  'industrial_sprawl',
  'agri_ring',
  'forward_barracks',
  'fortress_cluster',
  'twin_outpost',
];

export interface FactionMetaEntry {
  labelFa: string;
  color: string;
  castleX: number;
  castleY: number;
  frontAngle: number;
  dirX: number;
  dirY: number;
  zoneBounds: { minX: number; maxX: number; minY: number; maxY: number };
}

export const FACTION_META: Record<Faction, FactionMetaEntry> = {
  player: {
    labelFa: 'شما',
    color: '#1D4ED8',
    castleX: 340,
    castleY: WORLD_HEIGHT - 340,
    frontAngle: -0.45,
    dirX: 1,
    dirY: -1,
    zoneBounds: { minX: 70, maxX: 2200, minY: 1600, maxY: WORLD_HEIGHT - 70 },
  },
  enemy_1: {
    labelFa: 'سرخ',
    color: '#B91C1C',
    castleX: 4700,
    castleY: 380,
    frontAngle: Math.PI - 0.45,
    dirX: -1,
    dirY: 1,
    zoneBounds: { minX: 3600, maxX: 5100, minY: 70, maxY: 1400 },
  },
  enemy_2: {
    labelFa: 'بنفش',
    color: '#7C3AED',
    castleX: 340,
    castleY: 360,
    frontAngle: 0.45,
    dirX: 1,
    dirY: 1,
    zoneBounds: { minX: 70, maxX: 1800, minY: 70, maxY: 1400 },
  },
  enemy_3: {
    labelFa: 'کهربایی',
    color: '#C2410C',
    castleX: 4700,
    castleY: WORLD_HEIGHT - 360,
    frontAngle: -Math.PI + 0.45,
    dirX: -1,
    dirY: -1,
    zoneBounds: { minX: 3600, maxX: 5100, minY: 1800, maxY: WORLD_HEIGHT - 70 },
  },
  enemy_4: {
    labelFa: 'سبز تیره',
    color: '#15803D',
    castleX: 2600,
    castleY: 340,
    frontAngle: Math.PI * 0.5,
    dirX: 0,
    dirY: 1,
    zoneBounds: { minX: 1500, maxX: 3600, minY: 70, maxY: 1200 },
  },
  enemy_5: {
    labelFa: 'زرشکی',
    color: '#9F1239',
    castleX: 4700,
    castleY: 1600,
    frontAngle: Math.PI,
    dirX: -1,
    dirY: 0,
    zoneBounds: { minX: 3600, maxX: 5100, minY: 900, maxY: 2300 },
  },
  enemy_6: {
    labelFa: 'فیروزه‌ای',
    color: '#0F766E',
    castleX: 1500,
    castleY: 380,
    frontAngle: 0.9,
    dirX: 1,
    dirY: 1,
    zoneBounds: { minX: 700, maxX: 2300, minY: 70, maxY: 1200 },
  },
  enemy_7: {
    labelFa: 'نیلی',
    color: '#4338CA',
    castleX: 3700,
    castleY: 380,
    frontAngle: 2.2,
    dirX: -1,
    dirY: 1,
    zoneBounds: { minX: 2900, maxX: 4500, minY: 70, maxY: 1200 },
  },
  enemy_8: {
    labelFa: 'نارنجی',
    color: '#D97706',
    castleX: 3200,
    castleY: 2700,
    frontAngle: -2.5,
    dirX: -1,
    dirY: -1,
    zoneBounds: { minX: 2400, maxX: 4000, minY: 1900, maxY: 3100 },
  },
  enemy_9: {
    labelFa: 'خاکستری',
    color: '#374151',
    castleX: 1400,
    castleY: 1200,
    frontAngle: 1.3,
    dirX: -1,
    dirY: 1,
    zoneBounds: { minX: 700, maxX: 2100, minY: 600, maxY: 1800 },
  },
  enemy_10: {
    labelFa: 'قهوه‌ای',
    color: '#78350F',
    castleX: 3800,
    castleY: 1500,
    frontAngle: Math.PI - 0.3,
    dirX: -1,
    dirY: 1,
    zoneBounds: { minX: 3000, maxX: 4600, minY: 900, maxY: 2200 },
  },
  enemy_11: {
    labelFa: 'سرمه‌ای',
    color: '#1E3A8A',
    castleX: 2600,
    castleY: 1100,
    frontAngle: Math.PI * 0.65,
    dirX: -1,
    dirY: 1,
    zoneBounds: { minX: 1800, maxX: 3400, minY: 500, maxY: 1700 },
  },
  enemy_12: {
    labelFa: 'ارغوانی',
    color: '#A21CAF',
    castleX: 4200,
    castleY: 2250,
    frontAngle: -2.8,
    dirX: -1,
    dirY: -1,
    zoneBounds: { minX: 3400, maxX: 5000, minY: 1500, maxY: 3000 },
  },
};

export interface SimEvent {
  type: 'rifle' | 'cannon' | 'hit' | 'explosion' | 'build' | 'train' | 'coin' | 'victory' | 'defeat';
  x: number;
  y: number;
}

export interface StepResult {
  events: SimEvent[];
}

export interface MatchCreateOptions {
  crestId?: CrestId;
  mapSeed?: number;
  difficulty?: DifficultyLevel;
  initialLiveDollars?: number;
  humanControlledFactions?: Faction[];
  controlledFaction?: Faction;
  roomCode?: string | null;
  factionNames?: Partial<Record<Faction, string>>;
  factionCrestOverrides?: Partial<Record<Faction, CrestId>>;
}

export function clampEnemyCount(count: number, min = 1, max = MAX_ENEMIES): number {
  const n = Math.floor(Number(count));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function rollRandomLiveEnemyCount(): number {
  return MIN_LIVE_ENEMIES + Math.floor(Math.random() * (MAX_ENEMIES - MIN_LIVE_ENEMIES + 1));
}

export function getArenaDimensions(enemyCount: number): { width: number; height: number } {
  if (enemyCount <= 4) return { width: 5200, height: 3200 };
  if (enemyCount <= 8) return { width: 6400, height: 3900 };
  return { width: 7600, height: 4600 };
}

export function computeTensionPhase(elapsedSeconds: number): {
  tensionPhase: TensionPhase;
  breathingRemainingSec: number;
} {
  if (elapsedSeconds < 75) {
    return { tensionPhase: 'skirmish', breathingRemainingSec: 0 };
  }
  if (elapsedSeconds < 140) {
    return { tensionPhase: 'intense', breathingRemainingSec: 0 };
  }
  return { tensionPhase: 'total_war', breathingRemainingSec: 0 };
}

function nextId(state: RtsMatchState, prefix: string): string {
  state.nextIdCounter += 1;
  return `${prefix}_${state.nextIdCounter}`;
}

function createSeededPrng(seed: number): () => number {
  let a = (seed >>> 0) || 1337;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function defaultResources(): Resources {
  return {
    water: 320,
    wheat: 320,
    wood: 380,
    stone: 320,
  };
}

function generateAiBuildPlan(
  rng: () => number,
  doctrine: AiDoctrine,
  frontAngle: number
): AiBuildPlan {
  const style = AI_BUILD_STYLES[Math.floor(rng() * AI_BUILD_STYLES.length)];
  const infantryPool: UnitKind[] = ['rifle_square', 'rifle_diamond', 'rifle_scout', 'rifle_elite'];
  const preferredInfantry =
    doctrine === 'raider' && rng() < 0.65
      ? 'rifle_scout'
      : doctrine === 'turtle' && rng() < 0.6
        ? 'rifle_elite'
        : infantryPool[Math.floor(rng() * infantryPool.length)];

  const targetFarms =
    style === 'agri_ring' || doctrine === 'boom'
      ? 3 + Math.floor(rng() * 3)
      : 2 + Math.floor(rng() * 2);
  const targetQuarries =
    style === 'industrial_sprawl' || doctrine === 'boom' || doctrine === 'turtle'
      ? 3 + Math.floor(rng() * 3)
      : 2 + Math.floor(rng() * 2);
  const targetBarracks =
    style === 'forward_barracks' || style === 'twin_outpost' || doctrine === 'rush'
      ? 3 + Math.floor(rng() * 2)
      : 2 + Math.floor(rng() * 2);
  const targetHouses = 2 + Math.floor(rng() * 4);
  const targetApartments = 1 + Math.floor(rng() * 3);

  const minStrikeUnits =
    doctrine === 'rush' || doctrine === 'raider'
      ? 3 + Math.floor(rng() * 2)
      : doctrine === 'turtle'
        ? 5 + Math.floor(rng() * 3)
        : 4 + Math.floor(rng() * 3);

  return {
    style,
    expansionAngle: frontAngle + (rng() - 0.5) * 1.45,
    targetFarms,
    targetQuarries,
    targetHouses,
    targetApartments,
    targetBarracks,
    preferredInfantry,
    minStrikeUnits,
    garrisonKeep: 2 + Math.floor(rng() * 3),
    tankTargetRatio: Number((0.14 + rng() * 0.22).toFixed(2)),
  };
}

function defaultStartingDollars(
  mode: GameMode,
  isHuman: boolean,
  initialLiveDollars?: number
): number {
  // Game dollars are never conjured out of thin air:
  // - In Demo mode everyone starts at $0 and must sell resources on the Market.
  // - In Live mode humans start only with their converted Polygon deposit; AIs start at $0 and sell resources on the Market.
  if (mode === 'live' && isHuman) {
    const safe = Number(initialLiveDollars);
    return Number.isFinite(safe) && safe >= 0 ? Math.round(safe * 100) / 100 : 0;
  }
  return 0;
}

export function generateDiplomacyTerms(
  mode: GameMode,
  rng: () => number
): DiplomacyOfferTerms {
  const mult = 0.75 + rng() * 0.75; // randomized per rival faction per match
  const peacePerMinRes: Resources = {
    water: Math.round(18 * mult),
    wheat: Math.round(18 * mult),
    wood: Math.round(16 * mult),
    stone: Math.round(14 * mult),
  };
  const allianceRes: Resources = {
    water: Math.round(240 * mult),
    wheat: Math.round(240 * mult),
    wood: Math.round(280 * mult),
    stone: Math.round(250 * mult),
  };
  if (mode === 'demo') {
    return {
      peaceCostPerMinResources: peacePerMinRes,
      peaceCostPerMinDollars: Math.round((2800 + rng() * 2400) / 100) * 100,
      allianceResources: allianceRes,
      allianceDollars: Math.round((35000 + rng() * 25000) / 500) * 500,
      acceptanceBias: Number((0.4 + rng() * 0.5).toFixed(2)),
    };
  }
  return {
    peaceCostPerMinResources: peacePerMinRes,
    peaceCostPerMinDollars: Number((3 + rng() * 4).toFixed(2)),
    allianceResources: allianceRes,
    allianceDollars: Number((45 + rng() * 45).toFixed(2)),
    acceptanceBias: Number((0.4 + rng() * 0.5).toFixed(2)),
  };
}

export function getFactionColor(faction: Faction): string {
  return FACTION_META[faction].color;
}

export function getFactionLayout(state: RtsMatchState, faction: Faction): FactionBaseLayout {
  return state.factionLayouts?.[faction] ?? FACTION_META[faction];
}

export function getActivePactBetween(
  state: RtsMatchState,
  f1: Faction,
  f2: Faction
): DiplomaticPact | undefined {
  if (f1 === f2) return undefined;
  return state.pacts.find(
    (p) =>
      ((p.factionA === f1 && p.factionB === f2) || (p.factionA === f2 && p.factionB === f1)) &&
      (p.kind === 'alliance_permanent' || p.remainingSeconds > 0)
  );
}

export function areFactionsHostile(state: RtsMatchState, f1: Faction, f2: Faction): boolean {
  if (f1 === f2) return false;
  return !getActivePactBetween(state, f1, f2);
}

export function getLivingCastlesCount(state: RtsMatchState): number {
  return state.buildings.filter((b) => b.kind === 'castle' && b.hp > 0).length;
}

export function canSignDiplomacy(state: RtsMatchState): { allowed: boolean; reason?: string } {
  if (getLivingCastlesCount(state) <= 2) {
    return {
      allowed: false,
      reason:
        'تنها ۲ فرمانده در بازی باقی مانده‌اند؛ تمامی پیمان‌ها فسخ شده و امکان عقد قرارداد جدید وجود ندارد.',
    };
  }
  return { allowed: true };
}

export function signDiplomacyPact(
  state: RtsMatchState,
  actorFaction: Faction,
  targetFaction: Faction,
  kind: PactKind,
  durationMinutes = 5
): { ok: boolean; reason?: string; pact?: DiplomaticPact } {
  if (actorFaction === targetFaction) {
    return { ok: false, reason: 'امکان عقد پیمان با خودتان وجود ندارد.' };
  }
  const diploCheck = canSignDiplomacy(state);
  if (!diploCheck.allowed) {
    return { ok: false, reason: diploCheck.reason };
  }
  const targetCastle = state.buildings.find(
    (b) => b.faction === targetFaction && b.kind === 'castle' && b.hp > 0
  );
  if (!targetCastle) {
    return { ok: false, reason: 'قلعه این جناح دیگر در نقشه وجود ندارد.' };
  }

  const clampedMinutes = Math.max(1, Math.min(10, Math.round(durationMinutes)));
  const terms: DiplomacyOfferTerms =
    targetFaction === 'player'
      ? {
          peaceCostPerMinResources: { water: 15, wheat: 15, wood: 15, stone: 12 },
          peaceCostPerMinDollars: state.mode === 'demo' ? 2500 : 4,
          allianceResources: { water: 220, wheat: 220, wood: 240, stone: 220 },
          allianceDollars: state.mode === 'demo' ? 35000 : 50,
          acceptanceBias: 0.7,
        }
      : state.diplomacyTerms[targetFaction];

  const reqRes: Resources =
    kind === 'peace_timed'
      ? {
          water: terms.peaceCostPerMinResources.water * clampedMinutes,
          wheat: terms.peaceCostPerMinResources.wheat * clampedMinutes,
          wood: terms.peaceCostPerMinResources.wood * clampedMinutes,
          stone: terms.peaceCostPerMinResources.stone * clampedMinutes,
        }
      : { ...terms.allianceResources };

  const reqDollars =
    kind === 'peace_timed'
      ? Math.round(terms.peaceCostPerMinDollars * clampedMinutes * 100) / 100
      : terms.allianceDollars;

  const actorRes = state.factionResources[actorFaction];
  const actorDollars = state.factionDollars[actorFaction] ?? 0;

  if (
    actorRes.water < reqRes.water ||
    actorRes.wheat < reqRes.wheat ||
    actorRes.wood < reqRes.wood ||
    actorRes.stone < reqRes.stone
  ) {
    return { ok: false, reason: 'منابع (آب، گندم، چوب یا سنگ) برای عقد این پیمان کافی نیست.' };
  }
  if (actorDollars < reqDollars) {
    return { ok: false, reason: 'دلار بازی کافی برای پرداخت غرامت پیمان ندارید.' };
  }

  actorRes.water -= reqRes.water;
  actorRes.wheat -= reqRes.wheat;
  actorRes.wood -= reqRes.wood;
  actorRes.stone -= reqRes.stone;
  state.factionDollars[actorFaction] = Math.round((actorDollars - reqDollars) * 100) / 100;

  // Recipient gains tribute so AI / multiplayer partner also has a real economic incentive
  const targetRes = state.factionResources[targetFaction];
  if (targetRes) {
    targetRes.water += Math.round(reqRes.water * 0.65);
    targetRes.wheat += Math.round(reqRes.wheat * 0.65);
    targetRes.wood += Math.round(reqRes.wood * 0.65);
    targetRes.stone += Math.round(reqRes.stone * 0.65);
  }
  state.factionDollars[targetFaction] =
    Math.round(((state.factionDollars[targetFaction] ?? 0) + reqDollars * 0.6) * 100) / 100;

  // Remove any prior pact between the pair
  state.pacts = state.pacts.filter(
    (p) =>
      !(
        (p.factionA === actorFaction && p.factionB === targetFaction) ||
        (p.factionA === targetFaction && p.factionB === actorFaction)
      )
  );

  const totalSeconds = kind === 'peace_timed' ? clampedMinutes * 60 : 0;
  const pact: DiplomaticPact = {
    id: nextId(state, 'pact'),
    factionA: actorFaction,
    factionB: targetFaction,
    kind,
    remainingSeconds: totalSeconds,
    totalSeconds,
    signedAtElapsed: state.stats.elapsedSeconds,
  };
  state.pacts.push(pact);

  const targetName = state.factionNames?.[targetFaction] ?? FACTION_META[targetFaction].labelFa;
  if (actorFaction === state.controlledFaction || targetFaction === state.controlledFaction) {
    state.lastEventMessage =
      kind === 'peace_timed'
        ? `پیمان صلح ${clampedMinutes} دقیقه‌ای با ${targetName} امضا شد.`
        : `پیمان هم‌پیمانی دائمی با ${targetName} برقرار شد!`;
    state.lastEventCounter += 1;
  }

  return { ok: true, pact };
}

export function breakDiplomacyPact(
  state: RtsMatchState,
  actorFaction: Faction,
  targetFaction: Faction
): { ok: boolean } {
  const before = state.pacts.length;
  state.pacts = state.pacts.filter(
    (p) =>
      !(
        (p.factionA === actorFaction && p.factionB === targetFaction) ||
        (p.factionA === targetFaction && p.factionB === actorFaction)
      )
  );
  if (state.pacts.length === before) return { ok: false };

  const targetName = state.factionNames?.[targetFaction] ?? FACTION_META[targetFaction].labelFa;
  if (actorFaction === state.controlledFaction || targetFaction === state.controlledFaction) {
    state.lastEventMessage = `پیمان با ${targetName} فسخ شد و نبرد از سر گرفته شد!`;
    state.lastEventCounter += 1;
  }
  return { ok: true };
}

export function tradeWithSystemMarket(
  state: RtsMatchState,
  faction: Faction,
  resource: ResourceNodeKind,
  side: 'buy' | 'sell',
  rawQuantity: number
): { ok: boolean; reason?: string; dollarsDelta: number } {
  const quantity = Math.max(10, Math.min(1000, Math.round(rawQuantity)));
  const prices = getSystemResourcePrices(state.mode, Math.floor(state.stats.elapsedSeconds / 15));
  const res = state.factionResources[faction];
  const dollars = state.factionDollars[faction] ?? 0;

  if (side === 'sell') {
    if (res[resource] < quantity) {
      return { ok: false, reason: 'موجودی این منبع برای فروش کافی نیست.', dollarsDelta: 0 };
    }
    const proceeds = Math.round(quantity * prices[resource].sellPerUnit * 100) / 100;
    res[resource] -= quantity;
    state.factionDollars[faction] = Math.round((dollars + proceeds) * 100) / 100;
    if (faction === state.controlledFaction) {
      state.lastEventMessage = `${quantity} واحد منبع به سیستم فروخته شد (+$${proceeds}).`;
      state.lastEventCounter += 1;
    }
    return { ok: true, dollarsDelta: proceeds };
  }

  const cost = Math.round(quantity * prices[resource].buyPerUnit * 100) / 100;
  if (dollars < cost) {
    return { ok: false, reason: 'دلار بازی کافی برای خرید از سیستم ندارید.', dollarsDelta: 0 };
  }
  state.factionDollars[faction] = Math.round((dollars - cost) * 100) / 100;
  res[resource] += quantity;
  if (faction === state.controlledFaction) {
    state.lastEventMessage = `${quantity} واحد منبع از سیستم خریداری شد (-$${cost}).`;
    state.lastEventCounter += 1;
  }
  return { ok: true, dollarsDelta: -cost };
}

export function createBuilding(
  state: RtsMatchState,
  kind: BuildingKind,
  faction: Faction,
  x: number,
  y: number,
  buildProgress = 1,
  dirOverride?: { dirX: number; dirY: number }
): Building {
  const bp = BUILDING_BLUEPRINTS[kind];
  const meta = dirOverride ?? getFactionLayout(state, faction);
  return {
    id: nextId(state, 'bld'),
    kind,
    faction,
    x,
    y,
    width: bp.width,
    height: bp.height,
    hp: bp.maxHp,
    maxHp: bp.maxHp,
    buildProgress,
    rallyX: Math.max(90, Math.min(state.worldWidth - 90, x + meta.dirX * 210)),
    rallyY: Math.max(90, Math.min(state.worldHeight - 90, y + meta.dirY * 130)),
    hitFlash: 0,
  };
}

export function createUnit(
  state: RtsMatchState,
  kind: UnitKind,
  faction: Faction,
  x: number,
  y: number,
  role: UnitRole = 'defender',
  frontAngleOverride?: number
): Unit {
  const bp = UNIT_BLUEPRINTS[kind];
  const angle = frontAngleOverride ?? getFactionLayout(state, faction).frontAngle;
  return {
    id: nextId(state, 'unt'),
    kind,
    faction,
    role,
    x,
    y,
    vx: 0,
    vy: 0,
    angle,
    turretAngle: angle,
    radius: bp.radius,
    hp: bp.maxHp,
    maxHp: bp.maxHp,
    damage: bp.damage,
    range: bp.range,
    fireCooldown: Math.random() * 0.25,
    fireRate: bp.fireRate,
    windupTimer: 0,
    windupDuration: kind === 'tank' ? 0.38 : 0.12,
    pendingTargetId: null,
    speed: bp.speed,
    targetX: x,
    targetY: y,
    hasMoveOrder: false,
    arcGroupId: null,
    hitFlash: 0,
    recoil: 0,
    koTimer: 0,
    koMaxTimer: 0,
    isDead: false,
  };
}

export function computePopCap(buildings: Building[], faction: Faction): number {
  let cap = 0;
  for (const b of buildings) {
    if (b.faction === faction && b.hp > 0 && b.buildProgress >= 1) {
      cap += BUILDING_BLUEPRINTS[b.kind].popBonus;
    }
  }
  return Math.max(8, cap);
}

export function countFactionUnits(units: Unit[], faction: Faction): number {
  let count = 0;
  for (const u of units) {
    if (u.faction === faction && !u.isDead) count += 1;
  }
  return count;
}

function buildEnemyCastleStatuses(
  buildings: Building[],
  activeEnemies: EnemyFaction[],
  factionCrests: Record<Faction, CrestId>,
  aiDoctrines: Record<EnemyFaction, AiDoctrine>,
  humanControlledFactions: Faction[],
  factionNames?: Partial<Record<Faction, string>>
): EnemyCastleStatus[] {
  return activeEnemies.map((faction) => {
    const castle = buildings.find((b) => b.faction === faction && b.kind === 'castle' && b.hp > 0);
    return {
      faction,
      labelFa: factionNames?.[faction] || FACTION_META[faction].labelFa,
      color: FACTION_META[faction].color,
      crestId: factionCrests[faction] ?? 'crest1',
      doctrine: aiDoctrines[faction] ?? 'rush',
      hp: Math.max(0, Math.round(castle?.hp ?? 0)),
      maxHp: castle?.maxHp ?? BUILDING_BLUEPRINTS.castle.maxHp,
      isHuman: humanControlledFactions.includes(faction),
    };
  });
}

function spawnBaseForFaction(
  state: RtsMatchState,
  faction: Faction,
  placement: FactionBaseLayout
): Building {
  const cx = placement.castleX;
  const cy = placement.castleY;
  const dx = placement.dirX;
  const dy = placement.dirY;

  const castle = createBuilding(state, 'castle', faction, cx, cy, 1, placement);
  const house1 = createBuilding(state, 'house', faction, cx + dx * 165, cy - dy * 88, 1, placement);
  const apt1 = createBuilding(state, 'apartment', faction, cx + dx * 60, cy + dy * 175, 1, placement);
  const barracks = createBuilding(state, 'barracks', faction, cx + dx * 270, cy + dy * 140, 1, placement);
  const farm = createBuilding(state, 'farm', faction, cx - dx * 70, cy + dy * 160, 1, placement);

  state.buildings.push(castle, house1, apt1, barracks, farm);

  const fx = Math.max(140, Math.min(state.worldWidth - 140, cx + dx * 390));
  const fy = Math.max(140, Math.min(state.worldHeight - 140, cy + dy * 230));
  const u1 = createUnit(state, 'rifle_square', faction, fx - 25, fy - 65, 'defender', placement.frontAngle);
  const u2 = createUnit(state, 'rifle_square', faction, fx + 15, fy - 20, 'defender', placement.frontAngle);
  const u3 = createUnit(state, 'rifle_diamond', faction, fx + 25, fy + 28, 'skirmisher', placement.frontAngle);
  const u4 = createUnit(state, 'rifle_scout', faction, fx - 10, fy + 72, 'flanker', placement.frontAngle);
  const u5 = createUnit(state, 'tank', faction, fx - dx * 45, fy + 5, 'spearhead', placement.frontAngle);
  state.units.push(u1, u2, u3, u4, u5);

  state.tacticalArcs.push({
    id: nextId(state, 'arc'),
    faction,
    cx: fx,
    cy: fy,
    facingAngle: placement.frontAngle,
    radius: 120,
    cohesionPct: 100,
    ttl: 9999,
  });

  return barracks;
}

export function createInitialMatchState(
  phase: 'title' | 'playing' = 'playing',
  mode: GameMode = 'demo',
  demoPlayerName = 'فرمانده',
  requestedEnemyCount?: number,
  options?: MatchCreateOptions
): RtsMatchState {
  const enemyCount =
    mode === 'live'
      ? requestedEnemyCount !== undefined
        ? clampEnemyCount(requestedEnemyCount, MIN_LIVE_ENEMIES, MAX_ENEMIES)
        : rollRandomLiveEnemyCount()
      : clampEnemyCount(requestedEnemyCount ?? 3, 1, MAX_ENEMIES);

  const activeEnemyFactions = ENEMY_FACTIONS.slice(0, enemyCount);
  const { width: worldWidth, height: worldHeight } = getArenaDimensions(enemyCount);
  const terrainSeed = options?.mapSeed ?? generateRandomMapSeed();
  const rng = createSeededPrng(terrainSeed ^ 0x51f239);
  // Fixed hard competitive rule across both Demo and Live modes (no difficulty selector)
  const difficulty: DifficultyLevel = 'hard';
  const playerCrestId: CrestId =
    options?.crestId && isValidCrestId(options.crestId) ? options.crestId : DEFAULT_CREST_ID;

  const humanControlledFactions: Faction[] =
    options?.humanControlledFactions && options.humanControlledFactions.length > 0
      ? options.humanControlledFactions
      : ['player'];
  const controlledFaction: Faction = options?.controlledFaction ?? 'player';

  const factionCrests = assignFactionCrests(playerCrestId, activeEnemyFactions);
  if (options?.factionCrestOverrides) {
    for (const [fac, cid] of Object.entries(options.factionCrestOverrides)) {
      if (cid && isValidCrestId(cid)) {
        factionCrests[fac as Faction] = cid;
      }
    }
  }

  const factionLayouts = generateFactionLayouts(terrainSeed, activeEnemyFactions, worldWidth, worldHeight);

  const baseCenters: Array<{ x: number; y: number }> = [
    { x: factionLayouts.player.castleX, y: factionLayouts.player.castleY },
    ...activeEnemyFactions.map((ef) => ({
      x: factionLayouts[ef].castleX,
      y: factionLayouts[ef].castleY,
    })),
  ];

  const terrain = generateProceduralTerrain({
    seed: terrainSeed,
    worldW: worldWidth,
    worldH: worldHeight,
    enemyCount,
    baseCenters,
  });

  const factionResources = {} as Record<Faction, Resources>;
  const factionDollars = {} as Record<Faction, number>;
  const factionPopCap = {} as Record<Faction, number>;
  const factionRationEfficiency = {} as Record<Faction, number>;
  const aiTickTimers = {} as Record<EnemyFaction, number>;
  const aiWaveCounts = {} as Record<EnemyFaction, number>;
  const aiDiscoveredFactions = {} as Record<EnemyFaction, Faction[]>;
  const aiSearchSectors = {} as Record<EnemyFaction, number>;
  const aiDoctrines = {} as Record<EnemyFaction, AiDoctrine>;
  const aiBuildPlans = {} as Record<EnemyFaction, AiBuildPlan>;
  const diplomacyTerms = {} as Record<EnemyFaction, DiplomacyOfferTerms>;

  factionResources.player = defaultResources();
  factionDollars.player = defaultStartingDollars(mode, true, options?.initialLiveDollars);
  factionPopCap.player = 20;
  factionRationEfficiency.player = 1;

  for (let i = 0; i < ENEMY_FACTIONS.length; i++) {
    const ef = ENEMY_FACTIONS[i];
    const isHuman = humanControlledFactions.includes(ef);
    const doctrine = AI_DOCTRINES[Math.floor(rng() * AI_DOCTRINES.length)];
    aiDoctrines[ef] = doctrine;
    const fLayout = factionLayouts[ef] ?? FACTION_META[ef];
    aiBuildPlans[ef] = generateAiBuildPlan(rng, doctrine, fLayout.frontAngle);
    factionResources[ef] = defaultResources();
    factionDollars[ef] = defaultStartingDollars(mode, isHuman, options?.initialLiveDollars);
    factionPopCap[ef] = 20;
    factionRationEfficiency[ef] = 1;
    aiTickTimers[ef] = 0.8 + rng() * 1.4;
    aiWaveCounts[ef] = 0;
    aiDiscoveredFactions[ef] = [];
    aiSearchSectors[ef] = Math.floor(rng() * 12);
    diplomacyTerms[ef] = generateDiplomacyTerms(mode, rng);
  }

  const factionNames: Partial<Record<Faction, string>> = {
    player: demoPlayerName,
    ...(options?.factionNames ?? {}),
  };

  const state: RtsMatchState = {
    worldWidth,
    worldHeight,
    terrainSeed,
    biome: terrain.palette.biome,
    biomeLabelFa: terrain.palette.labelFa,
    difficulty,
    mode,
    demoPlayerName,
    playerCrestId,
    factionCrests,
    factionLayouts,
    phase,
    outcome: 'none',
    activeEnemyFactions,
    humanControlledFactions,
    controlledFaction,
    roomCode: options?.roomCode ?? null,
    factionNames,
    factionResources,
    factionDollars,
    factionPopCap,
    factionRationEfficiency,
    aiDoctrines,
    pacts: [],
    diplomacyTerms,
    buildings: [],
    units: [],
    trees: terrain.trees,
    rivers: terrain.rivers,
    hills: terrain.hills,
    resourceNodes: terrain.resourceNodes,
    projectiles: [],
    tacticalArcs: [],
    trainingQueue: [],
    selectedUnitIds: [],
    selectedBuildingId: null,
    activeBuildMode: null,
    deployBatchSize: 3,
    hitstopTimer: 0,
    cameraShake: 0,
    pendingLiveCoinsToCredit: 0,
    aiTickTimers,
    aiWaveCounts,
    aiDiscoveredFactions,
    aiSearchSectors,
    aiBuildPlans,
    stats: {
      elapsedSeconds: 0,
      unitsTrained: 0,
      enemyUnitsDefeated: 0,
      buildingsConstructed: 0,
      coinsSpent: 0,
      liveCoinsEarned: 0,
      playerCastleHp: BUILDING_BLUEPRINTS.castle.maxHp,
      enemyCount,
      enemyCastlesAlive: enemyCount,
      enemyCastles: [],
      tensionPhase: 'skirmish',
      breathingRemainingSec: 0,
    },
    nextIdCounter: 100,
    lastEventMessage:
      mode === 'live'
        ? `نبرد لایو رندور (${terrain.palette.labelFa}) با ${enemyCount} قلعه رقیب آغاز شد! اقتصاد بسازید و منابع را در بازار بفروشید.`
        : `رندور · اقلیم ${terrain.palette.labelFa} · اقتصاد خود را توسعه دهید و برای دریافت دلار، منابع را در بازار بفروشید!`,
    lastEventCounter: 0,
  };

  const playerBarracks = spawnBaseForFaction(state, 'player', factionLayouts.player);

  for (const enemy of activeEnemyFactions) {
    const b = spawnBaseForFaction(state, enemy, factionLayouts[enemy]);
    if (controlledFaction === enemy) {
      state.selectedBuildingId = b.id;
    }
  }

  state.factionPopCap.player = computePopCap(state.buildings, 'player');
  for (const ef of activeEnemyFactions) {
    state.factionPopCap[ef] = computePopCap(state.buildings, ef);
  }

  state.stats.enemyCastles = buildEnemyCastleStatuses(
    state.buildings,
    activeEnemyFactions,
    factionCrests,
    aiDoctrines,
    humanControlledFactions,
    factionNames
  );
  state.stats.enemyCastlesAlive = state.stats.enemyCastles.filter((c) => c.hp > 0).length;
  if (!state.selectedBuildingId) {
    state.selectedBuildingId = playerBarracks.id;
  }
  return state;
}

export function isValidBuildLocation(
  state: RtsMatchState,
  kind: BuildingKind,
  faction: Faction,
  x: number,
  y: number
): boolean {
  const bp = BUILDING_BLUEPRINTS[kind];
  const margin = 72;
  if (x < margin || x > state.worldWidth - margin || y < margin || y > state.worldHeight - margin) {
    return false;
  }

  const layout = getFactionLayout(state, faction);
  const bounds = layout.zoneBounds;

  // Both human and AI factions can expand smoothly inside their zone OR within 540px of any living friendly building
  const inHomeTerritory =
    x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY;
  const nearFriendly = state.buildings.some(
    (b) => b.faction === faction && b.hp > 0 && Math.hypot(b.x - x, b.y - y) <= 540
  );
  if (!inHomeTerritory && !nearFriendly) return false;

  for (const n of state.resourceNodes) {
    if (n.remaining <= 0) continue;
    if (Math.hypot(n.x - x, n.y - y) < n.radius + 26) {
      return false;
    }
  }

  for (const b of state.buildings) {
    if (b.hp <= 0) continue;
    const minDx = (b.width + bp.width) * 0.56;
    const minDy = (b.height + bp.height) * 0.56;
    if (Math.abs(b.x - x) < minDx && Math.abs(b.y - y) < minDy) {
      return false;
    }
  }
  return true;
}

export function placeBuilding(
  state: RtsMatchState,
  kind: BuildingKind,
  faction: Faction,
  x: number,
  y: number
): { ok: boolean; reason?: string; building?: Building } {
  if (kind === 'castle') return { ok: false, reason: 'قلعه فقط یک بار ساخته می‌شود.' };
  const resources = state.factionResources[faction];
  if (!canAffordBuilding(resources, kind)) {
    return { ok: false, reason: 'چوب یا سنگ کافی برای ساخت‌وساز ندارید.' };
  }
  if (!isValidBuildLocation(state, kind, faction, x, y)) {
    return { ok: false, reason: 'این موقعیت خارج از قلمرو یا کنار ساختمان دیگر است.' };
  }
  state.factionResources[faction] = deductBuildingCost(resources, kind);

  const bp = BUILDING_BLUEPRINTS[kind];
  if (state.trees?.length) {
    state.trees = state.trees.filter(
      (t) => Math.hypot(t.x - x, t.y - y) > Math.max(bp.width, bp.height) * 0.58
    );
  }

  if (faction === state.controlledFaction) {
    state.stats.buildingsConstructed += 1;
    state.lastEventMessage = `${BUILDING_BLUEPRINTS[kind].labelFa} ساخته شد.`;
    state.lastEventCounter += 1;
    state.activeBuildMode = null;
  }

  const layout = getFactionLayout(state, faction);
  const building = createBuilding(state, kind, faction, x, y, 0.28, layout);
  state.buildings.push(building);
  if (faction === state.controlledFaction && kind === 'barracks') {
    state.selectedBuildingId = building.id;
  }
  return { ok: true, building };
}

export function queueUnitTraining(
  state: RtsMatchState,
  kind: UnitKind,
  faction: Faction,
  count = 1,
  targetBarracksId?: string | null
): { ok: boolean; queued: number; reason?: string; barracksId?: string } {
  const factionBarracks = state.buildings.filter(
    (b) => b.faction === faction && b.kind === 'barracks' && b.hp > 0
  );
  if (factionBarracks.length === 0) {
    return { ok: false, queued: 0, reason: 'ابتدا یک پادگان فعال بسازید.' };
  }

  const candidateId =
    targetBarracksId !== undefined
      ? targetBarracksId
      : faction === state.controlledFaction
        ? state.selectedBuildingId
        : null;

  let barracks: Building | undefined;
  if (candidateId) {
    const explicit = factionBarracks.find((b) => b.id === candidateId);
    if (explicit) {
      if (explicit.buildProgress < 1) {
        return {
          ok: false,
          queued: 0,
          reason: 'پادگان انتخاب‌شده هنوز در حال تکمیل ساخت است؛ چند لحظه صبر کنید.',
        };
      }
      barracks = explicit;
    }
  }

  if (!barracks) {
    const readyBarracks = factionBarracks.filter((b) => b.buildProgress >= 1);
    if (readyBarracks.length === 0) {
      return { ok: false, queued: 0, reason: 'پادگان در حال ساخت است؛ چند لحظه صبر کنید.' };
    }
    if (readyBarracks.length === 1 || faction === state.controlledFaction) {
      barracks = readyBarracks[0];
    } else {
      // Distribute AI orders across multiple ready barracks by shortest queue
      barracks = [...readyBarracks].sort((a, b) => {
        const qa = state.trainingQueue.filter((q) => q.barracksId === a.id).length;
        const qb = state.trainingQueue.filter((q) => q.barracksId === b.id).length;
        return qa - qb;
      })[0];
    }
  }

  if (faction === state.controlledFaction) {
    state.selectedBuildingId = barracks.id;
  }

  const popCap = computePopCap(state.buildings, faction);
  const pendingForFaction = state.trainingQueue.filter((q) => q.faction === faction).length;
  const activeUnits = countFactionUnits(state.units, faction);

  let queued = 0;
  for (let i = 0; i < count; i++) {
    if (activeUnits + pendingForFaction + queued >= popCap) {
      return {
        ok: queued > 0,
        queued,
        barracksId: barracks.id,
        reason: queued > 0 ? undefined : 'ظرفیت جمعیت پر است؛ خانه یا برج بسازید.',
      };
    }
    const res = state.factionResources[faction];
    const dollars = state.factionDollars[faction] ?? 0;
    if (!canAffordUnitFull(res, dollars, kind, state.mode)) {
      const unitUsd = getUnitDollarCost(kind, state.mode);
      return {
        ok: queued > 0,
        queued,
        barracksId: barracks.id,
        reason:
          queued > 0
            ? undefined
            : dollars < unitUsd
              ? `دلار بازی کافی نیست (هزینه این نیرو: $${unitUsd.toLocaleString('en-US')}). از بازار منابع بفروشید!`
              : 'منابع آب، گندم، چوب یا سنگ کافی نیست.',
      };
    }
    const deducted = deductUnitFull(res, dollars, kind, state.mode);
    state.factionResources[faction] = deducted.resources;
    state.factionDollars[faction] = deducted.dollars;

    const bp = UNIT_BLUEPRINTS[kind];
    state.trainingQueue.push({
      id: nextId(state, 'trn'),
      unitKind: kind,
      faction,
      barracksId: barracks.id,
      remainingTime: bp.trainTime,
      totalTime: bp.trainTime,
    });
    queued += 1;
  }

  if (queued > 0 && faction === state.controlledFaction) {
    const barracksIdx = factionBarracks.findIndex((b) => b.id === barracks.id) + 1;
    state.lastEventMessage = `${queued} ${UNIT_BLUEPRINTS[kind].labelFa} در صف پادگان #${Math.max(1, barracksIdx)} قرار گرفت.`;
    state.lastEventCounter += 1;
  }
  return { ok: true, queued, barracksId: barracks.id };
}

export function findFriendlyUnitAt(
  state: RtsMatchState,
  wx: number,
  wy: number,
  faction: Faction = state.controlledFaction,
  extraRadius = 10
): Unit | null {
  let bestUnit: Unit | null = null;
  let bestDist = Infinity;
  for (const u of state.units) {
    if (u.faction !== faction || u.isDead) continue;
    const hitRadius = Math.max(u.radius + extraRadius, 20);
    const d = Math.hypot(u.x - wx, u.y - wy);
    if (d <= hitRadius && d < bestDist) {
      bestDist = d;
      bestUnit = u;
    }
  }
  return bestUnit;
}

export function selectUnitsInWorldRect(
  state: RtsMatchState,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  faction: Faction = state.controlledFaction
): string[] {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  return state.units
    .filter(
      (u) =>
        u.faction === faction &&
        !u.isDead &&
        u.x >= minX &&
        u.x <= maxX &&
        u.y >= minY &&
        u.y <= maxY
    )
    .map((u) => u.id);
}

export function clearUnitSelection(state: RtsMatchState): boolean {
  if (state.selectedUnitIds.length === 0) return false;
  state.selectedUnitIds = [];
  return true;
}

export function issueMoveArcCommand(
  state: RtsMatchState,
  unitIds: string[],
  destX: number,
  destY: number,
  faction: Faction = 'player'
): void {
  const movingUnits = state.units.filter(
    (u) => unitIds.includes(u.id) && u.faction === faction && !u.isDead
  );
  if (movingUnits.length === 0) return;

  let avgX = 0;
  let avgY = 0;
  for (const u of movingUnits) {
    avgX += u.x;
    avgY += u.y;
  }
  avgX /= movingUnits.length;
  avgY /= movingUnits.length;

  const dx = destX - avgX;
  const dy = destY - avgY;
  const facingAngle =
    Math.hypot(dx, dy) > 12 ? Math.atan2(dy, dx) : getFactionLayout(state, faction).frontAngle;

  const arcRadius = Math.max(70, Math.min(200, 55 + movingUnits.length * 14));
  const arcId = nextId(state, 'arc');
  const cohesionPct = Math.round(state.factionRationEfficiency[faction] * 100);

  const existingFactionArcs = state.tacticalArcs.filter((a) => a.faction === faction);
  if (existingFactionArcs.length >= 3) {
    const oldest = existingFactionArcs[0];
    state.tacticalArcs = state.tacticalArcs.filter((a) => a.id !== oldest.id);
  }

  state.tacticalArcs.push({
    id: arcId,
    faction,
    cx: destX,
    cy: destY,
    facingAngle,
    radius: arcRadius,
    cohesionPct,
    ttl: 18,
  });

  const spread = Math.min(Math.PI * 0.72, 0.32 + movingUnits.length * 0.14);
  movingUnits.forEach((u, idx) => {
    const t = movingUnits.length === 1 ? 0 : idx / (movingUnits.length - 1) - 0.5;
    const theta = facingAngle + t * spread;
    const rOffset = u.kind === 'tank' ? -28 : 0;
    const px = Math.max(40, Math.min(state.worldWidth - 40, destX + Math.cos(theta) * (arcRadius * 0.42 + rOffset)));
    const py = Math.max(40, Math.min(state.worldHeight - 40, destY + Math.sin(theta) * (arcRadius * 0.65)));
    u.targetX = px;
    u.targetY = py;
    u.hasMoveOrder = true;
    u.arcGroupId = arcId;
  });
}

export function deployCoinSupplyDrop(
  state: RtsMatchState,
  packId: 'rations' | 'materials' | 'tank_squad',
  coinCost: number,
  faction: Faction = state.controlledFaction
): void {
  state.stats.coinsSpent += coinCost;
  const pRes = state.factionResources[faction];
  if (packId === 'rations') {
    pRes.water += 160;
    pRes.wheat += 160;
    state.lastEventMessage = 'تدارکات اضطراری آب و گندم (+۱۶۰) به انبار رسید.';
  } else if (packId === 'materials') {
    pRes.wood += 140;
    pRes.stone += 140;
    state.lastEventMessage = 'محموله چوب و سنگ (+۱۴۰) تخلیه شد.';
  } else {
    const selectedOwnBarracks =
      faction === state.controlledFaction && state.selectedBuildingId
        ? state.buildings.find(
            (b) => b.id === state.selectedBuildingId && b.faction === faction && b.kind === 'barracks' && b.hp > 0
          )
        : undefined;
    const pBarracks =
      selectedOwnBarracks ||
      state.buildings.find((b) => b.faction === faction && b.kind === 'barracks' && b.hp > 0) ||
      state.buildings.find((b) => b.faction === faction && b.kind === 'castle' && b.hp > 0);
    const layout = getFactionLayout(state, faction);
    const sx = Math.max(120, Math.min(state.worldWidth - 120, (pBarracks?.x ?? layout.castleX) + layout.dirX * 115));
    const sy = Math.max(120, Math.min(state.worldHeight - 120, (pBarracks?.y ?? layout.castleY) + layout.dirY * 65));
    state.units.push(
      createUnit(state, 'tank', faction, sx, sy, 'spearhead', layout.frontAngle),
      createUnit(state, 'rifle_elite', faction, sx + 30, sy - 42, 'skirmisher', layout.frontAngle),
      createUnit(state, 'rifle_elite', faction, sx + 30, sy + 42, 'skirmisher', layout.frontAngle)
    );
    state.lastEventMessage = 'اسکادران ویژه تانک و گارد آبی به خط مقدم پیوست!';
  }
  state.lastEventCounter += 1;
}

function updateResourceEconomy(state: RtsMatchState, dt: number): void {
  const activeFactions: Faction[] = ['player', ...state.activeEnemyFactions];

  for (const faction of activeFactions) {
    const castleAlive = state.buildings.some(
      (b) => b.faction === faction && b.kind === 'castle' && b.hp > 0
    );
    if (!castleAlive) continue;

    const res = state.factionResources[faction];
    const fBuildings = state.buildings.filter(
      (b) => b.faction === faction && b.hp > 0 && b.buildProgress >= 1
    );
    const fUnits = countFactionUnits(state.units, faction);

    let dWater = 0;
    let dWheat = 0;
    let dWood = 0;
    let dStone = 0;

    for (const b of fBuildings) {
      const bp = BUILDING_BLUEPRINTS[b.kind];
      // Fair unified economy rules for both human and AI factions (no AI passive cheats)
      let mult = 1.0;
      if (b.kind === 'farm' || b.kind === 'quarry') {
        const nearNode = state.resourceNodes.some(
          (n) =>
            n.remaining > 0 &&
            Math.hypot(n.x - b.x, n.y - b.y) < 220 &&
            ((b.kind === 'farm' && (n.kind === 'water' || n.kind === 'wheat')) ||
              (b.kind === 'quarry' && (n.kind === 'wood' || n.kind === 'stone')))
        );
        const nearTree =
          b.kind === 'quarry' &&
          state.trees?.some((t) => Math.hypot(t.x - b.x, t.y - b.y) < 180);
        if (nearNode || nearTree) mult *= 1.65;
      }
      dWater += bp.waterPerSec * mult;
      dWheat += bp.wheatPerSec * mult;
      dWood += bp.woodPerSec * mult;
      dStone += bp.stonePerSec * mult;
    }

    for (const u of state.units) {
      if (u.faction !== faction || u.isDead) continue;
      let harvested = false;
      for (const n of state.resourceNodes) {
        if (n.remaining <= 0) continue;
        if (Math.hypot(u.x - n.x, u.y - n.y) < n.radius + 80) {
          const harvest = 1.15 * dt;
          n.remaining = Math.max(0, n.remaining - harvest);
          res[n.kind] += harvest;
          harvested = true;
          break;
        }
      }
      if (!harvested && state.trees?.length) {
        for (const t of state.trees) {
          if (Math.hypot(u.x - t.x, u.y - t.y) < t.radius + 55) {
            res.wood += 0.45 * dt;
            break;
          }
        }
      }
    }

    const foodUpkeep = fUnits * 0.2;
    res.water = Math.max(0, res.water + (dWater - foodUpkeep) * dt);
    res.wheat = Math.max(0, res.wheat + (dWheat - foodUpkeep) * dt);
    res.wood += dWood * dt;
    res.stone += dStone * dt;
    // Never passively mint dollars; dollars only come from Market resource sales.

    state.factionRationEfficiency[faction] = computeRationEfficiency(res, fUnits);
    state.factionPopCap[faction] = computePopCap(state.buildings, faction);
  }
}

const AI_RECON_VISION_RADIUS = 920;

function registerFactionContact(
  state: RtsMatchState,
  observerFaction: Faction,
  seenFaction: Faction
): void {
  if (observerFaction === seenFaction || observerFaction === 'player') return;
  if (state.humanControlledFactions.includes(observerFaction)) return;
  const ef = observerFaction as EnemyFaction;
  if (!state.aiDiscoveredFactions) {
    state.aiDiscoveredFactions = {} as Record<EnemyFaction, Faction[]>;
  }
  const list = state.aiDiscoveredFactions[ef] ?? [];
  if (!list.includes(seenFaction)) {
    state.aiDiscoveredFactions[ef] = [...list, seenFaction];
  }
}

function refreshAiDiscoveredFactions(state: RtsMatchState, faction: EnemyFaction): Faction[] {
  if (!state.aiDiscoveredFactions) {
    state.aiDiscoveredFactions = {} as Record<EnemyFaction, Faction[]>;
  }
  const current = state.aiDiscoveredFactions[faction] ?? [];
  const livingCastles = new Set(
    state.buildings.filter((b) => b.kind === 'castle' && b.hp > 0).map((b) => b.faction)
  );
  const discovered = new Set<Faction>(current.filter((f) => livingCastles.has(f)));

  const observers: Array<{ x: number; y: number }> = [
    ...state.units.filter((u) => u.faction === faction && !u.isDead).map((u) => ({ x: u.x, y: u.y })),
    ...state.buildings.filter((b) => b.faction === faction && b.hp > 0).map((b) => ({ x: b.x, y: b.y })),
  ];

  for (const obs of observers) {
    for (const u of state.units) {
      if (u.isDead || discovered.has(u.faction) || !areFactionsHostile(state, faction, u.faction)) continue;
      if (Math.hypot(u.x - obs.x, u.y - obs.y) <= AI_RECON_VISION_RADIUS) {
        discovered.add(u.faction);
      }
    }
    for (const b of state.buildings) {
      if (b.hp <= 0 || discovered.has(b.faction) || !areFactionsHostile(state, faction, b.faction)) continue;
      if (Math.hypot(b.x - obs.x, b.y - obs.y) <= AI_RECON_VISION_RADIUS) {
        discovered.add(b.faction);
      }
    }
  }

  const result = Array.from(discovered);
  state.aiDiscoveredFactions[faction] = result;
  return result;
}

function pickSearchWaypoint(
  state: RtsMatchState,
  faction: EnemyFaction,
  castle: Building
): { x: number; y: number } {
  if (!state.aiSearchSectors) {
    state.aiSearchSectors = {} as Record<EnemyFaction, number>;
  }
  const sectorIdx = ((state.aiSearchSectors[faction] ?? 0) + 1) % 12;
  state.aiSearchSectors[faction] = sectorIdx;

  // Sweep sectors across the 4x3 grid + resource groves + river bridges (zero player-seeking bias)
  const roll = Math.random();
  if (roll < 0.36 && state.resourceNodes.length > 0) {
    const candidates = state.resourceNodes.filter(
      (n) => n.remaining > 0 && Math.hypot(n.x - castle.x, n.y - castle.y) > 450
    );
    if (candidates.length > 0) {
      const node = candidates[Math.floor(Math.random() * candidates.length)];
      return {
        x: Math.max(160, Math.min(state.worldWidth - 160, node.x + (Math.random() - 0.5) * 180)),
        y: Math.max(160, Math.min(state.worldHeight - 160, node.y + (Math.random() - 0.5) * 180)),
      };
    }
  }

  if (roll < 0.56 && state.rivers.length > 0) {
    const allBridges = state.rivers.flatMap((r) => r.bridges);
    if (allBridges.length > 0) {
      const br = allBridges[Math.floor(Math.random() * allBridges.length)];
      return {
        x: Math.max(160, Math.min(state.worldWidth - 160, br.x + (Math.random() - 0.5) * 200)),
        y: Math.max(160, Math.min(state.worldHeight - 160, br.y + (Math.random() - 0.5) * 200)),
      };
    }
  }

  const col = sectorIdx % 4;
  const row = Math.floor(sectorIdx / 4);
  const sectorW = (state.worldWidth - 400) / 4;
  const sectorH = (state.worldHeight - 400) / 3;
  const sx = 200 + (col + 0.25 + Math.random() * 0.5) * sectorW;
  const sy = 200 + (row + 0.25 + Math.random() * 0.5) * sectorH;
  return {
    x: Math.max(160, Math.min(state.worldWidth - 160, sx)),
    y: Math.max(160, Math.min(state.worldHeight - 160, sy)),
  };
}

function scoreTargetFaction(
  state: RtsMatchState,
  attacker: EnemyFaction,
  attackerCastle: Building,
  targetCastle: Building
): number {
  const dist = Math.hypot(targetCastle.x - attackerCastle.x, targetCastle.y - attackerCastle.y);
  // Spatial distance dominates completely so enemies clash with nearby neighbors instead of crossing the map toward the player
  const proximityScore = Math.max(0, 8200 - dist) * 1.45;
  const damageBonus = (1 - targetCastle.hp / targetCastle.maxHp) * 420;
  const doctrine = state.aiDoctrines[attacker] ?? 'rush';
  const docJitter = doctrine === 'raider' ? 320 : 220;
  return proximityScore + damageBonus + Math.random() * docJitter;
}

function tryPlaceAiBuilding(
  state: RtsMatchState,
  faction: EnemyFaction,
  kind: BuildingKind,
  castle: Building,
  plan: AiBuildPlan
): boolean {
  const res = state.factionResources[faction];
  if (!canAffordBuilding(res, kind)) return false;

  const friendlyBuildings = state.buildings.filter((b) => b.faction === faction && b.hp > 0);
  const nearestFriendlyDist = (px: number, py: number): number => {
    let best = Infinity;
    for (const fb of friendlyBuildings) {
      const d = Math.hypot(fb.x - px, fb.y - py);
      if (d < best) best = d;
    }
    return best;
  };

  // 1. Resource-synergistic placement for Quarry & Farm near matching natural nodes
  if (kind === 'quarry' || kind === 'farm') {
    const wantedKinds: ResourceNodeKind[] = kind === 'quarry' ? ['wood', 'stone'] : ['water', 'wheat'];
    const matchingNodes = state.resourceNodes
      .filter((n) => n.remaining > 0 && wantedKinds.includes(n.kind))
      .map((n) => ({
        node: n,
        dist: nearestFriendlyDist(n.x, n.y),
        crowding: friendlyBuildings.filter(
          (fb) => fb.kind === kind && Math.hypot(fb.x - n.x, fb.y - n.y) < 220
        ).length,
      }))
      .filter((item) => item.dist <= 1350 && item.crowding < 2)
      .sort((a, b) => a.crowding - b.crowding || a.dist - b.dist);

    for (const candidate of matchingNodes.slice(0, 4)) {
      const n = candidate.node;
      const baseAngle = Math.atan2(castle.y - n.y, castle.x - n.x) + (Math.random() - 0.5) * 0.6;
      const radii = [110, 145, 175];
      for (const r of radii) {
        for (let step = 0; step < 6; step++) {
          const ang = baseAngle + step * (Math.PI / 3);
          const tx = Math.round(n.x + Math.cos(ang) * r);
          const ty = Math.round(n.y + Math.sin(ang) * r);
          const resPlace = placeBuilding(state, kind, faction, tx, ty);
          if (resPlace.ok) return true;
        }
      }
    }
  }

  // 2. Style-driven multi-candidate radial & frontier expansion
  let anchor = castle;
  if (
    (kind === 'barracks' && (plan.style === 'forward_barracks' || plan.style === 'twin_outpost')) ||
    (friendlyBuildings.length > 5 && Math.random() < 0.6)
  ) {
    const scoredAnchors = [...friendlyBuildings].sort((a, b) => {
      const pa = Math.cos(plan.expansionAngle) * (a.x - castle.x) + Math.sin(plan.expansionAngle) * (a.y - castle.y);
      const pb = Math.cos(plan.expansionAngle) * (b.x - castle.x) + Math.sin(plan.expansionAngle) * (b.y - castle.y);
      return pb - pa;
    });
    anchor = scoredAnchors[0] ?? castle;
  } else if (friendlyBuildings.length > 2 && Math.random() < 0.45) {
    anchor = friendlyBuildings[Math.floor(Math.random() * friendlyBuildings.length)];
  }

  const branchSign =
    plan.style === 'twin_outpost'
      ? (friendlyBuildings.filter((b) => b.kind === kind).length % 2 === 0 ? 1 : -1) * 0.55
      : 0;
  const preferredAngle =
    kind === 'barracks'
      ? plan.expansionAngle + branchSign + (Math.random() - 0.5) * 0.65
      : plan.expansionAngle + (Math.random() - 0.5) * Math.PI * 1.7;

  const radii =
    plan.style === 'fortress_cluster'
      ? [155, 215, 285, 360]
      : [185, 255, 345, 445];

  for (const r of radii) {
    for (let step = 0; step < 8; step++) {
      const ang = preferredAngle + step * (Math.PI / 4) + (Math.random() - 0.5) * 0.25;
      const tx = Math.round(anchor.x + Math.cos(ang) * r);
      const ty = Math.round(anchor.y + Math.sin(ang) * r);
      const placed = placeBuilding(state, kind, faction, tx, ty);
      if (placed.ok) return true;
    }
  }

  return false;
}

function updateSingleRivalAi(state: RtsMatchState, faction: EnemyFaction, dt: number): void {
  // Never run AI over a slot controlled by a real human player in multiplayer!
  if (state.humanControlledFactions.includes(faction)) return;

  const castle = state.buildings.find(
    (b) => b.faction === faction && b.kind === 'castle' && b.hp > 0
  );
  if (!castle) return;

  state.aiTickTimers[faction] -= dt;
  if (state.aiTickTimers[faction] > 0) return;

  const elapsed = state.stats.elapsedSeconds;
  const { tensionPhase } = computeTensionPhase(elapsed);
  const doctrine = state.aiDoctrines[faction] ?? 'rush';
  const layout = getFactionLayout(state, faction);

  if (!state.aiBuildPlans) {
    state.aiBuildPlans = {} as Record<EnemyFaction, AiBuildPlan>;
  }
  if (!state.aiBuildPlans[faction]) {
    const fallbackRng = createSeededPrng((state.terrainSeed ^ (faction.length * 997)) >>> 0);
    state.aiBuildPlans[faction] = generateAiBuildPlan(fallbackRng, doctrine, layout.frontAngle);
  }
  const plan = state.aiBuildPlans[faction];

  const docTimerMult = doctrine === 'rush' ? 0.9 : doctrine === 'turtle' ? 1.12 : 1.0;
  const baseTimer = tensionPhase === 'total_war' ? 1.75 : tensionPhase === 'intense' ? 2.0 : 2.3;
  state.aiTickTimers[faction] = (baseTimer + Math.random() * 0.7) * docTimerMult;

  const res = state.factionResources[faction];
  const aiBuildings = state.buildings.filter((b) => b.faction === faction && b.hp > 0);
  const aiUnits = state.units.filter((u) => u.faction === faction && !u.isDead);
  const pendingTraining = state.trainingQueue.filter((q) => q.faction === faction).length;
  const popCap = state.factionPopCap[faction];
  const rationEff = state.factionRationEfficiency[faction] ?? 1;

  const aiFarms = aiBuildings.filter((b) => b.kind === 'farm').length;
  const aiQuarries = aiBuildings.filter((b) => b.kind === 'quarry').length;
  const aiHouses = aiBuildings.filter((b) => b.kind === 'house').length;
  const aiApartments = aiBuildings.filter((b) => b.kind === 'apartment').length;
  const aiBarracks = aiBuildings.filter((b) => b.kind === 'barracks').length;

  // 1. Non-blocking Economic & Strategic Base Expansion (each enemy builds uniquely!)
  const buildQueue: BuildingKind[] = [];
  const popHeadroom = popCap - (aiUnits.length + pendingTraining);

  if (popHeadroom < 3 && aiHouses + aiApartments < plan.targetHouses + plan.targetApartments + 2) {
    if (aiApartments < plan.targetApartments && canAffordBuilding(res, 'apartment')) {
      buildQueue.push('apartment');
    }
    buildQueue.push('house', 'apartment');
  }
  if (rationEff < 0.9 || res.water < 115 || res.wheat < 115) {
    if (aiFarms < plan.targetFarms + 2) buildQueue.push('farm');
  }

  const styleOrder: BuildingKind[] =
    plan.style === 'agri_ring'
      ? ['farm', 'house', 'quarry', 'apartment', 'barracks']
      : plan.style === 'forward_barracks' || plan.style === 'twin_outpost'
        ? ['quarry', 'barracks', 'farm', 'house', 'apartment']
        : plan.style === 'fortress_cluster'
          ? ['quarry', 'apartment', 'farm', 'barracks', 'house']
          : ['quarry', 'farm', 'house', 'barracks', 'apartment'];

  // Slight random rotation per tick so construction never stalls on one missing target
  const shift = Math.floor(Math.random() * styleOrder.length);
  const rotatedOrder = [...styleOrder.slice(shift), ...styleOrder.slice(0, shift)];

  for (const kind of rotatedOrder) {
    if (kind === 'farm' && aiFarms < plan.targetFarms) buildQueue.push('farm');
    else if (kind === 'quarry' && aiQuarries < plan.targetQuarries) buildQueue.push('quarry');
    else if (kind === 'house' && aiHouses < plan.targetHouses) buildQueue.push('house');
    else if (kind === 'apartment' && aiApartments < plan.targetApartments) buildQueue.push('apartment');
    else if (kind === 'barracks' && aiBarracks < plan.targetBarracks) buildQueue.push('barracks');
  }

  const triedKinds = new Set<BuildingKind>();
  for (const kind of buildQueue) {
    if (triedKinds.has(kind)) continue;
    triedKinds.add(kind);
    if (tryPlaceAiBuilding(state, faction, kind, castle, plan)) {
      break;
    }
  }

  // 2. Market-only Dollar Income: keep construction & ration reserves first, sell true surpluses
  const stillExpanding =
    aiFarms < plan.targetFarms ||
    aiQuarries < plan.targetQuarries ||
    aiBarracks < plan.targetBarracks;
  const woodReserve = stillExpanding ? 95 : 55;
  const stoneReserve = stillExpanding ? 85 : 50;
  const foodReserve = Math.max(95, aiUnits.length * 9);

  const tankUsd = getUnitDollarCost('tank', state.mode);
  const infantryUsd = getUnitDollarCost('rifle_square', state.mode);
  const dollars = state.factionDollars[faction] ?? 0;

  if (dollars < tankUsd * 1.1 || dollars < infantryUsd * 2.5) {
    const candidates: Array<{ kind: ResourceNodeKind; surplus: number }> = [
      { kind: 'stone', surplus: res.stone - stoneReserve },
      { kind: 'wood', surplus: res.wood - woodReserve },
      { kind: 'wheat', surplus: res.wheat - foodReserve },
      { kind: 'water', surplus: res.water - foodReserve },
    ];
    candidates.sort((a, b) => b.surplus - a.surplus);

    const best = candidates[0];
    if (best && best.surplus >= 25) {
      const sellAmt = Math.max(10, Math.min(180, Math.floor(best.surplus)));
      tradeWithSystemMarket(state, faction, best.kind, 'sell', sellAmt);
    }
  }

  // 3. Strictly Economy, Ration & PopCap-Gated Recruitment (no free spawns or cheats)
  const curDollars = state.factionDollars[faction] ?? 0;
  const latestRationEff = state.factionRationEfficiency[faction] ?? rationEff;
  const latestPopCap = state.factionPopCap[faction];
  const readyBarracksCount = state.buildings.filter(
    (b) => b.faction === faction && b.kind === 'barracks' && b.hp > 0 && b.buildProgress >= 1
  ).length;

  if (
    readyBarracksCount > 0 &&
    latestRationEff >= 0.85 &&
    aiUnits.length + pendingTraining < latestPopCap
  ) {
    const tankCount = aiUnits.filter((u) => u.kind === 'tank').length;
    const maxTanksByPop = Math.max(1, Math.round(aiUnits.length * plan.tankTargetRatio));
    const preferredUsd = getUnitDollarCost(plan.preferredInfantry, state.mode);
    const canBurstTwo =
      aiUnits.length + pendingTraining + 1 < latestPopCap &&
      curDollars >= preferredUsd * 2.5 &&
      res.water >= 95 &&
      res.wheat >= 95;
    const trainBurst = canBurstTwo ? 2 : 1;
    const roll = Math.random();

    if (
      tankCount < maxTanksByPop &&
      aiQuarries >= 1 &&
      canAffordUnitFull(res, curDollars, 'tank', state.mode) &&
      roll < 0.45
    ) {
      queueUnitTraining(state, 'tank', faction, 1);
    } else if (
      roll < 0.55 &&
      canAffordUnitFull(res, curDollars, plan.preferredInfantry, state.mode)
    ) {
      queueUnitTraining(state, plan.preferredInfantry, faction, trainBurst);
    } else if (roll < 0.72 && canAffordUnitFull(res, curDollars, 'rifle_elite', state.mode)) {
      queueUnitTraining(state, 'rifle_elite', faction, 1);
    } else if (roll < 0.86 && canAffordUnitFull(res, curDollars, 'rifle_diamond', state.mode)) {
      queueUnitTraining(state, 'rifle_diamond', faction, trainBurst);
    } else if (canAffordUnitFull(res, curDollars, 'rifle_square', state.mode)) {
      queueUnitTraining(state, 'rifle_square', faction, trainBurst);
    } else if (canAffordUnitFull(res, curDollars, 'rifle_scout', state.mode)) {
      queueUnitTraining(state, 'rifle_scout', faction, 1);
    }
  }

  // 4. Fog-of-War Radar / Scouting & AI-to-AI Diplomacy
  const discoveredFactions = refreshAiDiscoveredFactions(state, faction);

  const otherAiCastles = state.buildings.filter(
    (b) =>
      b.faction !== faction &&
      b.kind === 'castle' &&
      b.hp > 0 &&
      !state.humanControlledFactions.includes(b.faction) &&
      areFactionsHostile(state, faction, b.faction)
  );
  if (
    canSignDiplomacy(state).allowed &&
    otherAiCastles.length >= 2 &&
    ((doctrine === 'diplomat' && Math.random() < 0.16) ||
      (castle.hp < castle.maxHp * 0.65 && Math.random() < 0.12))
  ) {
    const partner = otherAiCastles[Math.floor(Math.random() * otherAiCastles.length)].faction;
    signDiplomacyPact(state, faction, partner, 'peace_timed', 2);
  }

  const idleOrReady = aiUnits.filter((u) => !u.hasMoveOrder);
  if (idleOrReady.length === 0) return;

  // Immediate Home Defense: intercept any hostile units encroaching on base perimeter
  const intruderNearBase = state.units.find(
    (other) =>
      !other.isDead &&
      areFactionsHostile(state, faction, other.faction) &&
      Math.hypot(other.x - castle.x, other.y - castle.y) <= 780
  );
  if (intruderNearBase) {
    state.aiWaveCounts[faction] += 1;
    issueMoveArcCommand(
      state,
      idleOrReady.map((u) => u.id),
      intruderNearBase.x,
      intruderNearBase.y,
      faction
    );
    return;
  }

  // Reserve garrison defenders near home castle; launch expeditions only from strategic readiness
  const sortedByCastleDist = [...idleOrReady].sort(
    (a, b) => Math.hypot(a.x - castle.x, a.y - castle.y) - Math.hypot(b.x - castle.x, b.y - castle.y)
  );
  const keepCount = Math.min(plan.garrisonKeep, Math.max(0, sortedByCastleDist.length - 2));
  const expeditionUnits = sortedByCastleDist.slice(keepCount);
  const effectiveSquad =
    idleOrReady.length >= plan.minStrikeUnits + 1 ? expeditionUnits : [];

  const discoveredHostileCastles = state.buildings.filter(
    (b) =>
      b.faction !== faction &&
      b.kind === 'castle' &&
      b.hp > 0 &&
      discoveredFactions.includes(b.faction) &&
      areFactionsHostile(state, faction, b.faction)
  );

  // Active Recon / Search Patrol (requires healthy army + rations, zero artificial breathing countdown)
  if (discoveredHostileCastles.length === 0) {
    const canSendPatrol =
      latestRationEff >= 0.85 &&
      (idleOrReady.length >= plan.minStrikeUnits ||
        (aiUnits.length >= 6 && expeditionUnits.length >= 2));
    if (canSendPatrol) {
      const patrolSquad =
        effectiveSquad.length > 0
          ? effectiveSquad
          : expeditionUnits.slice(0, 2);
      if (patrolSquad.length > 0) {
        state.aiWaveCounts[faction] += 1;
        const wp = pickSearchWaypoint(state, faction, castle);
        issueMoveArcCommand(
          state,
          patrolSquad.map((u) => u.id),
          wp.x,
          wp.y,
          faction
        );
      }
    }
    return;
  }

  // Discovered Target Engagement (strictly gated on strategic strike threshold & ration health)
  if (effectiveSquad.length >= Math.max(2, plan.minStrikeUnits - 1) && latestRationEff >= 0.85) {
    state.aiWaveCounts[faction] += 1;
    const wave = state.aiWaveCounts[faction];

    if (discoveredHostileCastles.length === 1 && Math.random() < 0.28 && effectiveSquad.length >= 4) {
      const half = Math.max(1, Math.floor(effectiveSquad.length / 2));
      const explorers = effectiveSquad.slice(0, half);
      const wp = pickSearchWaypoint(state, faction, castle);
      issueMoveArcCommand(
        state,
        explorers.map((u) => u.id),
        wp.x,
        wp.y,
        faction
      );
      const strikers = effectiveSquad.slice(half);
      if (strikers.length > 0) {
        const t = discoveredHostileCastles[0];
        issueMoveArcCommand(
          state,
          strikers.map((u) => u.id),
          t.x + (Math.random() - 0.5) * 180,
          t.y + (Math.random() - 0.5) * 180,
          faction
        );
      }
      return;
    }

    const scored = discoveredHostileCastles
      .map((c) => ({
        castle: c,
        score: scoreTargetFaction(state, faction, castle, c),
      }))
      .sort((a, b) => b.score - a.score);

    const pickIdx = scored.length > 1 && Math.random() < 0.22 ? 1 : 0;
    const primaryTarget = scored[pickIdx].castle;
    const targetFaction = primaryTarget.faction;

    const targetEconBuildings = state.buildings.filter(
      (b) =>
        b.faction === targetFaction &&
        b.hp > 0 &&
        (b.kind === 'farm' || b.kind === 'quarry' || b.kind === 'barracks')
    );
    const raidTarget =
      targetEconBuildings.length > 0
        ? targetEconBuildings[Math.floor(Math.random() * targetEconBuildings.length)]
        : primaryTarget;

    const flankers = effectiveSquad.filter((u) => u.role === 'flanker' || u.kind === 'rifle_scout');
    const spearhead = effectiveSquad.filter((u) => u.kind === 'tank' || u.kind === 'rifle_elite');
    const skirmishers = effectiveSquad.filter((u) => !flankers.includes(u) && !spearhead.includes(u));

    if (skirmishers.length > 0) {
      const destX =
        tensionPhase === 'skirmish' && Math.random() < 0.35
          ? (castle.x + primaryTarget.x) * 0.56 + (Math.random() - 0.5) * 240
          : primaryTarget.x + (Math.random() - 0.5) * 200;
      const destY =
        tensionPhase === 'skirmish' && Math.random() < 0.35
          ? (castle.y + primaryTarget.y) * 0.56 + (Math.random() - 0.5) * 200
          : primaryTarget.y + (Math.random() - 0.5) * 180;
      issueMoveArcCommand(
        state,
        skirmishers.map((u) => u.id),
        Math.max(140, Math.min(state.worldWidth - 140, destX)),
        Math.max(140, Math.min(state.worldHeight - 140, destY)),
        faction
      );
    }
    if (flankers.length > 0) {
      issueMoveArcCommand(
        state,
        flankers.map((u) => u.id),
        Math.max(140, Math.min(state.worldWidth - 140, raidTarget.x + (wave % 2 === 0 ? 85 : -85))),
        Math.max(140, Math.min(state.worldHeight - 140, raidTarget.y - 75)),
        faction
      );
    }
    if (spearhead.length > 0) {
      issueMoveArcCommand(
        state,
        spearhead.map((u) => u.id),
        Math.max(140, Math.min(state.worldWidth - 140, primaryTarget.x + (Math.random() - 0.5) * 160)),
        Math.max(140, Math.min(state.worldHeight - 140, primaryTarget.y + (Math.random() - 0.5) * 160)),
        faction
      );
    }
  }
}

export function stepSimulation(
  state: RtsMatchState,
  rawDt: number,
  particles?: Particle[]
): StepResult {
  const events: SimEvent[] = [];
  if (state.phase !== 'playing') return { events };

  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  if (state.cameraShake > 0) {
    state.cameraShake = Math.max(0, state.cameraShake - dt * 2.6);
  }

  for (const b of state.buildings) {
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
  }
  for (const u of state.units) {
    if (u.hitFlash > 0) u.hitFlash = Math.max(0, u.hitFlash - dt);
    if (u.recoil > 0) u.recoil = Math.max(0, u.recoil - dt * 6);
  }

  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return { events };
  }

  const prevPhase = state.stats.tensionPhase;
  state.stats.elapsedSeconds += dt;
  const { tensionPhase, breathingRemainingSec } = computeTensionPhase(state.stats.elapsedSeconds);
  state.stats.tensionPhase = tensionPhase;
  state.stats.breathingRemainingSec = breathingRemainingSec;

  if (prevPhase === 'skirmish' && tensionPhase === 'intense') {
    state.lastEventMessage = 'تنش شدید نبرد! امواج زرهی و تانک‌ها در حرکت‌اند!';
    state.lastEventCounter += 1;
  } else if (prevPhase === 'intense' && tensionPhase === 'total_war') {
    state.lastEventMessage = 'جنگ تمام‌عیار رندور! نبرد سرنوشت‌ساز قلعه‌ها!';
    state.lastEventCounter += 1;
  }

  // 0. Advance Timed Diplomacy Pacts
  if (state.pacts.length > 0) {
    const expiredMessages: string[] = [];
    for (const pact of state.pacts) {
      if (pact.kind === 'peace_timed') {
        pact.remainingSeconds -= dt;
        if (pact.remainingSeconds <= 0) {
          if (pact.factionA === state.controlledFaction || pact.factionB === state.controlledFaction) {
            const other = pact.factionA === state.controlledFaction ? pact.factionB : pact.factionA;
            expiredMessages.push(state.factionNames?.[other] ?? FACTION_META[other].labelFa);
          }
        }
      }
    }
    state.pacts = state.pacts.filter(
      (p) => p.kind === 'alliance_permanent' || p.remainingSeconds > 0
    );
    if (expiredMessages.length > 0) {
      state.lastEventMessage = `مهلت صلح با ${expiredMessages[0]} به پایان رسید!`;
      state.lastEventCounter += 1;
    }
  }

  // 1. Progress construction
  for (const b of state.buildings) {
    if (b.buildProgress < 1 && b.hp > 0) {
      b.buildProgress = Math.min(1, b.buildProgress + dt * 0.58);
      if (b.buildProgress >= 1) {
        events.push({ type: 'build', x: b.x, y: b.y });
      }
    }
  }

  // 2. Economy & Rations
  updateResourceEconomy(state, dt);

  // 3. Barracks Training Queue (fair unified training rate governed solely by ration efficiency)
  const completedQueueIds = new Set<string>();
  const activePerBarracks = new Set<string>();
  for (const order of state.trainingQueue) {
    if (activePerBarracks.has(order.barracksId)) continue;
    activePerBarracks.add(order.barracksId);
    const barracks = state.buildings.find((b) => b.id === order.barracksId && b.hp > 0);
    if (!barracks) {
      completedQueueIds.add(order.id);
      continue;
    }
    const eff = state.factionRationEfficiency[order.faction];
    order.remainingTime -= dt * eff;
    if (order.remainingTime <= 0) {
      completedQueueIds.add(order.id);
      const placement = getFactionLayout(state, order.faction);
      const jitterY = (Math.random() - 0.5) * 44;
      const role: UnitRole =
        order.unitKind === 'tank'
          ? 'spearhead'
          : order.unitKind === 'rifle_scout'
            ? 'flanker'
            : 'skirmisher';
      const spawned = createUnit(
        state,
        order.unitKind,
        order.faction,
        Math.max(40, Math.min(state.worldWidth - 40, barracks.x + placement.dirX * 74)),
        Math.max(40, Math.min(state.worldHeight - 40, barracks.y + jitterY)),
        role,
        placement.frontAngle
      );
      spawned.targetX = barracks.rallyX + (Math.random() - 0.5) * 48;
      spawned.targetY = barracks.rallyY + (Math.random() - 0.5) * 64;
      spawned.hasMoveOrder = true;
      state.units.push(spawned);
      if (order.faction === state.controlledFaction) {
        state.stats.unitsTrained += 1;
        events.push({ type: 'train', x: spawned.x, y: spawned.y });
      }
    }
  }
  if (completedQueueIds.size > 0) {
    state.trainingQueue = state.trainingQueue.filter((q) => !completedQueueIds.has(q.id));
  }

  // 4. All Active AI Rival Commanders (skips human-controlled slots automatically)
  for (const rival of state.activeEnemyFactions) {
    updateSingleRivalAi(state, rival, dt);
  }

  // 5. Decay transient tactical arcs & update cohesion
  for (const arc of state.tacticalArcs) {
    if (arc.ttl < 9000) arc.ttl -= dt;
    arc.cohesionPct = Math.round(state.factionRationEfficiency[arc.faction] * 100);
  }
  state.tacticalArcs = state.tacticalArcs.filter((a) => a.ttl > 0);

  // 6. Unit Movement, Target Acquisition, Windup & Firing (respects Diplomacy Pacts)
  for (const u of state.units) {
    if (u.isDead) {
      u.koTimer -= dt;
      continue;
    }

    const eff = state.factionRationEfficiency[u.faction];
    if (eff >= 0.9 && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + 1.8 * dt);
    }

    if (u.fireCooldown > 0) u.fireCooldown = Math.max(0, u.fireCooldown - dt);

    let bestTarget: { id: string; x: number; y: number; radius: number; isBuilding: boolean } | null =
      null;
    let bestDist = Infinity;
    const aggroRadius = u.range + 190;

    for (const other of state.units) {
      if (other.isDead || !areFactionsHostile(state, u.faction, other.faction)) continue;
      const d = Math.hypot(other.x - u.x, other.y - u.y);
      if (d < aggroRadius && d < bestDist) {
        bestDist = d;
        bestTarget = {
          id: other.id,
          x: other.x,
          y: other.y,
          radius: other.radius,
          isBuilding: false,
        };
      }
    }
    for (const b of state.buildings) {
      if (b.hp <= 0 || !areFactionsHostile(state, u.faction, b.faction)) continue;
      const d = Math.hypot(b.x - u.x, b.y - u.y) - b.width * 0.35;
      if (d < aggroRadius && d < bestDist) {
        bestDist = d;
        bestTarget = {
          id: b.id,
          x: b.x,
          y: b.y,
          radius: b.width * 0.42,
          isBuilding: true,
        };
      }
    }

    if (u.kind === 'tank') {
      const desiredTurret = bestTarget
        ? Math.atan2(bestTarget.y - u.y, bestTarget.x - u.x)
        : u.angle;
      const curTurret = u.turretAngle ?? u.angle;
      const diff = Math.atan2(Math.sin(desiredTurret - curTurret), Math.cos(desiredTurret - curTurret));
      const maxTurn = dt * 5.2;
      u.turretAngle = Math.abs(diff) <= maxTurn ? desiredTurret : curTurret + Math.sign(diff) * maxTurn;
    }

    if (u.windupTimer > 0) {
      u.windupTimer -= dt;
      if (u.windupTimer <= 0 && bestTarget) {
        const aimAngle = Math.atan2(bestTarget.y - u.y, bestTarget.x - u.x);
        if (u.kind === 'tank') {
          u.turretAngle = aimAngle;
        } else {
          u.angle = aimAngle;
        }
        const muzzleDist = u.kind === 'tank' ? u.radius + 22 : u.radius + 10;
        const mx = u.x + Math.cos(aimAngle) * muzzleDist;
        const my = u.y + Math.sin(aimAngle) * muzzleDist;
        const projSpeed = u.kind === 'tank' ? 470 : 540;
        const dmgScale = 0.8 + eff * 0.2;
        const proj: Projectile = {
          id: nextId(state, 'prj'),
          faction: u.faction,
          kind: u.kind === 'tank' ? 'shell' : 'bullet',
          x: mx,
          y: my,
          vx: Math.cos(aimAngle) * projSpeed,
          vy: Math.sin(aimAngle) * projSpeed,
          damage: Math.round(u.damage * dmgScale),
          radius: u.kind === 'tank' ? 7 : 3.8,
          ttl: 1.4,
          targetX: bestTarget.x,
          targetY: bestTarget.y,
        };
        state.projectiles.push(proj);
        u.fireCooldown = u.fireRate;
        u.recoil = 1;
        events.push({ type: u.kind === 'tank' ? 'cannon' : 'rifle', x: mx, y: my });
      }
    } else if (bestTarget && bestDist <= u.range + bestTarget.radius) {
      if (u.kind === 'tank') {
        u.turretAngle = Math.atan2(bestTarget.y - u.y, bestTarget.x - u.x);
      } else {
        u.angle = Math.atan2(bestTarget.y - u.y, bestTarget.x - u.x);
      }
      u.vx *= 0.7;
      u.vy *= 0.7;
      if (u.fireCooldown <= 0) {
        u.windupTimer = u.windupDuration;
        u.pendingTargetId = bestTarget.id;
      }
    } else if (!state.humanControlledFactions.includes(u.faction) && bestTarget && bestDist < aggroRadius) {
      // AI search/patrol squads immediately turn to engage spotted nearby hostiles
      u.hasMoveOrder = false;
      const angle = Math.atan2(bestTarget.y - u.y, bestTarget.x - u.x);
      u.angle = angle;
      const moveSpeed = u.speed * 0.9;
      u.vx = Math.cos(angle) * moveSpeed;
      u.vy = Math.sin(angle) * moveSpeed;
      u.x += u.vx * dt;
      u.y += u.vy * dt;
    } else if (u.hasMoveOrder) {
      const dx = u.targetX - u.x;
      const dy = u.targetY - u.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        const angle = Math.atan2(dy, dx);
        u.angle = angle;
        const moveSpeed = u.speed * (0.75 + eff * 0.25);
        u.vx = Math.cos(angle) * moveSpeed;
        u.vy = Math.sin(angle) * moveSpeed;
        u.x += u.vx * dt;
        u.y += u.vy * dt;
      } else {
        u.vx = 0;
        u.vy = 0;
        u.hasMoveOrder = false;
      }
    } else if (bestTarget && bestDist < aggroRadius) {
      const angle = Math.atan2(bestTarget.y - u.y, bestTarget.x - u.x);
      u.angle = angle;
      const moveSpeed = u.speed * 0.85;
      u.vx = Math.cos(angle) * moveSpeed;
      u.vy = Math.sin(angle) * moveSpeed;
      u.x += u.vx * dt;
      u.y += u.vy * dt;
    }

    for (const other of state.units) {
      if (other.id === u.id || other.isDead) continue;
      const dx = u.x - other.x;
      const dy = u.y - other.y;
      const dist = Math.hypot(dx, dy);
      const minSep = u.radius + other.radius + 4;
      if (dist > 0.01 && dist < minSep) {
        const push = ((minSep - dist) / minSep) * 45 * dt;
        u.x += (dx / dist) * push;
        u.y += (dy / dist) * push;
      }
    }

    u.x = Math.max(30, Math.min(state.worldWidth - 30, u.x));
    u.y = Math.max(30, Math.min(state.worldHeight - 30, u.y));
  }

  const markUnitDestroyed = (u: Unit, attackerFaction: Faction, triggerExplosion: boolean) => {
    const koDuration = u.kind === 'tank' ? 1.65 : 0.85;
    u.hp = 0;
    u.isDead = true;
    u.koTimer = koDuration;
    u.koMaxTimer = koDuration;
    u.vx = 0;
    u.vy = 0;

    // Combat kills never mint in-game dollars (dollars only come from Market resource sales)
    if (attackerFaction === state.controlledFaction && u.faction !== state.controlledFaction) {
      state.stats.enemyUnitsDefeated += 1;
      if (state.mode === 'live') {
        state.pendingLiveCoinsToCredit += 1;
        state.stats.liveCoinsEarned += 1;
        events.push({ type: 'coin', x: u.x, y: u.y });
      }
    }
    state.hitstopTimer = Math.max(state.hitstopTimer, u.kind === 'tank' ? 0.055 : 0.035);
    state.cameraShake = Math.min(1, state.cameraShake + (u.kind === 'tank' ? 0.48 : 0.32));
    spawnBurst(particles, u.x, u.y, u.kind === 'tank' ? 28 : 16, '#24221C');
    if (triggerExplosion) {
      spawnBurst(particles, u.x, u.y, u.kind === 'tank' ? 24 : 18, '#EA580C');
      events.push({ type: 'explosion', x: u.x, y: u.y });
    }
  };

  // 7. Projectile Ballistics & Impacts (respects Diplomacy Pacts)
  const survivingProjectiles: Projectile[] = [];
  for (const p of state.projectiles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.ttl -= dt;
    if (p.ttl <= 0) continue;

    let hit = false;
    for (const u of state.units) {
      if (u.isDead || !areFactionsHostile(state, p.faction, u.faction)) continue;
      if (Math.hypot(u.x - p.x, u.y - p.y) <= u.radius + p.radius + 4) {
        const appliedDamage =
          p.kind === 'shell'
            ? u.kind === 'tank'
              ? p.damage
              : Math.max(u.hp + 10, p.damage) // 1 tank shell always destroys infantry explosively
            : u.kind === 'tank'
              ? Math.max(4, Math.round(p.damage * 0.42)) // tank armor deflects small-arms fire
              : p.damage;

        u.hp -= appliedDamage;
        u.hitFlash = 0.07;
        registerFactionContact(state, u.faction, p.faction);
        const norm = Math.hypot(p.vx, p.vy) || 1;
        const kb = p.kind === 'shell' ? 14 : 4;
        u.x += (p.vx / norm) * kb;
        u.y += (p.vy / norm) * kb;
        hit = true;
        spawnBurst(
          particles,
          p.x,
          p.y,
          p.kind === 'shell' ? 22 : 4,
          p.kind === 'shell' ? '#EA580C' : '#F59E0B'
        );
        events.push({ type: 'hit', x: p.x, y: p.y });
        if (p.kind === 'shell') {
          state.cameraShake = Math.min(1, state.cameraShake + 0.34);
          spawnBurst(particles, p.x, p.y, 14, '#DC2626');
          events.push({ type: 'explosion', x: p.x, y: p.y });

          // Explosive blast wave hits tightly clustered nearby hostiles
          const blastRadius = 42;
          for (const splashTarget of state.units) {
            if (
              splashTarget.id === u.id ||
              splashTarget.isDead ||
              !areFactionsHostile(state, p.faction, splashTarget.faction)
            ) {
              continue;
            }
            const sd = Math.hypot(splashTarget.x - p.x, splashTarget.y - p.y);
            if (sd <= blastRadius) {
              splashTarget.hp -= splashTarget.kind !== 'tank' && sd <= 30 ? splashTarget.hp + 10 : Math.round(p.damage * 0.45);
              splashTarget.hitFlash = 0.07;
              if (splashTarget.hp <= 0) {
                markUnitDestroyed(splashTarget, p.faction, false);
              }
            }
          }
        }
        if (u.hp <= 0) {
          markUnitDestroyed(u, p.faction, p.kind !== 'shell' || u.kind === 'tank');
        }
        break;
      }
    }

    if (!hit) {
      for (const b of state.buildings) {
        if (b.hp <= 0 || !areFactionsHostile(state, p.faction, b.faction)) continue;
        if (
          Math.abs(p.x - b.x) <= b.width * 0.5 + p.radius &&
          Math.abs(p.y - b.y) <= b.height * 0.5 + p.radius
        ) {
          b.hp -= p.damage;
          b.hitFlash = 0.06;
          registerFactionContact(state, b.faction, p.faction);
          hit = true;
          spawnBurst(particles, p.x, p.y, p.kind === 'shell' ? 12 : 4, '#B91C1C');
          events.push({ type: 'hit', x: p.x, y: p.y });
          if (b.hp <= 0) {
            b.hp = 0;

            if (state.mode === 'live' && p.faction === state.controlledFaction && b.faction !== state.controlledFaction) {
              const reward = b.kind === 'castle' ? 12 : 3;
              state.pendingLiveCoinsToCredit += reward;
              state.stats.liveCoinsEarned += reward;
              events.push({ type: 'coin', x: b.x, y: b.y });
            }
            if (b.kind === 'castle') {
              const fallenName = state.factionNames?.[b.faction] ?? FACTION_META[b.faction].labelFa;
              state.lastEventMessage = `قلعه ${fallenName} منهدم شد و از نقشه محو گردید!`;
              state.lastEventCounter += 1;
            }
            state.hitstopTimer = Math.max(state.hitstopTimer, 0.055);
            state.cameraShake = Math.min(1, state.cameraShake + 0.55);
            spawnBurst(particles, b.x, b.y, 26, '#552200');
            events.push({ type: 'explosion', x: b.x, y: b.y });
          }
          break;
        }
      }
    }

    if (!hit) survivingProjectiles.push(p);
  }
  state.projectiles = survivingProjectiles;

  // Cleanup defeated factions: when a castle reaches hp <= 0, the castle and its remaining structures vanish!
  const fallenFactions = new Set<Faction>();
  for (const b of state.buildings) {
    if (b.kind === 'castle' && b.hp <= 0) {
      fallenFactions.add(b.faction);
    }
  }
  if (fallenFactions.size > 0) {
    for (const b of state.buildings) {
      if (fallenFactions.has(b.faction) && b.hp > 0) {
        b.hp = 0;
        spawnBurst(particles, b.x, b.y, 12, '#552200');
      }
    }
    state.pacts = state.pacts.filter(
      (p) => !fallenFactions.has(p.factionA) && !fallenFactions.has(p.factionB)
    );
    state.trainingQueue = state.trainingQueue.filter((q) => !fallenFactions.has(q.faction));
  }

  state.units = state.units.filter((u) => !u.isDead || u.koTimer > 0);
  state.selectedUnitIds = state.selectedUnitIds.filter((id) =>
    state.units.some((u) => u.id === id && !u.isDead)
  );
  // Destroyed castles & buildings vanish completely from the map!
  state.buildings = state.buildings.filter((b) => b.hp > 0);

  const livingCastles = state.buildings.filter((b) => b.kind === 'castle' && b.hp > 0);

  // If only 2 (or fewer) survivors remain in the match, all remaining pacts/alliances
  // are completely dissolved and no new contracts can be signed until 1 winner remains.
  if (livingCastles.length <= 2 && state.pacts.length > 0) {
    state.pacts = [];
    state.lastEventMessage =
      'تنها ۲ فرمانده در میدان باقی مانده‌اند! تمام پیمان‌ها به‌طور کامل فسخ شد و امکان عقد قرارداد جدید وجود ندارد.';
    state.lastEventCounter += 1;
  }

  // 8. Check Win / Loss Conditions for Controlled Faction
  const myFaction = state.controlledFaction;
  const myCastle = livingCastles.find((b) => b.faction === myFaction);
  state.stats.playerCastleHp = Math.max(0, Math.round(myCastle?.hp ?? 0));
  state.stats.enemyCastles = buildEnemyCastleStatuses(
    state.buildings,
    state.activeEnemyFactions,
    state.factionCrests,
    state.aiDoctrines,
    state.humanControlledFactions,
    state.factionNames
  );
  state.stats.enemyCastlesAlive = state.stats.enemyCastles.filter((c) => c.hp > 0).length;

  const isAuthoritativeMpRoom = Boolean(state.roomCode && state.humanControlledFactions.length > 1);

  if (!isAuthoritativeMpRoom && state.stats.playerCastleHp <= 0) {
    state.phase = 'gameover';
    state.outcome = 'defeat';
    const layout = getFactionLayout(state, myFaction);
    events.push({
      type: 'defeat',
      x: layout.castleX,
      y: layout.castleY,
    });
  } else if (livingCastles.length <= 1) {
    state.phase = 'gameover';
    state.outcome = myCastle ? 'victory' : 'defeat';
    if (state.mode === 'live' && myCastle) {
      state.pendingLiveCoinsToCredit += 20;
      state.stats.liveCoinsEarned += 20;
      events.push({ type: 'coin', x: state.worldWidth * 0.5, y: state.worldHeight * 0.5 });
    }
    events.push({
      type: myCastle ? 'victory' : 'defeat',
      x: state.worldWidth * 0.5,
      y: state.worldHeight * 0.5,
    });
  }

  return { events };
}

function spawnBurst(
  particles: Particle[] | undefined,
  x: number,
  y: number,
  count: number,
  color: string
): void {
  if (!particles) return;
  let spawned = 0;
  for (let i = 0; i < particles.length && spawned < count; i++) {
    const pt = particles[i];
    if (!pt.active) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 145;
      pt.active = true;
      pt.x = x;
      pt.y = y;
      pt.vx = Math.cos(ang) * spd;
      pt.vy = Math.sin(ang) * spd;
      pt.size = 2.5 + Math.random() * 4;
      pt.maxLife = 0.25 + Math.random() * 0.35;
      pt.life = pt.maxLife;
      pt.color = color;
      spawned += 1;
    }
  }
}

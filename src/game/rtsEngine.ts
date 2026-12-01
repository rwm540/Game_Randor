import { isBurstRifleUnit } from './audioCatalog';
import { DEFAULT_CREST_ID, assignFactionCrests, isValidCrestId } from './crests';
import {
  BUILDING_BLUEPRINTS,
  FLAG_CASTLE_DOLLAR_COST,
  FLAG_CASTLE_STONE_COST,
  FLAG_CASTLE_WOOD_COST,
  MISSILE_BLUEPRINTS,
  UNIT_BLUEPRINTS,
  WORKERS_PER_FARM,
  WORKERS_PER_QUARRY,
  canAffordBuilding,
  canAffordUnitFull,
  computeRationEfficiency,
  deductBuildingFull,
  deductUnitFull,
  formatGameDollars,
  getBuildingDollarCost,
  getSystemResourcePrices,
  getUnitDollarCost,
} from './economy';
import {
  generateFactionLayouts,
  generateProceduralTerrain,
  generateRandomMapSeed,
  isPointNearRoad,
} from './terrain';
import { SpatialGrid } from './spatialGrid';
import {
  ActiveMissile,
  AiBuildPlan,
  AiBuildStyle,
  AiDoctrine,
  AutoTradeRule,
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
  MissileKind,
  PactKind,
  Particle,
  PlacedMissile,
  Projectile,
  ResourceNodeKind,
  Resources,
  RtsMatchState,
  TensionPhase,
  TrainingOrder,
  Unit,
  UnitKind,
  UnitRole,
} from './types';

export const WORLD_WIDTH = 5200;
export const WORLD_HEIGHT = 3200;
export const BREATHING_PHASE_SECONDS = 0;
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
  type:
    | 'rifle'
    | 'cannon'
    | 'missile_launch'
    | 'hit'
    | 'explosion'
    | 'build'
    | 'train'
    | 'victory'
    | 'defeat';
  x: number;
  y: number;
  unitKind?: UnitKind;
  heavy?: boolean;
}

export interface StepResult {
  events: SimEvent[];
}

// ============================================================================
// Zero-Allocation Spatial Grids, Scratch Containers & Projectile Pool
// ============================================================================
const FACTION_INDEX: Record<Faction, number> = {
  player: 0,
  enemy_1: 1,
  enemy_2: 2,
  enemy_3: 3,
  enemy_4: 4,
  enemy_5: 5,
  enemy_6: 6,
  enemy_7: 7,
  enemy_8: 8,
  enemy_9: 9,
  enemy_10: 10,
  enemy_11: 11,
  enemy_12: 12,
};
const NUM_FACTIONS = 13;
const hostileMatrix = new Uint8Array(NUM_FACTIONS * NUM_FACTIONS);

const unitGrid = new SpatialGrid(140);
const buildingGrid = new SpatialGrid(160);
const wallGrid = new SpatialGrid(120);
const trenchGrid = new SpatialGrid(120);
const nodeGrid = new SpatialGrid(180);
const treeGrid = new SpatialGrid(180);

const scratchLivingUnits: Unit[] = [];
const scratchLivingBuildings: Building[] = [];
const scratchLivingWalls: Building[] = [];
const scratchActiveTrenches: Building[] = [];
const scratchUnitById = new Map<string, Unit>();
const scratchBuildingById = new Map<string, Building>();
const scratchAliveUnitIds = new Set<string>();
const scratchCompletedQueueIds = new Set<string>();
const scratchActiveBarracks = new Set<string>();
const scratchFallenFactions = new Set<Faction>();
const scratchLivingCastleFactions = new Set<Faction>();
const scratchEvents: SimEvent[] = [];

// Pre-allocated faction accumulators for single-pass economy
const ecoHasCastle = new Uint8Array(NUM_FACTIONS);
const ecoDWater = new Float64Array(NUM_FACTIONS);
const ecoDWheat = new Float64Array(NUM_FACTIONS);
const ecoDWood = new Float64Array(NUM_FACTIONS);
const ecoDStone = new Float64Array(NUM_FACTIONS);
const ecoUnitCount = new Int32Array(NUM_FACTIONS);
const ecoQueuedCount = new Int32Array(NUM_FACTIONS);
const ecoFarms = new Int32Array(NUM_FACTIONS);
const ecoQuarries = new Int32Array(NUM_FACTIONS);
const ecoPopCap = new Int32Array(NUM_FACTIONS);
const ecoWorkforceEff = new Float64Array(NUM_FACTIONS);

// Scratch target holder reused inside unit loop (0 per-unit objects allocated)
const scratchTarget = {
  found: false,
  id: '',
  x: 0,
  y: 0,
  radius: 0,
  isBuilding: false,
  dist: Infinity,
};

// Reusable Projectile Object Pool (no fixed limit; soft-capped on release)
const PROJECTILE_POOL_MAX = 2048;
const projectilePool: Projectile[] = [];

function acquireProjectile(
  id: string,
  faction: Faction,
  kind: Projectile['kind'],
  x: number,
  y: number,
  vx: number,
  vy: number,
  damage: number,
  radius: number,
  ttl: number,
  targetX: number,
  targetY: number
): Projectile {
  const p = projectilePool.pop();
  if (p) {
    p.id = id;
    p.faction = faction;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.damage = damage;
    p.radius = radius;
    p.ttl = ttl;
    p.targetX = targetX;
    p.targetY = targetY;
    return p;
  }
  return { id, faction, kind, x, y, vx, vy, damage, radius, ttl, targetX, targetY };
}

function releaseProjectile(p: Projectile): void {
  if (projectilePool.length < PROJECTILE_POOL_MAX) {
    projectilePool.push(p);
  }
}

let cachedEnvSeed = -1;
let cachedEnvTreeLen = -1;
let cachedEnvNodeLen = -1;
function ensureStaticEnvGrids(state: RtsMatchState): void {
  const trees = state.trees;
  const nodes = state.resourceNodes;
  const tLen = trees ? trees.length : 0;
  const nLen = nodes.length;
  if (cachedEnvSeed !== state.terrainSeed || cachedEnvNodeLen !== nLen) {
    nodeGrid.clear(state.worldWidth, state.worldHeight, nLen);
    for (let i = 0; i < nLen; i++) {
      nodeGrid.insert(i, nodes[i].x, nodes[i].y);
    }
    cachedEnvNodeLen = nLen;
  }
  if (cachedEnvSeed !== state.terrainSeed || cachedEnvTreeLen !== tLen) {
    treeGrid.clear(state.worldWidth, state.worldHeight, tLen);
    if (trees) {
      for (let i = 0; i < tLen; i++) {
        treeGrid.insert(i, trees[i].x, trees[i].y);
      }
    }
    cachedEnvTreeLen = tLen;
  }
  cachedEnvSeed = state.terrainSeed;
}

function rebuildSpatialIndices(state: RtsMatchState): void {
  scratchLivingUnits.length = 0;
  scratchLivingBuildings.length = 0;
  scratchLivingWalls.length = 0;
  scratchActiveTrenches.length = 0;
  scratchUnitById.clear();
  scratchBuildingById.clear();

  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    if (!u.isDead && u.hp > 0) {
      scratchLivingUnits.push(u);
      scratchUnitById.set(u.id, u);
    }
  }
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.hp <= 0) continue;
    scratchLivingBuildings.push(b);
    scratchBuildingById.set(b.id, b);
    if (b.kind === 'wall') {
      scratchLivingWalls.push(b);
    } else if (b.kind === 'trench' && b.buildProgress >= 1) {
      scratchActiveTrenches.push(b);
    }
  }

  unitGrid.clear(state.worldWidth, state.worldHeight, scratchLivingUnits.length);
  for (let i = 0; i < scratchLivingUnits.length; i++) {
    unitGrid.insert(i, scratchLivingUnits[i].x, scratchLivingUnits[i].y);
  }

  buildingGrid.clear(state.worldWidth, state.worldHeight, scratchLivingBuildings.length);
  for (let i = 0; i < scratchLivingBuildings.length; i++) {
    buildingGrid.insert(i, scratchLivingBuildings[i].x, scratchLivingBuildings[i].y);
  }

  wallGrid.clear(state.worldWidth, state.worldHeight, scratchLivingWalls.length);
  for (let i = 0; i < scratchLivingWalls.length; i++) {
    wallGrid.insert(i, scratchLivingWalls[i].x, scratchLivingWalls[i].y);
  }

  trenchGrid.clear(state.worldWidth, state.worldHeight, scratchActiveTrenches.length);
  for (let i = 0; i < scratchActiveTrenches.length; i++) {
    trenchGrid.insert(i, scratchActiveTrenches[i].x, scratchActiveTrenches[i].y);
  }
}

function rebuildHostileMatrix(state: RtsMatchState): void {
  hostileMatrix.fill(1);
  for (let i = 0; i < NUM_FACTIONS; i++) {
    hostileMatrix[i * NUM_FACTIONS + i] = 0;
  }
  for (let i = 0; i < state.pacts.length; i++) {
    const p = state.pacts[i];
    if (p.kind !== 'alliance_permanent' && p.remainingSeconds <= 0) continue;
    const ia = FACTION_INDEX[p.factionA];
    const ib = FACTION_INDEX[p.factionB];
    if (ia !== undefined && ib !== undefined) {
      hostileMatrix[ia * NUM_FACTIONS + ib] = 0;
      hostileMatrix[ib * NUM_FACTIONS + ia] = 0;
    }
  }
}

function isHostileIndexed(a: Faction, b: Faction): boolean {
  if (a === b) return false;
  return hostileMatrix[FACTION_INDEX[a] * NUM_FACTIONS + FACTION_INDEX[b]] === 1;
}

export interface MatchCreateOptions {
  crestId?: CrestId;
  mapSeed?: number;
  difficulty?: DifficultyLevel;
  factionNames?: Partial<Record<Faction, string>>;
  factionCrestOverrides?: Partial<Record<Faction, CrestId>>;
}

export function clampEnemyCount(count: number, min = 1, max = MAX_ENEMIES): number {
  const n = Math.floor(Number(count));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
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

export function generateDiplomacyTerms(
  _mode: GameMode,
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
  return {
    peaceCostPerMinResources: peacePerMinRes,
    peaceCostPerMinDollars: Math.round((2800 + rng() * 2400) / 100) * 100,
    allianceResources: allianceRes,
    allianceDollars: Math.round((35000 + rng() * 25000) / 500) * 500,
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
  return new Set(
    state.buildings.filter((b) => b.kind === 'castle' && b.hp > 0).map((b) => b.faction)
  ).size;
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
          peaceCostPerMinDollars: 2500,
          allianceResources: { water: 220, wheat: 220, wood: 240, stone: 220 },
          allianceDollars: 35000,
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

  // Recipient gains a partial tribute share when signing a pact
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
  if (actorFaction === 'player' || targetFaction === 'player') {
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
  if (actorFaction === 'player' || targetFaction === 'player') {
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
  rawQuantity: number,
  silent = false
): { ok: boolean; reason?: string; dollarsDelta: number } {
  const quantity = Math.max(1, Math.min(50000, Math.round(rawQuantity)));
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
    if (!silent && faction === 'player') {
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
  if (!silent && faction === 'player') {
    state.lastEventMessage = `${quantity} واحد منبع از سیستم خریداری شد (-$${cost}).`;
    state.lastEventCounter += 1;
  }
  return { ok: true, dollarsDelta: -cost };
}

export function buildDefaultAiAutoTradeRules(doctrine: AiDoctrine, seedHint = 0): AutoTradeRule[] {
  const sellScale = doctrine === 'boom' || doctrine === 'diplomat' ? 1.2 : doctrine === 'rush' ? 0.8 : 1.0;
  const rules: AutoTradeRule[] = [
    {
      id: `ai_sell_wheat_${seedHint}`,
      resource: 'wheat',
      side: 'sell',
      threshold: Math.round(380 * sellScale),
      quantity: Math.round(240 * sellScale),
      enabled: true,
      executionsCount: 0,
    },
    {
      id: `ai_sell_water_${seedHint}`,
      resource: 'water',
      side: 'sell',
      threshold: Math.round(380 * sellScale),
      quantity: Math.round(240 * sellScale),
      enabled: true,
      executionsCount: 0,
    },
    {
      id: `ai_sell_wood_${seedHint}`,
      resource: 'wood',
      side: 'sell',
      threshold: Math.round(360 * sellScale),
      quantity: Math.round(220 * sellScale),
      enabled: true,
      executionsCount: 0,
    },
    {
      id: `ai_sell_stone_${seedHint}`,
      resource: 'stone',
      side: 'sell',
      threshold: Math.round(320 * sellScale),
      quantity: Math.round(200 * sellScale),
      enabled: true,
      executionsCount: 0,
    },
    {
      id: `ai_buy_wood_${seedHint}`,
      resource: 'wood',
      side: 'buy',
      threshold: 55,
      quantity: 80,
      enabled: true,
      executionsCount: 0,
    },
    {
      id: `ai_buy_stone_${seedHint}`,
      resource: 'stone',
      side: 'buy',
      threshold: 50,
      quantity: 80,
      enabled: true,
      executionsCount: 0,
    },
  ];
  return rules;
}

export function upsertAutoTradeRule(
  state: RtsMatchState,
  faction: Faction,
  input: {
    id?: string;
    resource: ResourceNodeKind;
    side: 'sell' | 'buy';
    threshold: number;
    quantity: number;
    enabled?: boolean;
  }
): { ok: boolean; reason?: string; rule?: AutoTradeRule } {
  const threshold = Math.round(Number(input.threshold) || 0);
  const quantity = Math.round(Number(input.quantity) || 0);
  if (threshold < 1 || threshold > 999999) {
    return { ok: false, reason: 'حد آستانه باید بین ۱ تا ۹۹۹٬۹۹۹ باشد.' };
  }
  if (quantity < 1 || quantity > 50000) {
    return { ok: false, reason: 'مقدار معامله باید بین ۱ تا ۵۰٬۰۰۰ باشد.' };
  }
  if (!state.factionAutoTradeRules) {
    state.factionAutoTradeRules = {} as Record<Faction, AutoTradeRule[]>;
  }
  const list = state.factionAutoTradeRules[faction] ?? [];
  const existingIdx = input.id ? list.findIndex((r) => r.id === input.id) : -1;
  if (existingIdx >= 0) {
    const updated: AutoTradeRule = {
      ...list[existingIdx],
      resource: input.resource,
      side: input.side,
      threshold,
      quantity,
      enabled: input.enabled ?? list[existingIdx].enabled,
    };
    list[existingIdx] = updated;
    state.factionAutoTradeRules[faction] = [...list];
    return { ok: true, rule: updated };
  }
  if (list.length >= 16) {
    return { ok: false, reason: 'حداکثر ۱۶ قرارداد خودکار فعال هم‌زمان مجاز است.' };
  }
  const created: AutoTradeRule = {
    id: input.id || nextId(state, 'atr'),
    resource: input.resource,
    side: input.side,
    threshold,
    quantity,
    enabled: input.enabled ?? true,
    executionsCount: 0,
  };
  state.factionAutoTradeRules[faction] = [...list, created];
  return { ok: true, rule: created };
}

export function toggleAutoTradeRule(state: RtsMatchState, faction: Faction, ruleId: string): boolean {
  const list = state.factionAutoTradeRules?.[faction];
  if (!list) return false;
  const target = list.find((r) => r.id === ruleId);
  if (!target) return false;
  target.enabled = !target.enabled;
  return true;
}

export function removeAutoTradeRule(state: RtsMatchState, faction: Faction, ruleId: string): boolean {
  const list = state.factionAutoTradeRules?.[faction];
  if (!list) return false;
  const next = list.filter((r) => r.id !== ruleId);
  if (next.length === list.length) return false;
  state.factionAutoTradeRules![faction] = next;
  return true;
}

export function setFactionAutoTradeRules(
  state: RtsMatchState,
  faction: Faction,
  rules: AutoTradeRule[]
): void {
  if (!state.factionAutoTradeRules) {
    state.factionAutoTradeRules = {} as Record<Faction, AutoTradeRule[]>;
  }
  const validRes = new Set<ResourceNodeKind>(['water', 'wheat', 'wood', 'stone']);
  const prevById = new Map((state.factionAutoTradeRules[faction] ?? []).map((r) => [r.id, r]));
  const sanitized: AutoTradeRule[] = [];
  for (const r of rules.slice(0, 16)) {
    if (!validRes.has(r.resource)) continue;
    const threshold = Math.max(1, Math.min(999999, Math.round(Number(r.threshold) || 0)));
    const quantity = Math.max(1, Math.min(50000, Math.round(Number(r.quantity) || 0)));
    const id = String(r.id || `atr_${sanitized.length}`).slice(0, 48);
    const prev = prevById.get(id);
    sanitized.push({
      id,
      resource: r.resource,
      side: r.side === 'buy' ? 'buy' : 'sell',
      threshold,
      quantity,
      enabled: Boolean(r.enabled),
      lastTriggeredAt: prev?.lastTriggeredAt,
      executionsCount: prev?.executionsCount ?? 0,
    });
  }
  state.factionAutoTradeRules[faction] = sanitized;
}

export function processAutoTradeContracts(state: RtsMatchState, cooldownSeconds = 1.5): number {
  if (!state.factionAutoTradeRules) return 0;
  let totalExecuted = 0;
  const factions: Faction[] = ['player', ...state.activeEnemyFactions];

  for (const faction of factions) {
    const castleAlive = state.buildings.some(
      (b) => b.faction === faction && b.kind === 'castle' && b.hp > 0
    );
    if (!castleAlive) continue;

    const rules = state.factionAutoTradeRules[faction];
    if (!rules || rules.length === 0) continue;

    const res = state.factionResources[faction];
    if (!res) continue;

    for (const rule of rules) {
      if (!rule.enabled) continue;
      if (
        rule.lastTriggeredAt !== undefined &&
        state.stats.elapsedSeconds - rule.lastTriggeredAt < cooldownSeconds
      ) {
        continue;
      }

      const currentStock = res[rule.resource] ?? 0;
      if (rule.side === 'sell') {
        if (currentStock < rule.threshold) continue;
        const sellQty = Math.min(rule.quantity, Math.floor(currentStock));
        if (sellQty < 1) continue;
        const tradeRes = tradeWithSystemMarket(state, faction, rule.resource, 'sell', sellQty, true);
        if (tradeRes.ok) {
          rule.lastTriggeredAt = state.stats.elapsedSeconds;
          rule.executionsCount = (rule.executionsCount ?? 0) + 1;
          totalExecuted += 1;
          if (faction === 'player') {
            state.lastEventMessage = `قرارداد فروش اتوماتیک: ${sellQty} واحد فروخته شد (+$${tradeRes.dollarsDelta}).`;
            state.lastEventCounter += 1;
          }
        }
      } else {
        if (currentStock > rule.threshold) continue;
        const tradeRes = tradeWithSystemMarket(state, faction, rule.resource, 'buy', rule.quantity, true);
        if (tradeRes.ok) {
          rule.lastTriggeredAt = state.stats.elapsedSeconds;
          rule.executionsCount = (rule.executionsCount ?? 0) + 1;
          totalExecuted += 1;
          if (faction === 'player') {
            state.lastEventMessage = `قرارداد خرید اتوماتیک: ${rule.quantity} واحد خریداری شد (-$${Math.abs(tradeRes.dollarsDelta)}).`;
            state.lastEventCounter += 1;
          }
        }
      }
    }
  }
  return totalExecuted;
}

const BASE_NAMES = [
  'پایگاه عقاب',
  'دژ رستم',
  'پایگاه البرز',
  'دژ کاوه',
  'پایگاه توفان',
  'پایگاه سیمرغ',
  'دژ زاگرس',
  'پایگاه سپهر',
  'پایگاه آذرخش',
  'دژ پارسیان',
  'پادگان آرش',
  'پایگاه خزر',
  'دژ سهند',
  'پایگاه شهاب',
  'پایگاه پیروز',
  'دژ دماوند',
  'پادگان تندر',
  'پایگاه سبلان',
  'دژ مهران',
  'پایگاه کیان',
];

export function createBuilding(
  state: RtsMatchState,
  kind: BuildingKind,
  faction: Faction,
  x: number,
  y: number,
  buildProgress = 1,
  dirOverride?: { dirX: number; dirY: number },
  customName?: string,
  lineOpts?: { angle?: number; prevSegmentId?: string | null }
): Building {
  const bp = BUILDING_BLUEPRINTS[kind];
  const meta = dirOverride ?? getFactionLayout(state, faction);
  const id = nextId(state, 'bld');
  const ownBarracksCount =
    kind === 'barracks'
      ? state.buildings.filter((b) => b.faction === faction && b.kind === 'barracks').length
      : 0;
  const factionSeedOffset = faction === 'player' ? 0 : faction.charCodeAt(faction.length - 1);
  const assignedName =
    customName ??
    (kind === 'barracks'
      ? BASE_NAMES[(ownBarracksCount * 3 + factionSeedOffset + state.nextIdCounter) % BASE_NAMES.length]
      : undefined);

  return {
    id,
    kind,
    faction,
    name: assignedName,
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
    angle: lineOpts?.angle,
    prevSegmentId: lineOpts?.prevSegmentId ?? null,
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
    windupDuration: kind === 'tank' ? 0.38 : kind === 'bomber' ? 0.24 : 0.12,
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
  factionNames?: Partial<Record<Faction, string>>
): EnemyCastleStatus[] {
  return activeEnemies.map((faction) => {
    const castles = buildings.filter((b) => b.faction === faction && b.kind === 'castle' && b.hp > 0);
    const totalHp = castles.reduce((sum, c) => sum + c.hp, 0);
    const totalMaxHp = castles.reduce((sum, c) => sum + c.maxHp, 0);
    return {
      faction,
      labelFa: factionNames?.[faction] || FACTION_META[faction].labelFa,
      color: FACTION_META[faction].color,
      crestId: factionCrests[faction] ?? 'crest1',
      doctrine: aiDoctrines[faction] ?? 'rush',
      hp: Math.max(0, Math.round(totalHp)),
      maxHp: totalMaxHp > 0 ? totalMaxHp : BUILDING_BLUEPRINTS.castle.maxHp,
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
  const enemyCount = clampEnemyCount(requestedEnemyCount ?? 3, 1, MAX_ENEMIES);

  const activeEnemyFactions = ENEMY_FACTIONS.slice(0, enemyCount);
  const { width: worldWidth, height: worldHeight } = getArenaDimensions(enemyCount);
  const terrainSeed = options?.mapSeed ?? generateRandomMapSeed();
  const rng = createSeededPrng(terrainSeed ^ 0x51f239);
  const difficulty: DifficultyLevel = 'hard';
  const playerCrestId: CrestId =
    options?.crestId && isValidCrestId(options.crestId) ? options.crestId : DEFAULT_CREST_ID;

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
  const factionAutoTradeRules = {} as Record<Faction, AutoTradeRule[]>;
  const aiTickTimers = {} as Record<EnemyFaction, number>;
  const aiWaveCounts = {} as Record<EnemyFaction, number>;
  const aiDiscoveredFactions = {} as Record<EnemyFaction, Faction[]>;
  const aiSearchSectors = {} as Record<EnemyFaction, number>;
  const aiDoctrines = {} as Record<EnemyFaction, AiDoctrine>;
  const aiBuildPlans = {} as Record<EnemyFaction, AiBuildPlan>;
  const diplomacyTerms = {} as Record<EnemyFaction, DiplomacyOfferTerms>;

  factionResources.player = defaultResources();
  factionDollars.player = 0;
  factionPopCap.player = 20;
  factionRationEfficiency.player = 1;
  factionAutoTradeRules.player = [];

  for (let i = 0; i < ENEMY_FACTIONS.length; i++) {
    const ef = ENEMY_FACTIONS[i];
    const doctrine = AI_DOCTRINES[Math.floor(rng() * AI_DOCTRINES.length)];
    aiDoctrines[ef] = doctrine;
    const fLayout = factionLayouts[ef] ?? FACTION_META[ef];
    aiBuildPlans[ef] = generateAiBuildPlan(rng, doctrine, fLayout.frontAngle);
    factionResources[ef] = defaultResources();
    factionDollars[ef] = 0;
    factionPopCap[ef] = 20;
    factionRationEfficiency[ef] = 1;
    factionAutoTradeRules[ef] = buildDefaultAiAutoTradeRules(doctrine, i + 1);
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
    factionNames,
    factionResources,
    factionDollars,
    factionPopCap,
    factionRationEfficiency,
    factionAutoTradeRules,
    aiDoctrines,
    pacts: [],
    diplomacyTerms,
    buildings: [],
    units: [],
    trees: terrain.trees,
    rivers: terrain.rivers,
    roads: terrain.roads,
    hills: terrain.hills,
    resourceNodes: terrain.resourceNodes,
    projectiles: [],
    missiles: [],
    placedMissiles: [],
    tacticalArcs: [],
    trainingQueue: [],
    selectedUnitIds: [],
    selectedBuildingId: null,
    selectedMissileId: null,
    activeBuildMode: null,
    activeMissileKind: null,
    deployBatchSize: 3,
    hitstopTimer: 0,
    cameraShake: 0,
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
      playerCastleHp: BUILDING_BLUEPRINTS.castle.maxHp,
      enemyCount,
      enemyCastlesAlive: enemyCount,
      enemyCastles: [],
      tensionPhase: 'skirmish',
      breathingRemainingSec: 0,
    },
    nextIdCounter: 100,
    lastEventMessage: `رندور · اقلیم ${terrain.palette.labelFa} · اقتصاد خود را توسعه دهید و برای دریافت دلار، منابع را در بازار بفروشید!`,
    lastEventCounter: 0,
  };

  const playerBarracks = spawnBaseForFaction(state, 'player', factionLayouts.player);

  for (const enemy of activeEnemyFactions) {
    spawnBaseForFaction(state, enemy, factionLayouts[enemy]);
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
    factionNames
  );
  state.stats.enemyCastlesAlive = state.stats.enemyCastles.filter((c) => c.hp > 0).length;
  state.selectedBuildingId = playerBarracks.id;
  return state;
}

export const CASTLE_TERRITORY_RADIUS = 660;
export const BARRACKS_TERRITORY_RADIUS = 480;
export const FLAG_BEARER_BASE_RADIUS = 165;
export const FLAG_BEARER_MAX_EXTRA_RADIUS = 360;
export const TERRITORY_NEUTRAL_GAP = 16;
export const BARRACKS_EXPANSION_REACH = 380;

function hashStringSeed(id: string): { sx: number; sy: number } {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return { sx: h & 0xffff, sy: (h >>> 16) & 0xffff };
}

export function computeFlagBearerRadius(state: RtsMatchState, unit: Unit): number {
  const castles = state.buildings.filter(
    (b) => b.faction === unit.faction && b.kind === 'castle' && b.hp > 0
  );
  const layout = getFactionLayout(state, unit.faction);
  let distFromCastle = Math.hypot(unit.x - layout.castleX, unit.y - layout.castleY);
  if (castles.length > 0) {
    distFromCastle = Infinity;
    for (const c of castles) {
      const d = Math.hypot(unit.x - c.x, unit.y - c.y);
      if (d < distFromCastle) distFromCastle = d;
    }
  }
  const forwardBonus = Math.min(
    FLAG_BEARER_MAX_EXTRA_RADIUS,
    Math.max(0, (distFromCastle - 160) * 0.14)
  );
  return FLAG_BEARER_BASE_RADIUS + forwardBonus;
}

export function getHubOrganicRadius(
  baseR: number,
  terrainSeed: number,
  hubX: number,
  hubY: number,
  theta: number
): number {
  const h1 = ((terrainSeed ^ (Math.round(hubX) * 73856093) ^ (Math.round(hubY) * 19349663)) >>> 0) % 628;
  const h2 = ((terrainSeed * 31 + Math.round(hubX) * 17 + Math.round(hubY) * 53) >>> 0) % 628;
  const p1 = h1 / 100;
  const p2 = h2 / 100;
  const p3 = ((h1 + h2) % 628) / 100;
  const wave =
    0.11 * Math.sin(3 * theta + p1) +
    0.07 * Math.cos(5 * theta + p2) +
    0.04 * Math.sin(7 * theta + p3);
  return baseR * (1 + wave);
}

export function getFactionTerritoryMargin(
  state: RtsMatchState,
  faction: Faction,
  x: number,
  y: number
): number {
  let best = -Infinity;
  for (const b of state.buildings) {
    if (b.faction !== faction || b.hp <= 0) continue;
    if (b.kind !== 'castle' && b.kind !== 'barracks' && b.kind !== 'planted_flag') continue;
    const baseR =
      b.kind === 'castle'
        ? CASTLE_TERRITORY_RADIUS
        : b.kind === 'barracks'
          ? BARRACKS_TERRITORY_RADIUS
          : (b.territoryRadius ?? FLAG_BEARER_BASE_RADIUS);
    const dx = x - b.x;
    const dy = y - b.y;
    const dist = Math.hypot(dx, dy);
    const theta = Math.atan2(dy, dx);
    const seedX = b.kind === 'planted_flag' && b.territorySeedX !== undefined ? b.territorySeedX : b.x;
    const seedY = b.kind === 'planted_flag' && b.territorySeedY !== undefined ? b.territorySeedY : b.y;
    const hubR = getHubOrganicRadius(baseR, state.terrainSeed, seedX, seedY, theta);
    const margin = hubR - dist;
    if (margin > best) best = margin;
  }
  for (const u of state.units) {
    if (u.isDead || u.faction !== faction || u.kind !== 'flag_bearer') continue;
    const flagBaseR = computeFlagBearerRadius(state, u);
    const dx = x - u.x;
    const dy = y - u.y;
    const dist = Math.hypot(dx, dy);
    const theta = Math.atan2(dy, dx);
    const { sx, sy } = hashStringSeed(u.id);
    const hubR = getHubOrganicRadius(flagBaseR, state.terrainSeed, sx, sy, theta);
    const margin = hubR - dist;
    if (margin > best) best = margin;
  }
  return best;
}

export function computeFactionTerritoryArea(
  state: RtsMatchState,
  faction: Faction,
  step = 96
): number {
  let cells = 0;
  for (let y = step * 0.5; y < state.worldHeight; y += step) {
    for (let x = step * 0.5; x < state.worldWidth; x += step) {
      if (isPointInFactionTerritory(state, faction, x, y)) {
        cells += 1;
      }
    }
  }
  return cells * step * step;
}

export function getBestEnemyTerritoryMargin(
  state: RtsMatchState,
  faction: Faction,
  x: number,
  y: number
): number {
  let best = -Infinity;
  const candidates: Faction[] = ['player', ...state.activeEnemyFactions];
  for (const other of candidates) {
    if (other === faction) continue;
    const m = getFactionTerritoryMargin(state, other, x, y);
    if (m > best) best = m;
  }
  return best;
}

export function isPointInFactionTerritory(
  state: RtsMatchState,
  faction: Faction,
  x: number,
  y: number
): boolean {
  const ownMargin = getFactionTerritoryMargin(state, faction, x, y);
  if (ownMargin < 0) return false;
  const enemyMargin = getBestEnemyTerritoryMargin(state, faction, x, y);
  if (enemyMargin < 0) return true;
  return ownMargin >= enemyMargin + TERRITORY_NEUTRAL_GAP;
}

export function isPointInAnyEnemyTerritory(
  state: RtsMatchState,
  faction: Faction,
  x: number,
  y: number
): boolean {
  const enemyMargin = getBestEnemyTerritoryMargin(state, faction, x, y);
  if (enemyMargin < 0) return false;
  const ownMargin = getFactionTerritoryMargin(state, faction, x, y);
  if (ownMargin < 0) return true;
  return enemyMargin >= ownMargin - TERRITORY_NEUTRAL_GAP;
}

export function canExpandFrontierBarracksAt(
  state: RtsMatchState,
  faction: Faction,
  x: number,
  y: number
): boolean {
  const enemyMargin = getBestEnemyTerritoryMargin(state, faction, x, y);
  if (enemyMargin >= -40) return false;
  const ownMargin = getFactionTerritoryMargin(state, faction, x, y);
  return ownMargin >= -BARRACKS_EXPANSION_REACH;
}

export interface FactionWorkforceStats {
  popCap: number;
  workerPop: number;
  militaryPop: number;
  usedPop: number;
  freePop: number;
  workforceEfficiency: number;
}

export function computeFactionWorkforceStats(
  buildings: Building[],
  units: Unit[],
  trainingQueue: TrainingOrder[],
  faction: Faction
): FactionWorkforceStats {
  const popCap = computePopCap(buildings, faction);
  let farms = 0;
  let quarries = 0;
  for (const b of buildings) {
    if (b.faction !== faction || b.hp <= 0) continue;
    if (b.kind === 'farm') farms += 1;
    else if (b.kind === 'quarry') quarries += 1;
  }
  const workerPop = farms * WORKERS_PER_FARM + quarries * WORKERS_PER_QUARRY;
  const queued = trainingQueue.filter((q) => q.faction === faction).length;
  const militaryPop = countFactionUnits(units, faction) + queued;
  const usedPop = workerPop + militaryPop;
  const freePop = Math.max(0, popCap - usedPop);
  const availableForWorkers = Math.max(0, popCap - militaryPop);
  const workforceEfficiency =
    workerPop <= 0 ? 1 : Math.max(0.2, Math.min(1, availableForWorkers / workerPop));
  return {
    popCap,
    workerPop,
    militaryPop,
    usedPop,
    freePop,
    workforceEfficiency,
  };
}

function connectSettlementRoadSegments(state: RtsMatchState, newBuilding: Building): void {
  if (
    newBuilding.kind !== 'house' &&
    newBuilding.kind !== 'apartment' &&
    newBuilding.kind !== 'quarry'
  ) {
    return;
  }
  if (!state.roads) state.roads = [];
  const settlementKinds = new Set<BuildingKind>([
    'house',
    'apartment',
    'quarry',
    'farm',
    'barracks',
    'castle',
  ]);
  const neighbors = state.buildings
    .filter(
      (b) =>
        b.id !== newBuilding.id &&
        b.faction === newBuilding.faction &&
        b.hp > 0 &&
        settlementKinds.has(b.kind)
    )
    .map((b) => ({ b, dist: Math.hypot(b.x - newBuilding.x, b.y - newBuilding.y) }))
    .filter((item) => item.dist >= 32 && item.dist <= 580)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, 2);

  for (const { b } of neighbors) {
    const x1 = Math.round(b.x);
    const y1 = Math.round(b.y);
    const x2 = Math.round(newBuilding.x);
    const y2 = Math.round(newBuilding.y);
    const alreadyConnected = state.roads.some((r) => {
      if (r.points.length < 2) return false;
      const p0 = r.points[0];
      const p1 = r.points[r.points.length - 1];
      const dForward = Math.hypot(p0.x - x1, p0.y - y1) + Math.hypot(p1.x - x2, p1.y - y2);
      const dReverse = Math.hypot(p0.x - x2, p0.y - y2) + Math.hypot(p1.x - x1, p1.y - y1);
      return dForward < 28 || dReverse < 28;
    });
    if (!alreadyConnected) {
      state.roads.push({
        id: nextId(state, 'rd'),
        kind: 'seamless',
        width: 22,
        points: [
          { x: x1, y: y1 },
          { x: x2, y: y2 },
        ],
      });
    }
  }
}

export function isValidBuildLocation(
  state: RtsMatchState,
  kind: BuildingKind,
  faction: Faction,
  x: number,
  y: number
): boolean {
  const bp = BUILDING_BLUEPRINTS[kind];
  const margin = 64;
  if (x < margin || x > state.worldWidth - margin || y < margin || y > state.worldHeight - margin) {
    return false;
  }

  if (kind !== 'trench') {
    // Nobody may construct inside another faction's organic territory
    if (isPointInAnyEnemyTerritory(state, faction, x, y)) {
      return false;
    }

    // Only barracks can pioneer into unclaimed neutral land (+380px frontier reach);
    // all other non-trench buildings must remain strictly inside the faction's own organic borders.
    const inOwnTerritory = isPointInFactionTerritory(state, faction, x, y);
    if (kind === 'barracks') {
      if (!inOwnTerritory && !canExpandFrontierBarracksAt(state, faction, x, y)) {
        return false;
      }
    } else if (!inOwnTerritory) {
      return false;
    }
  }

  for (const n of state.resourceNodes) {
    if (n.remaining <= 0) continue;
    if (Math.hypot(n.x - x, n.y - y) < n.radius + 22) {
      return false;
    }
  }

  for (const b of state.buildings) {
    if (b.hp <= 0) continue;
    const isLineFort = (kind === 'wall' || kind === 'trench') && (b.kind === 'wall' || b.kind === 'trench');
    if (isLineFort) {
      const minCenterDist = kind === b.kind ? 24 : 32;
      if (Math.hypot(b.x - x, b.y - y) < minCenterDist) {
        return false;
      }
      continue;
    }
    const minDx = (b.width + bp.width) * 0.54;
    const minDy = (b.height + bp.height) * 0.54;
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
  y: number,
  keepBuildMode = false,
  lineOpts?: { angle?: number; prevSegmentId?: string | null }
): { ok: boolean; reason?: string; building?: Building } {
  if (kind === 'castle' || kind === 'planted_flag') {
    return {
      ok: false,
      reason: 'برای کاشت پرچم ثابت یا ساخت قلعه جدید، از پرچمدار استفاده کنید.',
    };
  }
  const resources = state.factionResources[faction];
  const dollars = state.factionDollars[faction] ?? 0;
  const bp = BUILDING_BLUEPRINTS[kind];
  if (resources.wood < bp.woodCost || resources.stone < bp.stoneCost) {
    return { ok: false, reason: 'چوب یا سنگ کافی برای ساخت‌وساز ندارید.' };
  }
  const usdCost = getBuildingDollarCost(kind, state.mode);
  if (dollars < usdCost) {
    return {
      ok: false,
      reason: `دلار بازی کافی نیست (هزینه ساخت: ${formatGameDollars(usdCost, state.mode)}). از بازار منابع بفروشید!`,
    };
  }

  if (kind === 'farm' || kind === 'quarry') {
    const requiredWorkers = kind === 'farm' ? WORKERS_PER_FARM : WORKERS_PER_QUARRY;
    const wf = computeFactionWorkforceStats(state.buildings, state.units, state.trainingQueue, faction);
    if (wf.freePop < requiredWorkers) {
      return {
        ok: false,
        reason: `جمعیت آزاد کافی نیست (نیاز به ${requiredWorkers} کارگر؛ خانه یا برج مسکونی بسازید).`,
      };
    }
  }

  if (!isValidBuildLocation(state, kind, faction, x, y)) {
    return {
      ok: false,
      reason:
        kind === 'trench'
          ? 'این موقعیت خارج از محدوده نقشه یا روی سازه/منبع دیگری قرار دارد.'
          : kind === 'barracks'
            ? 'این موقعیت داخل قلمرو دشمن یا بسیار دور از مرزهای شماست.'
            : 'این موقعیت خارج از مرز قلمرو شما یا روی ساختمان دیگر است.',
    };
  }
  const deducted = deductBuildingFull(resources, dollars, kind, state.mode);
  state.factionResources[faction] = deducted.resources;
  state.factionDollars[faction] = deducted.dollars;

  if (state.trees?.length) {
    state.trees = state.trees.filter(
      (t) => Math.hypot(t.x - x, t.y - y) > Math.max(bp.width, bp.height) * 0.58
    );
  }

  if (faction === 'player') {
    state.stats.buildingsConstructed += 1;
    state.lastEventMessage = `${bp.labelFa} ساخته شد.`;
    state.lastEventCounter += 1;
    if (!keepBuildMode) {
      state.activeBuildMode = null;
    }
  }

  const layout = getFactionLayout(state, faction);
  const building = createBuilding(state, kind, faction, x, y, 0.28, layout, undefined, lineOpts);
  state.buildings.push(building);
  state.factionPopCap[faction] = computePopCap(state.buildings, faction);
  connectSettlementRoadSegments(state, building);

  if (faction === 'player' && kind === 'barracks') {
    state.selectedBuildingId = building.id;
  }
  return { ok: true, building };
}

export function plantFlagFromBearer(
  state: RtsMatchState,
  unitId: string,
  faction: Faction = 'player'
): { ok: boolean; reason?: string; building?: Building } {
  const unit = state.units.find(
    (u) => u.id === unitId && u.faction === faction && !u.isDead && u.kind === 'flag_bearer'
  );
  if (!unit) {
    return { ok: false, reason: 'پرچمدار فعالی انتخاب نشده است.' };
  }

  const px = Math.max(52, Math.min(state.worldWidth - 52, unit.x));
  const py = Math.max(52, Math.min(state.worldHeight - 52, unit.y));

  for (const n of state.resourceNodes) {
    if (n.remaining <= 0) continue;
    if (Math.hypot(n.x - px, n.y - py) < n.radius + 16) {
      return { ok: false, reason: 'روی منبع طبیعی نمی‌توان پرچم کاشت؛ کمی کنارتر بروید.' };
    }
  }

  for (const b of state.buildings) {
    if (b.hp <= 0) continue;
    if (b.kind === 'trench' || b.kind === 'wall') continue;
    const minDist =
      b.kind === 'planted_flag' ? 38 : Math.max(b.width, b.height) * 0.54;
    if (Math.hypot(b.x - px, b.y - py) < minDist) {
      return { ok: false, reason: 'این نقطه روی سازه دیگری قرار دارد؛ کمی جابه‌جا شوید.' };
    }
  }

  const lockedRadius = computeFlagBearerRadius(state, unit);
  const { sx, sy } = hashStringSeed(unit.id);
  const layout = getFactionLayout(state, faction);
  const flagBld = createBuilding(state, 'planted_flag', faction, px, py, 1, layout);
  flagBld.territoryRadius = lockedRadius;
  flagBld.territorySeedX = sx;
  flagBld.territorySeedY = sy;

  if (state.trees?.length) {
    state.trees = state.trees.filter((t) => Math.hypot(t.x - px, t.y - py) > 28);
  }

  state.buildings.push(flagBld);
  state.units = state.units.filter((u) => u.id !== unit.id);
  state.selectedUnitIds = state.selectedUnitIds.filter((id) => id !== unit.id);

  if (faction === 'player') {
    state.stats.buildingsConstructed += 1;
    state.selectedBuildingId = flagBld.id;
    state.lastEventMessage =
      'پرچم ثابت در زمین کاشته شد! متراژ قلمرو تا زمان نابودی این پرچم توسط دشمن ثابت می‌ماند.';
    state.lastEventCounter += 1;
  }

  return { ok: true, building: flagBld };
}

export function buildCastleFromBearer(
  state: RtsMatchState,
  unitId: string,
  faction: Faction = 'player'
): { ok: boolean; reason?: string; building?: Building } {
  const unit = state.units.find(
    (u) => u.id === unitId && u.faction === faction && !u.isDead && u.kind === 'flag_bearer'
  );
  if (!unit) {
    return { ok: false, reason: 'پرچمدار فعالی انتخاب نشده است.' };
  }

  const res = state.factionResources[faction];
  const dollars = state.factionDollars[faction] ?? 0;
  if (
    dollars < FLAG_CASTLE_DOLLAR_COST ||
    res.wood < FLAG_CASTLE_WOOD_COST ||
    res.stone < FLAG_CASTLE_STONE_COST
  ) {
    return {
      ok: false,
      reason: `برای ساخت قلعه توسط پرچمدار به ${formatGameDollars(FLAG_CASTLE_DOLLAR_COST, state.mode)}، ${FLAG_CASTLE_WOOD_COST} چوب و ${FLAG_CASTLE_STONE_COST} سنگ نیاز دارید.`,
    };
  }

  const px = Math.max(92, Math.min(state.worldWidth - 92, unit.x));
  const py = Math.max(92, Math.min(state.worldHeight - 92, unit.y));

  if (isPointInAnyEnemyTerritory(state, faction, px, py)) {
    return { ok: false, reason: 'درون قلمرو دشمن نمی‌توان قلعه ساخت.' };
  }

  const castleBp = BUILDING_BLUEPRINTS.castle;
  for (const n of state.resourceNodes) {
    if (n.remaining <= 0) continue;
    if (Math.hypot(n.x - px, n.y - py) < n.radius + 36) {
      return { ok: false, reason: 'پرچمدار روی منبع طبیعی است؛ برای ساخت قلعه به زمین باز بروید.' };
    }
  }

  for (const b of state.buildings) {
    if (b.hp <= 0) continue;
    const minDx = (b.width + castleBp.width) * 0.52;
    const minDy = (b.height + castleBp.height) * 0.52;
    if (Math.abs(b.x - px) < minDx && Math.abs(b.y - py) < minDy) {
      return { ok: false, reason: 'فضای کافی در اطراف پرچمدار نیست؛ به محل بازتری حرکت کنید.' };
    }
  }

  state.factionDollars[faction] = Math.round((dollars - FLAG_CASTLE_DOLLAR_COST) * 100) / 100;
  res.wood = Math.max(0, res.wood - FLAG_CASTLE_WOOD_COST);
  res.stone = Math.max(0, res.stone - FLAG_CASTLE_STONE_COST);

  if (state.trees?.length) {
    state.trees = state.trees.filter(
      (t) => Math.hypot(t.x - px, t.y - py) > castleBp.width * 0.62
    );
  }

  const layout = getFactionLayout(state, faction);
  const castle = createBuilding(state, 'castle', faction, px, py, 0.35, layout);
  state.buildings.push(castle);
  state.units = state.units.filter((u) => u.id !== unit.id);
  state.selectedUnitIds = state.selectedUnitIds.filter((id) => id !== unit.id);
  state.factionPopCap[faction] = computePopCap(state.buildings, faction);
  connectSettlementRoadSegments(state, castle);

  if (faction === 'player') {
    state.stats.buildingsConstructed += 1;
    state.selectedBuildingId = castle.id;
    state.lastEventMessage = 'قلعه جدید توسط پرچمدار در جبهه ساخته شد!';
    state.lastEventCounter += 1;
  }

  return { ok: true, building: castle };
}

export function demolishBuilding(
  state: RtsMatchState,
  buildingId: string,
  faction: Faction
): { ok: boolean; reason?: string } {
  const target = state.buildings.find((b) => b.id === buildingId && b.hp > 0);
  if (!target) {
    return { ok: false, reason: 'سازه مورد نظر یافت نشد.' };
  }
  if (target.faction !== faction) {
    return { ok: false, reason: 'فقط سازه‌های خودتان قابل تخریب هستند.' };
  }
  if (target.kind === 'castle') {
    return { ok: false, reason: 'قلعه فرماندهی قابل تخریب نیست.' };
  }

  const bp = BUILDING_BLUEPRINTS[target.kind];
  const usdCost = getBuildingDollarCost(target.kind, state.mode);
  const res = state.factionResources[faction];
  res.wood += Math.round(bp.woodCost * 0.45);
  res.stone += Math.round(bp.stoneCost * 0.45);
  state.factionDollars[faction] =
    Math.round(((state.factionDollars[faction] ?? 0) + usdCost * 0.35) * 100) / 100;

  target.hp = 0;
  state.buildings = state.buildings.filter((b) => b.hp > 0);
  state.trainingQueue = state.trainingQueue.filter((q) => q.barracksId !== buildingId);
  if (state.selectedBuildingId === buildingId) {
    state.selectedBuildingId = null;
  }
  state.factionPopCap[faction] = computePopCap(state.buildings, faction);

  if (faction === 'player') {
    state.lastEventMessage =
      target.kind === 'planted_flag'
        ? 'پرچم ثابت جمع‌آوری شد و متراژ اضافی آن برداشته شد.'
        : `${bp.labelFa} تخریب شد و بخشی از هزینه بازگشت.`;
    state.lastEventCounter += 1;
  }
  return { ok: true };
}

export function isValidMissilePadLocation(
  state: RtsMatchState,
  faction: Faction,
  x: number,
  y: number
): boolean {
  const margin = 64;
  if (x < margin || x > state.worldWidth - margin || y < margin || y > state.worldHeight - margin) {
    return false;
  }
  if (!isPointInFactionTerritory(state, faction, x, y)) {
    return false;
  }
  for (const n of state.resourceNodes) {
    if (n.remaining <= 0) continue;
    if (Math.hypot(n.x - x, n.y - y) < n.radius + 26) {
      return false;
    }
  }
  for (const b of state.buildings) {
    if (b.hp <= 0) continue;
    if (Math.abs(b.x - x) < b.width * 0.5 + 28 && Math.abs(b.y - y) < b.height * 0.5 + 28) {
      return false;
    }
  }
  for (const pm of state.placedMissiles ?? []) {
    if (pm.hp <= 0) continue;
    if (Math.hypot(pm.x - x, pm.y - y) < 48) {
      return false;
    }
  }
  return true;
}

export function placeMissilePad(
  state: RtsMatchState,
  kind: MissileKind,
  faction: Faction,
  x: number,
  y: number
): { ok: boolean; reason?: string; pad?: PlacedMissile } {
  const castle = state.buildings.find(
    (b) => b.faction === faction && b.kind === 'castle' && b.hp > 0
  );
  if (!castle) {
    return { ok: false, reason: 'قلعه فرماندهی فعال نیست.' };
  }
  const bp = MISSILE_BLUEPRINTS[kind];
  const dollars = state.factionDollars[faction] ?? 0;
  if (dollars < bp.costDollars) {
    return {
      ok: false,
      reason: `دلار کافی نیست (هزینه استقرار موشک: $${bp.costDollars.toLocaleString('en-US')}).`,
    };
  }
  if (!isValidMissilePadLocation(state, faction, x, y)) {
    return {
      ok: false,
      reason: 'محل استقرار موشک باید داخل قلمرو خودتان و دور از ساختمان‌ها باشد.',
    };
  }

  state.factionDollars[faction] = Math.round((dollars - bp.costDollars) * 100) / 100;
  if (!state.placedMissiles) state.placedMissiles = [];
  const pad: PlacedMissile = {
    id: nextId(state, 'mpad'),
    kind,
    faction,
    x: Math.round(x),
    y: Math.round(y),
    hp: 220,
    maxHp: 220,
    radius: 22,
  };
  state.placedMissiles.push(pad);

  if (faction === 'player') {
    state.activeMissileKind = null;
    state.selectedMissileId = pad.id;
    state.selectedUnitIds = [];
    state.selectedBuildingId = null;
    state.lastEventMessage = `${bp.labelFa} مستقر شد! اکنون روی هدف کلیک کنید تا شلیک شود.`;
    state.lastEventCounter += 1;
  }
  return { ok: true, pad };
}

export function findFriendlyPlacedMissileAt(
  state: RtsMatchState,
  wx: number,
  wy: number,
  faction: Faction = 'player',
  hitRadius = 34
): PlacedMissile | null {
  let best: PlacedMissile | null = null;
  let bestDist = Infinity;
  for (const pm of state.placedMissiles ?? []) {
    if (pm.faction !== faction || pm.hp <= 0) continue;
    const d = Math.hypot(pm.x - wx, pm.y - wy);
    if (d <= hitRadius && d < bestDist) {
      bestDist = d;
      best = pm;
    }
  }
  return best;
}

export function firePlacedMissile(
  state: RtsMatchState,
  padId: string,
  faction: Faction,
  targetX: number,
  targetY: number
): { ok: boolean; reason?: string; missile?: ActiveMissile } {
  const pad = (state.placedMissiles ?? []).find(
    (pm) => pm.id === padId && pm.faction === faction && pm.hp > 0
  );
  if (!pad) {
    return { ok: false, reason: 'سکوی موشک فعال یافت نشد.' };
  }
  const bp = MISSILE_BLUEPRINTS[pad.kind];
  const tx = Math.max(40, Math.min(state.worldWidth - 40, targetX));
  const ty = Math.max(40, Math.min(state.worldHeight - 40, targetY));
  const dist = Math.hypot(tx - pad.x, ty - pad.y);
  if (dist > bp.rangeKm) {
    return {
      ok: false,
      reason: `هدف خارج از برد ${bp.rangeKm.toLocaleString('en-US')} کیلومتری این موشک است.`,
    };
  }

  state.placedMissiles = (state.placedMissiles ?? []).filter((pm) => pm.id !== pad.id);
  if (state.selectedMissileId === pad.id) {
    state.selectedMissileId = null;
  }

  const norm = Math.max(1, dist);
  const startY = pad.y - 12;
  const vx = ((tx - pad.x) / norm) * bp.speed;
  const vy = ((ty - startY) / norm) * bp.speed;

  if (!state.missiles) state.missiles = [];
  const missile: ActiveMissile = {
    id: nextId(state, 'msl'),
    kind: pad.kind,
    faction,
    x: pad.x,
    y: startY,
    startX: pad.x,
    startY,
    targetX: tx,
    targetY: ty,
    vx,
    vy,
    speed: bp.speed,
    blastRadius: bp.blastRadius,
    unitDamage: bp.unitDamage,
    buildingDamage: bp.buildingDamage,
    progress: 0,
  };
  state.missiles.push(missile);

  if (faction === 'player') {
    state.activeMissileKind = null;
    state.lastEventMessage = `${bp.labelFa} از سکو به سمت هدف شلیک شد!`;
    state.lastEventCounter += 1;
  }
  return { ok: true, missile };
}

export function launchMissile(
  state: RtsMatchState,
  kind: MissileKind,
  faction: Faction,
  targetX: number,
  targetY: number
): { ok: boolean; reason?: string; missile?: ActiveMissile } {
  const castle = state.buildings.find(
    (b) => b.faction === faction && b.kind === 'castle' && b.hp > 0
  );
  if (!castle) {
    return { ok: false, reason: 'قلعه فرماندهی فعال نیست.' };
  }
  const layout = getFactionLayout(state, faction);
  let padX = castle.x + layout.dirX * 145;
  let padY = castle.y + layout.dirY * 45;
  let foundPadSpot = false;
  for (let r = 120; r <= 340 && !foundPadSpot; r += 55) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
      const cx = castle.x + Math.cos(a) * r;
      const cy = castle.y + Math.sin(a) * r;
      if (isValidMissilePadLocation(state, faction, cx, cy)) {
        padX = cx;
        padY = cy;
        foundPadSpot = true;
        break;
      }
    }
  }
  const placed = placeMissilePad(state, kind, faction, padX, padY);
  if (!placed.ok || !placed.pad) {
    return { ok: false, reason: placed.reason };
  }
  const fired = firePlacedMissile(state, placed.pad.id, faction, targetX, targetY);
  if (!fired.ok) {
    // Refund and clean up pad if direct launch target was out of range
    state.placedMissiles = (state.placedMissiles ?? []).filter((pm) => pm.id !== placed.pad!.id);
    state.factionDollars[faction] =
      Math.round(((state.factionDollars[faction] ?? 0) + MISSILE_BLUEPRINTS[kind].costDollars) * 100) /
      100;
    if (state.selectedMissileId === placed.pad.id) {
      state.selectedMissileId = null;
    }
  }
  return fired;
}

export function transferUnitsToAlliedBase(
  state: RtsMatchState,
  unitIds: string[],
  targetBuildingId: string,
  actorFaction: Faction = 'player'
): { ok: boolean; count: number; reason?: string } {
  const targetBld = state.buildings.find(
    (b) => b.id === targetBuildingId && b.hp > 0 && b.kind === 'barracks'
  );
  if (!targetBld) {
    return { ok: false, count: 0, reason: 'پادگان مقصد معتبر نیست.' };
  }
  if (targetBld.faction === actorFaction) {
    return { ok: false, count: 0, reason: 'این پادگان متعلق به خودتان است.' };
  }
  if (areFactionsHostile(state, actorFaction, targetBld.faction)) {
    return { ok: false, count: 0, reason: 'ابتدا با این فرمانده پیمان صلح یا هم‌پیمانی ببندید.' };
  }

  const moving = state.units.filter(
    (u) => unitIds.includes(u.id) && u.faction === actorFaction && !u.isDead
  );
  if (moving.length === 0) {
    return { ok: false, count: 0, reason: 'ابتدا نیروهای خود را انتخاب کنید.' };
  }

  // Instant 0-second transfer: remove from sender immediately and spawn at allied barracks
  const movingIds = new Set(moving.map((u) => u.id));
  state.units = state.units.filter((u) => !movingIds.has(u.id));
  state.selectedUnitIds = state.selectedUnitIds.filter((id) => !movingIds.has(id));

  const allyLayout = getFactionLayout(state, targetBld.faction);
  moving.forEach((srcUnit, idx) => {
    const spreadAng = (idx / Math.max(1, moving.length)) * Math.PI * 2;
    const spawnX = Math.max(
      40,
      Math.min(state.worldWidth - 40, targetBld.x + allyLayout.dirX * 68 + Math.cos(spreadAng) * 26)
    );
    const spawnY = Math.max(
      40,
      Math.min(state.worldHeight - 40, targetBld.y + Math.sin(spreadAng) * 32)
    );
    const deployed = createUnit(
      state,
      srcUnit.kind,
      targetBld.faction,
      spawnX,
      spawnY,
      srcUnit.role,
      allyLayout.frontAngle
    );
    deployed.hp = Math.min(deployed.maxHp, Math.max(1, srcUnit.hp));
    deployed.targetX = Math.max(40, Math.min(state.worldWidth - 40, targetBld.rallyX + Math.cos(spreadAng) * 28));
    deployed.targetY = Math.max(40, Math.min(state.worldHeight - 40, targetBld.rallyY + Math.sin(spreadAng) * 28));
    deployed.hasMoveOrder = true;
    deployed.transferTargetBuildingId = null;
    deployed.transferTargetFaction = null;
    state.units.push(deployed);
  });

  if (actorFaction === 'player' || targetBld.faction === 'player') {
    const allyName = state.factionNames?.[targetBld.faction] ?? FACTION_META[targetBld.faction].labelFa;
    const baseLabel = targetBld.name || BUILDING_BLUEPRINTS.barracks.labelFa;
    state.lastEventMessage = `${moving.length} نیرو فوراً (۰ ثانیه) به ${baseLabel} (${allyName}) منتقل و مستقر شدند.`;
    state.lastEventCounter += 1;
  }
  return { ok: true, count: moving.length };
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
      : faction === 'player'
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
    if (readyBarracks.length === 1 || faction === 'player') {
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

  if (faction === 'player') {
    state.selectedBuildingId = barracks.id;
  }

  const wf = computeFactionWorkforceStats(state.buildings, state.units, state.trainingQueue, faction);

  let queued = 0;
  for (let i = 0; i < count; i++) {
    if (wf.usedPop + queued >= wf.popCap) {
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

  if (queued > 0 && faction === 'player') {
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
  faction: Faction = 'player',
  extraRadius = 10
): Unit | null {
  let bestUnit: Unit | null = null;
  let bestDist = Infinity;
  for (const u of state.units) {
    if (u.faction !== faction || u.isDead) continue;
    const hitRadius = Math.max(u.radius + extraRadius, 20);
    let d = Math.hypot(u.x - wx, u.y - wy);
    if (u.kind === 'flag_bearer') {
      const bannerDist = Math.hypot(u.x + 14 - wx, u.y - 16 - wy);
      d = Math.min(d, bannerDist);
    }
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
  faction: Faction = 'player'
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
    u.transferTargetBuildingId = null;
    u.transferTargetFaction = null;
  });
}

function updateResourceEconomy(state: RtsMatchState, dt: number): void {
  ensureStaticEnvGrids(state);

  ecoHasCastle.fill(0);
  ecoDWater.fill(0);
  ecoDWheat.fill(0);
  ecoDWood.fill(0);
  ecoDStone.fill(0);
  ecoUnitCount.fill(0);
  ecoQueuedCount.fill(0);
  ecoFarms.fill(0);
  ecoQuarries.fill(0);
  ecoPopCap.fill(0);
  ecoWorkforceEff.fill(1);

  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.hp <= 0) continue;
    const fi = FACTION_INDEX[b.faction];
    if (b.kind === 'castle') ecoHasCastle[fi] = 1;
    else if (b.kind === 'farm') ecoFarms[fi] += 1;
    else if (b.kind === 'quarry') ecoQuarries[fi] += 1;
    if (b.buildProgress >= 1) {
      ecoPopCap[fi] += BUILDING_BLUEPRINTS[b.kind].popBonus;
    }
  }

  for (let i = 0; i < state.trainingQueue.length; i++) {
    const fi = FACTION_INDEX[state.trainingQueue[i].faction];
    ecoQueuedCount[fi] += 1;
  }

  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    if (u.isDead) continue;
    ecoUnitCount[FACTION_INDEX[u.faction]] += 1;
  }

  const activeFactions: Faction[] = ['player', ...state.activeEnemyFactions];
  for (let k = 0; k < activeFactions.length; k++) {
    const fi = FACTION_INDEX[activeFactions[k]];
    const cap = Math.max(8, ecoPopCap[fi]);
    ecoPopCap[fi] = cap;
    const workerPop = ecoFarms[fi] * WORKERS_PER_FARM + ecoQuarries[fi] * WORKERS_PER_QUARRY;
    const militaryPop = ecoUnitCount[fi] + ecoQueuedCount[fi];
    const availForWorkers = Math.max(0, cap - militaryPop);
    ecoWorkforceEff[fi] =
      workerPop <= 0 ? 1 : Math.max(0.2, Math.min(1, availForWorkers / workerPop));
  }

  const nodes = state.resourceNodes;
  const trees = state.trees;
  const nodeBuf = nodeGrid.getResultBuffer();
  const treeBuf = treeGrid.getResultBuffer();

  // Single pass over buildings for income + spatial synergy lookup
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.hp <= 0 || b.buildProgress < 1) continue;
    const fi = FACTION_INDEX[b.faction];
    if (!ecoHasCastle[fi]) continue;

    const bp = BUILDING_BLUEPRINTS[b.kind];
    let mult = 1.0;
    if (b.kind === 'farm' || b.kind === 'quarry') {
      let nearNode = false;
      const nCount = nodeGrid.queryRadius(b.x, b.y, 220);
      for (let j = 0; j < nCount; j++) {
        const n = nodes[nodeBuf[j]];
        if (n.remaining <= 0) continue;
        if (
          ((b.kind === 'farm' && (n.kind === 'water' || n.kind === 'wheat')) ||
            (b.kind === 'quarry' && (n.kind === 'wood' || n.kind === 'stone'))) &&
          Math.hypot(n.x - b.x, n.y - b.y) < 220
        ) {
          nearNode = true;
          break;
        }
      }
      let nearTree = false;
      if (!nearNode && b.kind === 'quarry' && trees && trees.length > 0) {
        const tCount = treeGrid.queryRadius(b.x, b.y, 180);
        for (let j = 0; j < tCount; j++) {
          const t = trees[treeBuf[j]];
          if (Math.hypot(t.x - b.x, t.y - b.y) < 180) {
            nearTree = true;
            break;
          }
        }
      }
      if (nearNode || nearTree) mult *= 1.65;
      mult *= ecoWorkforceEff[fi];
    }
    ecoDWater[fi] += bp.waterPerSec * mult;
    ecoDWheat[fi] += bp.wheatPerSec * mult;
    ecoDWood[fi] += bp.woodPerSec * mult;
    ecoDStone[fi] += bp.stonePerSec * mult;
  }

  // Single pass over units for harvesting via SpatialGrid (O(1) local cells instead of scanning all trees)
  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    if (u.isDead) continue;
    const fi = FACTION_INDEX[u.faction];
    if (!ecoHasCastle[fi]) continue;
    const res = state.factionResources[u.faction];

    let harvested = false;
    const nCount = nodeGrid.queryRadius(u.x, u.y, 130);
    for (let j = 0; j < nCount; j++) {
      const n = nodes[nodeBuf[j]];
      if (n.remaining <= 0) continue;
      if (Math.hypot(u.x - n.x, u.y - n.y) < n.radius + 80) {
        const harvest = 1.15 * dt;
        n.remaining = Math.max(0, n.remaining - harvest);
        res[n.kind] += harvest;
        harvested = true;
        break;
      }
    }
    if (!harvested && trees && trees.length > 0) {
      const tCount = treeGrid.queryRadius(u.x, u.y, 95);
      for (let j = 0; j < tCount; j++) {
        const t = trees[treeBuf[j]];
        if (Math.hypot(u.x - t.x, u.y - t.y) < t.radius + 55) {
          res.wood += 0.45 * dt;
          break;
        }
      }
    }
  }

  for (let k = 0; k < activeFactions.length; k++) {
    const faction = activeFactions[k];
    const fi = FACTION_INDEX[faction];
    if (!ecoHasCastle[fi]) continue;
    const res = state.factionResources[faction];
    const fUnits = ecoUnitCount[fi];
    const foodUpkeep = fUnits * 0.2;
    res.water = Math.max(0, res.water + (ecoDWater[fi] - foodUpkeep) * dt);
    res.wheat = Math.max(0, res.wheat + (ecoDWheat[fi] - foodUpkeep) * dt);
    res.wood += ecoDWood[fi] * dt;
    res.stone += ecoDStone[fi] * dt;

    state.factionRationEfficiency[faction] = computeRationEfficiency(res, fUnits);
    state.factionPopCap[faction] = ecoPopCap[fi];
  }
}

const AI_RECON_VISION_RADIUS = 920;

function registerFactionContact(
  state: RtsMatchState,
  observerFaction: Faction,
  seenFaction: Faction
): void {
  if (observerFaction === seenFaction || observerFaction === 'player') return;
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
  const livingCastles = scratchLivingCastleFactions;
  livingCastles.clear();
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.kind === 'castle' && b.hp > 0) livingCastles.add(b.faction);
  }
  const discovered = new Set<Faction>(current.filter((f) => livingCastles.has(f)));

  // SpatialGrid-accelerated AI reconnaissance (replaces O(observers * allEntities) nested scan)
  const uBuf = unitGrid.getResultBuffer();
  const bBuf = buildingGrid.getResultBuffer();
  const visionSq = AI_RECON_VISION_RADIUS * AI_RECON_VISION_RADIUS;

  const scanObserver = (ox: number, oy: number) => {
    const uHits = unitGrid.queryRadius(ox, oy, AI_RECON_VISION_RADIUS);
    for (let j = 0; j < uHits; j++) {
      const other = scratchLivingUnits[uBuf[j]];
      if (!other || discovered.has(other.faction) || !isHostileIndexed(faction, other.faction)) continue;
      const dx = other.x - ox;
      const dy = other.y - oy;
      if (dx * dx + dy * dy <= visionSq) {
        discovered.add(other.faction);
      }
    }
    const bHits = buildingGrid.queryRadius(ox, oy, AI_RECON_VISION_RADIUS);
    for (let j = 0; j < bHits; j++) {
      const ob = scratchLivingBuildings[bBuf[j]];
      if (!ob || discovered.has(ob.faction) || !isHostileIndexed(faction, ob.faction)) continue;
      const dx = ob.x - ox;
      const dy = ob.y - oy;
      if (dx * dx + dy * dy <= visionSq) {
        discovered.add(ob.faction);
      }
    }
  };

  for (let i = 0; i < scratchLivingUnits.length; i++) {
    const u = scratchLivingUnits[i];
    if (u.faction === faction) scanObserver(u.x, u.y);
  }
  for (let i = 0; i < scratchLivingBuildings.length; i++) {
    const b = scratchLivingBuildings[i];
    if (b.faction === faction) scanObserver(b.x, b.y);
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
  const dollars = state.factionDollars[faction] ?? 0;
  if (!canAffordBuilding(res, kind, dollars, state.mode)) return false;

  const friendlyBuildings = state.buildings.filter((b) => b.faction === faction && b.hp > 0);
  const nearestFriendlyDist = (px: number, py: number): number => {
    let best = Infinity;
    for (const fb of friendlyBuildings) {
      const d = Math.hypot(fb.x - px, fb.y - py);
      if (d < best) best = d;
    }
    return best;
  };

  // 1. Resource-synergistic placement for Quarry & Farm near matching natural nodes inside own territory
  if (kind === 'quarry' || kind === 'farm') {
    const wantedKinds: ResourceNodeKind[] = kind === 'quarry' ? ['wood', 'stone'] : ['water', 'wheat'];
    const matchingNodes = state.resourceNodes
      .filter(
        (n) =>
          n.remaining > 0 &&
          wantedKinds.includes(n.kind) &&
          !isPointInAnyEnemyTerritory(state, faction, n.x, n.y)
      )
      .map((n) => ({
        node: n,
        dist: nearestFriendlyDist(n.x, n.y),
        crowding: friendlyBuildings.filter(
          (fb) => fb.kind === kind && Math.hypot(fb.x - n.x, fb.y - n.y) < 220
        ).length,
      }))
      .filter((item) => item.dist <= 900 && item.crowding < 3)
      .sort((a, b) => a.crowding - b.crowding || a.dist - b.dist);

    for (const candidate of matchingNodes.slice(0, 5)) {
      const n = candidate.node;
      const baseAngle = Math.atan2(castle.y - n.y, castle.x - n.x) + (Math.random() - 0.5) * 0.6;
      const radii = [110, 145, 185];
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

  // 2. Frontline Fortifications: place Trenches & 3D Walls forward toward expansion sector
  if (kind === 'trench' || kind === 'wall') {
    const barracksList = friendlyBuildings.filter((b) => b.kind === 'barracks');
    const anchor =
      barracksList.length > 0 && Math.random() < 0.72
        ? barracksList[Math.floor(Math.random() * barracksList.length)]
        : castle;
    const perp = plan.expansionAngle + Math.PI * 0.5;
    const baseDist = kind === 'trench' ? 195 : 175;
    for (let k = -2; k <= 2; k++) {
      const lateral = k * 56 + (Math.random() - 0.5) * 14;
      const tx = Math.round(
        anchor.x + Math.cos(plan.expansionAngle) * baseDist + Math.cos(perp) * lateral
      );
      const ty = Math.round(
        anchor.y + Math.sin(plan.expansionAngle) * baseDist + Math.sin(perp) * lateral
      );
      const placed = placeBuilding(state, kind, faction, tx, ty);
      if (placed.ok) return true;
    }
    return false;
  }

  // 3. Frontier Barracks Border Expansion & In-Territory Settlement Development
  let anchor = castle;
  if (kind === 'barracks' || (friendlyBuildings.length > 5 && Math.random() < 0.65)) {
    const hubs = friendlyBuildings.filter((b) => b.kind === 'castle' || b.kind === 'barracks');
    const pool = kind === 'barracks' && hubs.length > 0 ? hubs : friendlyBuildings;
    const scoredAnchors = [...pool].sort((a, b) => {
      const pa = Math.cos(plan.expansionAngle) * (a.x - castle.x) + Math.sin(plan.expansionAngle) * (a.y - castle.y);
      const pb = Math.cos(plan.expansionAngle) * (b.x - castle.x) + Math.sin(plan.expansionAngle) * (b.y - castle.y);
      return pb - pa;
    });
    anchor = scoredAnchors[0] ?? castle;
  } else if (friendlyBuildings.length > 2 && Math.random() < 0.5) {
    anchor = friendlyBuildings[Math.floor(Math.random() * friendlyBuildings.length)];
  }

  const branchSign =
    plan.style === 'twin_outpost'
      ? (friendlyBuildings.filter((b) => b.kind === kind).length % 2 === 0 ? 1 : -1) * 0.55
      : 0;
  const preferredAngle =
    kind === 'barracks'
      ? plan.expansionAngle + branchSign + (Math.random() - 0.5) * 0.65
      : plan.expansionAngle + (Math.random() - 0.5) * Math.PI * 1.85;

  // Barracks expand outward into neutral ground (+380px frontier reach); other buildings stay inside own borders
  const radii =
    kind === 'barracks'
      ? [380, 490, 600, 720, 260]
      : plan.style === 'fortress_cluster'
        ? [155, 220, 295, 370, 445]
        : [175, 250, 330, 415, 495];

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

function updateSingleRivalAi(
  state: RtsMatchState,
  faction: EnemyFaction,
  dt: number,
  events?: SimEvent[]
): void {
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

  const docTimerMult = doctrine === 'rush' ? 0.88 : doctrine === 'turtle' ? 1.08 : 0.96;
  const baseTimer = tensionPhase === 'total_war' ? 1.55 : tensionPhase === 'intense' ? 1.85 : 2.15;
  state.aiTickTimers[faction] = (baseTimer + Math.random() * 0.65) * docTimerMult;

  if (!state.factionAutoTradeRules) {
    state.factionAutoTradeRules = {} as Record<Faction, AutoTradeRule[]>;
  }
  if (!state.factionAutoTradeRules[faction] || state.factionAutoTradeRules[faction].length === 0) {
    state.factionAutoTradeRules[faction] = buildDefaultAiAutoTradeRules(doctrine, faction.length);
  }

  const res = state.factionResources[faction];
  const curCash = state.factionDollars[faction] ?? 0;

  // 1. Active Market Trading (auto-trade contracts execute every tick + tactical emergency surplus sale)
  const aiBuildingsPre = state.buildings.filter((b) => b.faction === faction && b.hp > 0);
  const aiUnitsPre = state.units.filter((u) => u.faction === faction && !u.isDead);
  const woodReserve = 70;
  const stoneReserve = 60;
  const foodReserve = Math.max(85, aiUnitsPre.length * 8);

  const surplusCandidates: Array<{ kind: ResourceNodeKind; surplus: number }> = [
    { kind: 'stone', surplus: res.stone - stoneReserve },
    { kind: 'wood', surplus: res.wood - woodReserve },
    { kind: 'wheat', surplus: res.wheat - foodReserve },
    { kind: 'water', surplus: res.water - foodReserve },
  ];
  surplusCandidates.sort((a, b) => b.surplus - a.surplus);

  // Sell surplus aggressively when reserves exceed threshold OR cash needed for buildings/barracks/missiles
  const bestSurplus = surplusCandidates[0];
  if (bestSurplus && bestSurplus.surplus >= 22) {
    const sellAmt = Math.max(10, Math.min(240, Math.floor(bestSurplus.surplus * 0.78)));
    tradeWithSystemMarket(state, faction, bestSurplus.kind, 'sell', sellAmt);
  }

  // Buy scarce resource if flush with dollars and blocked on stone/wood/food
  const afterSellCash = state.factionDollars[faction] ?? curCash;
  const tankUsd = getUnitDollarCost('tank', state.mode);
  if (afterSellCash > tankUsd * 2.2) {
    const deficitCandidates: Array<{ kind: ResourceNodeKind; need: number }> = [
      { kind: 'stone', need: 75 - res.stone },
      { kind: 'wood', need: 85 - res.wood },
      { kind: 'wheat', need: 65 - res.wheat },
      { kind: 'water', need: 65 - res.water },
    ];
    deficitCandidates.sort((a, b) => b.need - a.need);
    if (deficitCandidates[0] && deficitCandidates[0].need > 18) {
      tradeWithSystemMarket(state, faction, deficitCandidates[0].kind, 'buy', 40);
    }
  }

  // 2. Unlimited Base & Fortification Expansion (bounded by organic territory & workforce pop)
  const aiBuildings = aiBuildingsPre;
  const aiUnits = aiUnitsPre;
  const wf = computeFactionWorkforceStats(state.buildings, state.units, state.trainingQueue, faction);
  const rationEff = state.factionRationEfficiency[faction] ?? 1;

  const aiFarms = aiBuildings.filter((b) => b.kind === 'farm').length;
  const aiQuarries = aiBuildings.filter((b) => b.kind === 'quarry').length;
  const aiBarracks = aiBuildings.filter((b) => b.kind === 'barracks').length;
  const aiTrenches = aiBuildings.filter((b) => b.kind === 'trench').length;
  const aiWalls = aiBuildings.filter((b) => b.kind === 'wall').length;

  const buildQueue: BuildingKind[] = [];
  const popHeadroom = wf.freePop;

  if (popHeadroom < 6) {
    if (canAffordBuilding(res, 'apartment', state.factionDollars[faction], state.mode)) {
      buildQueue.push('apartment');
    }
    buildQueue.push('house', 'apartment');
  }
  if ((rationEff < 0.93 || res.water < 150 || res.wheat < 150) && popHeadroom >= WORKERS_PER_FARM) {
    buildQueue.push('farm');
  }
  if (
    (state.factionDollars[faction] ?? 0) >= getBuildingDollarCost('barracks', state.mode) &&
    aiBarracks < Math.max(2, Math.floor(aiBuildings.length / 5))
  ) {
    buildQueue.push('barracks');
  }

  const styleOrder: BuildingKind[] =
    plan.style === 'agri_ring'
      ? ['farm', 'quarry', 'house', 'apartment', 'trench', 'wall', 'barracks']
      : plan.style === 'forward_barracks' || plan.style === 'twin_outpost'
        ? ['quarry', 'farm', 'trench', 'house', 'barracks', 'apartment', 'wall']
        : plan.style === 'fortress_cluster'
          ? ['quarry', 'wall', 'trench', 'apartment', 'farm', 'house', 'barracks']
          : ['quarry', 'farm', 'house', 'apartment', 'trench', 'wall', 'barracks'];

  const shift = Math.floor(Math.random() * styleOrder.length);
  const rotatedOrder = [...styleOrder.slice(shift), ...styleOrder.slice(0, shift)];

  if (aiQuarries < aiFarms + 1 && popHeadroom >= WORKERS_PER_QUARRY) buildQueue.push('quarry');
  if (aiFarms < aiQuarries + 1 && popHeadroom >= WORKERS_PER_FARM) buildQueue.push('farm');
  if (aiTrenches < Math.max(2, Math.floor(aiBuildings.length * 0.45))) buildQueue.push('trench');
  if (aiWalls < Math.max(2, Math.floor(aiBuildings.length * 0.4))) buildQueue.push('wall');
  buildQueue.push(...rotatedOrder);

  const triedKinds = new Set<BuildingKind>();
  for (const kind of buildQueue) {
    if (triedKinds.has(kind)) continue;
    triedKinds.add(kind);
    if (tryPlaceAiBuilding(state, faction, kind, castle, plan)) {
      break;
    }
  }

  // 3. Strictly Economy, Ration & Combined Workforce/Military PopCap-Gated Recruitment
  const curDollars = state.factionDollars[faction] ?? 0;
  const latestRationEff = state.factionRationEfficiency[faction] ?? rationEff;
  const latestWf = computeFactionWorkforceStats(state.buildings, state.units, state.trainingQueue, faction);
  const readyBarracksCount = state.buildings.filter(
    (b) => b.faction === faction && b.kind === 'barracks' && b.hp > 0 && b.buildProgress >= 1
  ).length;

  if (
    readyBarracksCount > 0 &&
    latestRationEff >= 0.85 &&
    latestWf.usedPop < latestWf.popCap
  ) {
    const tankCount = aiUnits.filter((u) => u.kind === 'tank').length;
    const flagBearerCount =
      aiUnits.filter((u) => u.kind === 'flag_bearer').length +
      state.trainingQueue.filter((q) => q.faction === faction && q.unitKind === 'flag_bearer').length;
    const maxTanksByPop = Math.max(1, Math.round(aiUnits.length * plan.tankTargetRatio));
    const preferredUsd = getUnitDollarCost(plan.preferredInfantry, state.mode);
    const canBurstTwo =
      latestWf.usedPop + 1 < latestWf.popCap &&
      curDollars >= preferredUsd * 2.5 &&
      res.water >= 95 &&
      res.wheat >= 95;
    const trainBurst = canBurstTwo ? 2 : 1;
    const roll = Math.random();

    if (
      tankCount < maxTanksByPop &&
      aiQuarries >= 1 &&
      canAffordUnitFull(res, curDollars, 'tank', state.mode) &&
      roll < 0.42
    ) {
      queueUnitTraining(state, 'tank', faction, 1);
    } else if (
      flagBearerCount < 1 &&
      roll < 0.50 &&
      canAffordUnitFull(res, curDollars, 'flag_bearer', state.mode)
    ) {
      queueUnitTraining(state, 'flag_bearer', faction, 1);
    } else if (
      roll < 0.58 &&
      canAffordUnitFull(res, curDollars, 'bomber', state.mode)
    ) {
      queueUnitTraining(state, 'bomber', faction, 1);
    } else if (
      roll < 0.70 &&
      canAffordUnitFull(res, curDollars, plan.preferredInfantry, state.mode)
    ) {
      queueUnitTraining(state, plan.preferredInfantry, faction, trainBurst);
    } else if (roll < 0.80 && canAffordUnitFull(res, curDollars, 'rifle_elite', state.mode)) {
      queueUnitTraining(state, 'rifle_elite', faction, 1);
    } else if (roll < 0.89 && canAffordUnitFull(res, curDollars, 'rifle_diamond', state.mode)) {
      queueUnitTraining(state, 'rifle_diamond', faction, trainBurst);
    } else if (canAffordUnitFull(res, curDollars, 'rifle_square', state.mode)) {
      queueUnitTraining(state, 'rifle_square', faction, trainBurst);
    } else if (canAffordUnitFull(res, curDollars, 'rifle_scout', state.mode)) {
      queueUnitTraining(state, 'rifle_scout', faction, 1);
    }
  }

  // 4. Fog-of-War Radar, Random AI Alliances, Allied Reinforcements & Two-Step Tactical Missiles
  const discoveredFactions = refreshAiDiscoveredFactions(state, faction);

  const otherAiCastles = state.buildings.filter(
    (b) =>
      b.faction !== faction &&
      b.kind === 'castle' &&
      b.hp > 0 &&
      b.faction !== 'player' &&
      areFactionsHostile(state, faction, b.faction)
  );
  const existingPermanentAllies = state.pacts.filter(
    (p) => (p.factionA === faction || p.factionB === faction) && p.kind === 'alliance_permanent'
  ).length;
  if (canSignDiplomacy(state).allowed && otherAiCastles.length >= 2) {
    if (existingPermanentAllies === 0 && Math.random() < (doctrine === 'diplomat' ? 0.14 : 0.06)) {
      const partner = otherAiCastles[Math.floor(Math.random() * otherAiCastles.length)].faction;
      signDiplomacyPact(state, faction, partner, 'alliance_permanent');
    } else if (
      (doctrine === 'diplomat' && Math.random() < 0.16) ||
      (castle.hp < castle.maxHp * 0.65 && Math.random() < 0.12)
    ) {
      const partner = otherAiCastles[Math.floor(Math.random() * otherAiCastles.length)].faction;
      signDiplomacyPact(state, faction, partner, 'peace_timed', 2);
    }
  }

  // Two-step Missile Pads for AI: 1) fire deployed pad if hostile discovered castle in range; 2) deploy pad inside own organic territory
  const ownPads = (state.placedMissiles ?? []).filter(
    (pm) => pm.faction === faction && pm.hp > 0
  );
  let aiFiredPad = false;
  for (const pad of ownPads) {
    const padRange = MISSILE_BLUEPRINTS[pad.kind].rangeKm;
    const padTargets = state.buildings.filter(
      (b) =>
        b.kind === 'castle' &&
        b.hp > 0 &&
        b.faction !== faction &&
        discoveredFactions.includes(b.faction) &&
        areFactionsHostile(state, faction, b.faction) &&
        Math.hypot(b.x - pad.x, b.y - pad.y) <= padRange
    );
    if (padTargets.length > 0 && Math.random() < 0.45) {
      const mt = padTargets[Math.floor(Math.random() * padTargets.length)];
      const fired = firePlacedMissile(state, pad.id, faction, mt.x, mt.y);
      if (fired.ok) {
        events?.push({ type: 'missile_launch', x: pad.x, y: pad.y });
        aiFiredPad = true;
        break;
      }
    }
  }

  const missileCash = state.factionDollars[faction] ?? 0;
  if (
    !aiFiredPad &&
    ownPads.length < 2 &&
    missileCash >= MISSILE_BLUEPRINTS.missile_1.costDollars &&
    elapsed > 35 &&
    Math.random() < 0.2
  ) {
    const kindToPlace: MissileKind =
      missileCash >= MISSILE_BLUEPRINTS.missile_3.costDollars
        ? 'missile_3'
        : missileCash >= MISSILE_BLUEPRINTS.missile_2.costDollars
          ? 'missile_2'
          : 'missile_1';
    for (let rad = 140; rad <= 320; rad += 60) {
      let deployed = false;
      for (let step = 0; step < 6; step++) {
        const ang = plan.expansionAngle + step * (Math.PI / 3);
        const px = Math.round(castle.x + Math.cos(ang) * rad);
        const py = Math.round(castle.y + Math.sin(ang) * rad);
        const placed = placeMissilePad(state, kindToPlace, faction, px, py);
        if (placed.ok) {
          deployed = true;
          break;
        }
      }
      if (deployed) break;
    }
  }

  const idleOrReady = aiUnits.filter((u) => !u.hasMoveOrder);
  if (idleOrReady.length === 0) return;

  // Periodically send reinforcements to an allied AI barracks if well-staffed
  if (idleOrReady.length >= 6 && Math.random() < 0.08) {
    const allyPact = state.pacts.find(
      (p) => (p.factionA === faction || p.factionB === faction) && p.kind === 'alliance_permanent'
    );
    if (allyPact) {
      const allyFaction = allyPact.factionA === faction ? allyPact.factionB : allyPact.factionA;
      const allyBarracks = state.buildings.find(
        (b) => b.faction === allyFaction && b.kind === 'barracks' && b.hp > 0
      );
      if (allyBarracks) {
        const reinSquad = idleOrReady.slice(0, 2).map((u) => u.id);
        transferUnitsToAlliedBase(state, reinSquad, allyBarracks.id, faction);
        return;
      }
    }
  }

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
    const spearhead = effectiveSquad.filter(
      (u) => u.kind === 'tank' || u.kind === 'rifle_elite' || u.kind === 'flag_bearer'
    );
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
  const events = scratchEvents;
  events.length = 0;
  if (state.phase !== 'playing') return { events };

  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  if (state.cameraShake > 0) {
    state.cameraShake = Math.max(0, state.cameraShake - dt * 2.6);
  }

  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
  }
  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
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

  // 0. Advance Timed Diplomacy Pacts (in-place compaction)
  if (state.pacts.length > 0) {
    let firstExpiredName: string | null = null;
    let pactWrite = 0;
    for (let i = 0; i < state.pacts.length; i++) {
      const pact = state.pacts[i];
      if (pact.kind === 'peace_timed') {
        pact.remainingSeconds -= dt;
        if (pact.remainingSeconds <= 0) {
          if (!firstExpiredName && (pact.factionA === 'player' || pact.factionB === 'player')) {
            const other = pact.factionA === 'player' ? pact.factionB : pact.factionA;
            firstExpiredName = state.factionNames?.[other] ?? FACTION_META[other].labelFa;
          }
          continue;
        }
      }
      state.pacts[pactWrite++] = pact;
    }
    state.pacts.length = pactWrite;
    if (firstExpiredName) {
      state.lastEventMessage = `مهلت صلح با ${firstExpiredName} به پایان رسید!`;
      state.lastEventCounter += 1;
    }
  }

  // 1. Progress construction
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.buildProgress < 1 && b.hp > 0) {
      b.buildProgress = Math.min(1, b.buildProgress + dt * 0.58);
      if (b.buildProgress >= 1) {
        events.push({ type: 'build', x: b.x, y: b.y });
      }
    }
  }

  // 2. Economy & Rations + Throttled Automated Buy/Sell Market Contracts (runs tick 1 then every 250ms)
  updateResourceEconomy(state, dt);
  if (state.autoTradeTimer === undefined || state.autoTradeTimer <= 0) {
    processAutoTradeContracts(state);
    state.autoTradeTimer = 0.25;
  } else {
    state.autoTradeTimer -= dt;
  }

  // 3. Barracks Training Queue (in-place compaction + O(1) barracks lookup via building map)
  scratchBuildingById.clear();
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.hp > 0) scratchBuildingById.set(b.id, b);
  }
  scratchCompletedQueueIds.clear();
  scratchActiveBarracks.clear();
  for (let i = 0; i < state.trainingQueue.length; i++) {
    const order = state.trainingQueue[i];
    if (scratchActiveBarracks.has(order.barracksId)) continue;
    scratchActiveBarracks.add(order.barracksId);
    const barracks = scratchBuildingById.get(order.barracksId);
    if (!barracks) {
      scratchCompletedQueueIds.add(order.id);
      continue;
    }
    const eff = state.factionRationEfficiency[order.faction];
    order.remainingTime -= dt * eff;
    if (order.remainingTime <= 0) {
      scratchCompletedQueueIds.add(order.id);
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
      if (order.faction === 'player') {
        state.stats.unitsTrained += 1;
        events.push({ type: 'train', x: spawned.x, y: spawned.y });
      }
    }
  }
  if (scratchCompletedQueueIds.size > 0) {
    let qWrite = 0;
    for (let i = 0; i < state.trainingQueue.length; i++) {
      const q = state.trainingQueue[i];
      if (!scratchCompletedQueueIds.has(q.id)) {
        state.trainingQueue[qWrite++] = q;
      }
    }
    state.trainingQueue.length = qWrite;
  }

  // Rebuild hostility matrix & spatial grids once before AI & Combat
  rebuildHostileMatrix(state);
  rebuildSpatialIndices(state);

  // 4. All Active AI Rival Commanders (already throttled via per-faction aiTickTimers)
  const unitsBeforeAi = state.units.length;
  const buildingsBeforeAi = state.buildings.length;
  for (let i = 0; i < state.activeEnemyFactions.length; i++) {
    updateSingleRivalAi(state, state.activeEnemyFactions[i], dt, events);
  }
  if (state.units.length !== unitsBeforeAi || state.buildings.length !== buildingsBeforeAi) {
    rebuildHostileMatrix(state);
    rebuildSpatialIndices(state);
  }

  // 5. Decay transient tactical arcs & update cohesion (in-place compaction)
  let arcWrite = 0;
  for (let i = 0; i < state.tacticalArcs.length; i++) {
    const arc = state.tacticalArcs[i];
    if (arc.ttl < 9000) arc.ttl -= dt;
    if (arc.ttl > 0) {
      arc.cohesionPct = Math.round(state.factionRationEfficiency[arc.faction] * 100);
      state.tacticalArcs[arcWrite++] = arc;
    }
  }
  state.tacticalArcs.length = arcWrite;

  // 6. Unit Movement, Spatial-Grid Target Acquisition, Throttled AI Scanning, Windup & Firing
  const hasRoads = Boolean(state.roads && state.roads.length > 0);
  const unitBuf = unitGrid.getResultBuffer();
  const bldBuf = buildingGrid.getResultBuffer();
  const wallBuf = wallGrid.getResultBuffer();

  for (let ui = 0; ui < state.units.length; ui++) {
    const u = state.units[ui];
    if (u.isDead) {
      u.koTimer -= dt;
      continue;
    }

    const eff = state.factionRationEfficiency[u.faction];
    if (eff >= 0.9 && u.hp < u.maxHp) {
      u.hp = Math.min(u.maxHp, u.hp + 1.8 * dt);
    }

    if (u.fireCooldown > 0) u.fireCooldown = Math.max(0, u.fireCooldown - dt);
    if (u.aiScanCooldown !== undefined && u.aiScanCooldown > 0) {
      u.aiScanCooldown -= dt;
    }

    scratchTarget.found = false;
    scratchTarget.dist = Infinity;
    const aggroRadius = u.range + 190;
    const aggroRadiusSq = aggroRadius * aggroRadius;

    // Validate cached target in O(1) first; throttle redundant full AI SpatialGrid scans to ~260-380ms
    let needSpatialScan = true;
    if (u.faction !== 'player' && u.aiScanCooldown !== undefined && u.aiScanCooldown > 0) {
      if (u.cachedTargetId) {
        if (u.cachedTargetIsBuilding) {
          const cb = scratchBuildingById.get(u.cachedTargetId);
          if (cb && cb.hp > 0 && isHostileIndexed(u.faction, cb.faction)) {
            const d = Math.hypot(cb.x - u.x, cb.y - u.y) - cb.width * 0.35;
            if (d < aggroRadius) {
              scratchTarget.found = true;
              scratchTarget.id = cb.id;
              scratchTarget.x = cb.x;
              scratchTarget.y = cb.y;
              scratchTarget.radius = cb.width * 0.42;
              scratchTarget.isBuilding = true;
              scratchTarget.dist = d;
              needSpatialScan = false;
            } else {
              u.cachedTargetId = null;
            }
          } else {
            u.cachedTargetId = null;
          }
        } else {
          const cu = scratchUnitById.get(u.cachedTargetId);
          if (cu && !cu.isDead && cu.hp > 0 && isHostileIndexed(u.faction, cu.faction)) {
            const dSq = (cu.x - u.x) * (cu.x - u.x) + (cu.y - u.y) * (cu.y - u.y);
            if (dSq < aggroRadiusSq) {
              scratchTarget.found = true;
              scratchTarget.id = cu.id;
              scratchTarget.x = cu.x;
              scratchTarget.y = cu.y;
              scratchTarget.radius = cu.radius;
              scratchTarget.isBuilding = false;
              scratchTarget.dist = Math.sqrt(dSq);
              needSpatialScan = false;
            } else {
              u.cachedTargetId = null;
            }
          } else {
            u.cachedTargetId = null;
          }
        }
      } else if (u.fireCooldown > 0.05) {
        needSpatialScan = false;
      }
    }

    if (needSpatialScan) {
      const uHits = unitGrid.queryRadius(u.x, u.y, aggroRadius);
      for (let j = 0; j < uHits; j++) {
        const other = scratchLivingUnits[unitBuf[j]];
        if (!isHostileIndexed(u.faction, other.faction)) continue;
        const dx = other.x - u.x;
        const dy = other.y - u.y;
        const dSq = dx * dx + dy * dy;
        if (dSq >= aggroRadiusSq) continue;
        const d = Math.sqrt(dSq);
        if (d < scratchTarget.dist) {
          scratchTarget.found = true;
          scratchTarget.dist = d;
          scratchTarget.id = other.id;
          scratchTarget.x = other.x;
          scratchTarget.y = other.y;
          scratchTarget.radius = other.radius;
          scratchTarget.isBuilding = false;
        }
      }

      const bHits = buildingGrid.queryRadius(u.x, u.y, aggroRadius + 130);
      for (let j = 0; j < bHits; j++) {
        const b = scratchLivingBuildings[bldBuf[j]];
        if (!isHostileIndexed(u.faction, b.faction)) continue;
        if (b.kind === 'wall' && u.kind !== 'tank') continue;
        const maxCheck = aggroRadius + b.width * 0.35;
        const dx = b.x - u.x;
        const dy = b.y - u.y;
        if (Math.abs(dx) > maxCheck || Math.abs(dy) > maxCheck) continue;
        const d = Math.hypot(dx, dy) - b.width * 0.35;
        if (d < aggroRadius && d < scratchTarget.dist) {
          scratchTarget.found = true;
          scratchTarget.dist = d;
          scratchTarget.id = b.id;
          scratchTarget.x = b.x;
          scratchTarget.y = b.y;
          scratchTarget.radius = b.width * 0.42;
          scratchTarget.isBuilding = true;
        }
      }

      if (u.faction !== 'player') {
        u.aiScanCooldown = 0.26 + ((ui % 12) * 0.012);
        if (scratchTarget.found) {
          u.cachedTargetId = scratchTarget.id;
          u.cachedTargetIsBuilding = scratchTarget.isBuilding;
        } else {
          u.cachedTargetId = null;
        }
      }
    }

    const hasTarget = scratchTarget.found;
    const bestDist = scratchTarget.dist;

    if (u.kind === 'tank') {
      const desiredTurret = hasTarget
        ? Math.atan2(scratchTarget.y - u.y, scratchTarget.x - u.x)
        : u.angle;
      const curTurret = u.turretAngle ?? u.angle;
      const diff = Math.atan2(Math.sin(desiredTurret - curTurret), Math.cos(desiredTurret - curTurret));
      const maxTurn = dt * 5.2;
      u.turretAngle = Math.abs(diff) <= maxTurn ? desiredTurret : curTurret + Math.sign(diff) * maxTurn;
    }

    const fireUnitShot = (aimAngle: number, damageMult: number, emitAudio: boolean, txPos?: number, tyPos?: number) => {
      if (u.kind === 'tank') {
        u.turretAngle = aimAngle;
      } else {
        u.angle = aimAngle;
      }
      const muzzleDist = u.kind === 'tank' ? u.radius + 22 : u.kind === 'bomber' ? u.radius + 14 : u.radius + 10;
      const mx = u.x + Math.cos(aimAngle) * muzzleDist;
      const my = u.y + Math.sin(aimAngle) * muzzleDist;
      const projSpeed = u.kind === 'tank' ? 470 : u.kind === 'bomber' ? 390 : 540;
      const projKind: Projectile['kind'] =
        u.kind === 'tank' ? 'shell' : u.kind === 'bomber' ? 'bomb' : 'bullet';
      const dmgScale = (0.8 + eff * 0.2) * damageMult;
      const proj = acquireProjectile(
        nextId(state, 'prj'),
        u.faction,
        projKind,
        mx,
        my,
        Math.cos(aimAngle) * projSpeed,
        Math.sin(aimAngle) * projSpeed,
        Math.max(4, Math.round(u.damage * dmgScale)),
        u.kind === 'tank' ? 7 : u.kind === 'bomber' ? 6.5 : 4.2,
        1.45,
        txPos ?? mx + Math.cos(aimAngle) * u.range,
        tyPos ?? my + Math.sin(aimAngle) * u.range
      );
      state.projectiles.push(proj);
      u.recoil = 1;
      if (emitAudio) {
        events.push({
          type: u.kind === 'tank' || u.kind === 'bomber' ? 'cannon' : 'rifle',
          x: mx,
          y: my,
          unitKind: u.kind,
        });
      }
    };

    if ((u.burstRemaining ?? 0) > 0) {
      u.burstShotTimer = (u.burstShotTimer ?? 0) - dt;
      if ((u.burstShotTimer ?? 0) <= 0) {
        const baseAim = hasTarget
          ? Math.atan2(scratchTarget.y - u.y, scratchTarget.x - u.x)
          : u.burstAimAngle ?? u.angle;
        const spread = (Math.random() - 0.5) * 0.06;
        fireUnitShot(
          baseAim + spread,
          0.44,
          false,
          hasTarget ? scratchTarget.x : undefined,
          hasTarget ? scratchTarget.y : undefined
        );
        u.burstRemaining = Math.max(0, (u.burstRemaining ?? 1) - 1);
        u.burstShotTimer = u.burstRemaining > 0 ? 0.08 : 0;
      }
    }

    if (u.windupTimer > 0) {
      u.windupTimer -= dt;
      if (u.windupTimer <= 0 && hasTarget) {
        const aimAngle = Math.atan2(scratchTarget.y - u.y, scratchTarget.x - u.x);
        const burstMode = isBurstRifleUnit(u.kind);
        fireUnitShot(aimAngle, burstMode ? 0.44 : 1, true, scratchTarget.x, scratchTarget.y);
        u.fireCooldown = u.fireRate;
        if (burstMode) {
          u.burstRemaining = 2;
          u.burstShotTimer = 0.08;
          u.burstAimAngle = aimAngle;
        }
      }
    } else if (hasTarget && bestDist <= u.range + scratchTarget.radius) {
      if (u.kind === 'tank') {
        u.turretAngle = Math.atan2(scratchTarget.y - u.y, scratchTarget.x - u.x);
      } else {
        u.angle = Math.atan2(scratchTarget.y - u.y, scratchTarget.x - u.x);
      }
      u.vx *= 0.7;
      u.vy *= 0.7;
      if (u.fireCooldown <= 0) {
        u.windupTimer = u.windupDuration;
        u.pendingTargetId = scratchTarget.id;
      }
    } else if (u.faction !== 'player' && hasTarget && bestDist < aggroRadius) {
      u.hasMoveOrder = false;
      const angle = Math.atan2(scratchTarget.y - u.y, scratchTarget.x - u.x);
      u.angle = angle;
      const roadBoost = hasRoads && isPointNearRoad(state.roads, u.x, u.y, 6) ? 1.16 : 1;
      const moveSpeed = u.speed * 0.9 * roadBoost;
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
        const roadBoost = hasRoads && isPointNearRoad(state.roads, u.x, u.y, 6) ? 1.18 : 1;
        const moveSpeed = u.speed * (0.75 + eff * 0.25) * roadBoost;
        u.vx = Math.cos(angle) * moveSpeed;
        u.vy = Math.sin(angle) * moveSpeed;
        u.x += u.vx * dt;
        u.y += u.vy * dt;
      } else {
        u.vx = 0;
        u.vy = 0;
        u.hasMoveOrder = false;
      }
    } else if (hasTarget && bestDist < aggroRadius) {
      const angle = Math.atan2(scratchTarget.y - u.y, scratchTarget.x - u.x);
      u.angle = angle;
      const roadBoost = hasRoads && isPointNearRoad(state.roads, u.x, u.y, 6) ? 1.15 : 1;
      const moveSpeed = u.speed * 0.85 * roadBoost;
      u.vx = Math.cos(angle) * moveSpeed;
      u.vy = Math.sin(angle) * moveSpeed;
      u.x += u.vx * dt;
      u.y += u.vy * dt;
    }

    // Check arrival at an allied barracks for unit reinforcement transfer (O(1) via building map)
    if (u.transferTargetBuildingId) {
      const tb = scratchBuildingById.get(u.transferTargetBuildingId);
      if (!tb || tb.kind !== 'barracks' || isHostileIndexed(u.faction, tb.faction)) {
        u.transferTargetBuildingId = null;
        u.transferTargetFaction = null;
      } else if (Math.hypot(u.x - tb.x, u.y - tb.y) <= tb.width * 0.6 + 32) {
        const prevFaction = u.faction;
        u.faction = tb.faction;
        u.transferTargetBuildingId = null;
        u.transferTargetFaction = null;
        u.targetX = tb.rallyX;
        u.targetY = tb.rallyY;
        u.hasMoveOrder = true;
        state.selectedUnitIds = state.selectedUnitIds.filter((id) => id !== u.id);
        if (prevFaction === 'player' || tb.faction === 'player') {
          state.lastEventMessage = `نیروهای اعزامی به ${tb.name || 'پادگان هم‌پیمان'} تحویل داده شدند.`;
          state.lastEventCounter += 1;
        }
      }
    }

    // SpatialGrid 3D Wall physical blocking
    if (scratchLivingWalls.length > 0) {
      const wHits = wallGrid.queryRadius(u.x, u.y, u.radius + 46);
      for (let j = 0; j < wHits; j++) {
        const w = scratchLivingWalls[wallBuf[j]];
        if (w.faction === u.faction) continue;
        const dxW = u.x - w.x;
        const dyW = u.y - w.y;
        const boundW = w.width * 0.5 + u.radius + 16;
        if (Math.abs(dxW) > boundW || Math.abs(dyW) > boundW) continue;
        const wAng = w.angle ?? 0;
        const cosA = wAng ? Math.cos(-wAng) : 1;
        const sinA = wAng ? Math.sin(-wAng) : 0;
        const lx = dxW * cosA - dyW * sinA;
        const ly = dxW * sinA + dyW * cosA;
        const halfW = w.width * 0.5 + u.radius;
        const halfH = (Math.abs(wAng) > 0.001 ? 14 : w.height * 0.5) + u.radius;
        if (Math.abs(lx) < halfW && Math.abs(ly) < halfH) {
          const penX = halfW - Math.abs(lx);
          const penY = halfH - Math.abs(ly);
          const pushLx = penX < penY ? (lx >= 0 ? 1 : -1) * penX : 0;
          const pushLy = penX < penY ? 0 : (ly >= 0 ? 1 : -1) * penY;
          const invCos = wAng ? Math.cos(wAng) : 1;
          const invSin = wAng ? Math.sin(wAng) : 0;
          u.x += pushLx * invCos - pushLy * invSin;
          u.y += pushLx * invSin + pushLy * invCos;
        }
      }
    }

    // SpatialGrid local separation (only checks nearby cells instead of all livingUnits)
    const sepHits = unitGrid.queryRadius(u.x, u.y, u.radius + 36);
    for (let j = 0; j < sepHits; j++) {
      const other = scratchLivingUnits[unitBuf[j]];
      if (other.id === u.id) continue;
      const dx = u.x - other.x;
      const dy = u.y - other.y;
      const minSep = u.radius + other.radius + 4;
      if (Math.abs(dx) >= minSep || Math.abs(dy) >= minSep) continue;
      const dSq = dx * dx + dy * dy;
      if (dSq > 0.0001 && dSq < minSep * minSep) {
        const dist = Math.sqrt(dSq);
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
    u.pendingTargetId = null;
    u.cachedTargetId = null;

    if (attackerFaction === 'player' && u.faction !== 'player') {
      state.stats.enemyUnitsDefeated += 1;
    }
    state.hitstopTimer = Math.max(state.hitstopTimer, u.kind === 'tank' ? 0.055 : 0.035);
    state.cameraShake = Math.min(1, state.cameraShake + (u.kind === 'tank' ? 0.48 : 0.32));
    spawnBurst(particles, u.x, u.y, u.kind === 'tank' ? 28 : 16, '#24221C');
    if (triggerExplosion) {
      spawnBurst(particles, u.x, u.y, u.kind === 'tank' ? 24 : 18, '#EA580C');
      events.push({ type: 'explosion', x: u.x, y: u.y, heavy: u.kind === 'tank' });
    }
  };

  // 7. Projectile Ballistics & Impacts via SpatialGrid + in-place compaction & pool recycling
  const trenchBuf = trenchGrid.getResultBuffer();
  let projWrite = 0;
  for (let pi = 0; pi < state.projectiles.length; pi++) {
    const p = state.projectiles[pi];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.ttl -= dt;
    if (p.ttl <= 0) {
      releaseProjectile(p);
      continue;
    }

    let hit = false;
    const uHits = unitGrid.queryRadius(p.x, p.y, p.radius + 36);
    for (let j = 0; j < uHits; j++) {
      const u = scratchLivingUnits[unitBuf[j]];
      if (u.hp <= 0 || !isHostileIndexed(p.faction, u.faction)) continue;
      const hitRad = u.radius + p.radius + 4;
      const dx = u.x - p.x;
      const dy = u.y - p.y;
      if (Math.abs(dx) > hitRad || Math.abs(dy) > hitRad) continue;
      if (dx * dx + dy * dy <= hitRad * hitRad) {
        let inTrenchCover = false;
        if (scratchActiveTrenches.length > 0) {
          const tHits = trenchGrid.queryRadius(u.x, u.y, 76);
          for (let k = 0; k < tHits; k++) {
            const tr = scratchActiveTrenches[trenchBuf[k]];
            if (isHostileIndexed(u.faction, tr.faction)) continue;
            const tdx = tr.x - u.x;
            const tdy = tr.y - u.y;
            if (tdx * tdx + tdy * tdy <= 76 * 76) {
              inTrenchCover = true;
              break;
            }
          }
        }
        const trenchScale = inTrenchCover ? 0.65 : 1;

        const appliedDamage =
          p.kind === 'shell'
            ? u.kind === 'tank'
              ? Math.round(p.damage * trenchScale)
              : Math.max(u.hp + 10, p.damage)
            : p.kind === 'bomb'
              ? u.kind === 'tank'
                ? Math.max(p.damage, Math.ceil(u.maxHp / 2) + 12)
                : Math.round(p.damage * trenchScale)
              : u.kind === 'tank'
                ? Math.max(4, Math.round(p.damage * 0.42 * trenchScale))
                : Math.round(p.damage * trenchScale);

        u.hp -= appliedDamage;
        u.hitFlash = 0.07;
        registerFactionContact(state, u.faction, p.faction);
        const norm = Math.hypot(p.vx, p.vy) || 1;
        const kb = p.kind === 'shell' || p.kind === 'bomb' ? 14 : 4;
        u.x += (p.vx / norm) * kb;
        u.y += (p.vy / norm) * kb;
        hit = true;
        const isExplosive = p.kind === 'shell' || p.kind === 'bomb';
        spawnBurst(
          particles,
          p.x,
          p.y,
          isExplosive ? 22 : 4,
          isExplosive ? '#EA580C' : '#F59E0B'
        );
        events.push({ type: 'hit', x: p.x, y: p.y });
        if (isExplosive) {
          state.cameraShake = Math.min(1, state.cameraShake + (p.kind === 'shell' ? 0.34 : 0.24));
          spawnBurst(particles, p.x, p.y, 14, '#DC2626');
          events.push({ type: 'explosion', x: p.x, y: p.y, heavy: p.kind === 'shell' });

          const blastRadius = p.kind === 'shell' ? 42 : 34;
          const blastRadiusSq = blastRadius * blastRadius;
          const sHits = unitGrid.queryRadius(p.x, p.y, blastRadius + 24);
          for (let k = 0; k < sHits; k++) {
            const splashTarget = scratchLivingUnits[unitBuf[k]];
            if (
              splashTarget.id === u.id ||
              splashTarget.hp <= 0 ||
              !isHostileIndexed(p.faction, splashTarget.faction)
            ) {
              continue;
            }
            const sdx = splashTarget.x - p.x;
            const sdy = splashTarget.y - p.y;
            if (Math.abs(sdx) > blastRadius || Math.abs(sdy) > blastRadius) continue;
            const sdSq = sdx * sdx + sdy * sdy;
            if (sdSq <= blastRadiusSq) {
              const sd = Math.sqrt(sdSq);
              splashTarget.hp -=
                p.kind === 'shell' && splashTarget.kind !== 'tank' && sd <= 30
                  ? splashTarget.hp + 10
                  : Math.round(p.damage * 0.42);
              splashTarget.hitFlash = 0.07;
              if (splashTarget.hp <= 0) {
                markUnitDestroyed(splashTarget, p.faction, false);
              }
            }
          }
        }
        if (u.hp <= 0) {
          markUnitDestroyed(u, p.faction, !isExplosive || u.kind === 'tank');
        }
        break;
      }
    }

    if (!hit) {
      const bHits = buildingGrid.queryRadius(p.x, p.y, p.radius + 140);
      for (let j = 0; j < bHits; j++) {
        const b = scratchLivingBuildings[bldBuf[j]];
        if (b.hp <= 0 || !isHostileIndexed(p.faction, b.faction)) continue;
        const dxB = p.x - b.x;
        const dyB = p.y - b.y;
        const maxBound = b.width * 0.5 + b.height * 0.5 + p.radius + 16;
        if (Math.abs(dxB) > maxBound || Math.abs(dyB) > maxBound) continue;
        const bAng = b.angle ?? 0;
        const cosB = bAng ? Math.cos(-bAng) : 1;
        const sinB = bAng ? Math.sin(-bAng) : 0;
        const lpx = bAng ? dxB * cosB - dyB * sinB : dxB;
        const lpy = bAng ? dxB * sinB + dyB * cosB : dyB;
        const halfBW = b.width * 0.5 + p.radius;
        const halfBH =
          (b.kind === 'wall' || b.kind === 'trench') && Math.abs(bAng) > 0.001
            ? 15 + p.radius
            : b.height * 0.5 + p.radius;
        if (Math.abs(lpx) <= halfBW && Math.abs(lpy) <= halfBH) {
          if (b.kind === 'wall' && p.kind !== 'shell') {
            hit = true;
            spawnBurst(particles, p.x, p.y, 3, '#D1D5DB');
            break;
          }

          let dmgToBuilding = p.damage;
          if (p.kind === 'shell') {
            if (b.kind === 'farm' || b.kind === 'house' || b.kind === 'planted_flag') {
              dmgToBuilding = Math.max(p.damage, b.maxHp);
            } else if (b.kind === 'barracks') {
              dmgToBuilding = Math.max(p.damage, Math.ceil(b.maxHp / 4));
            } else if (b.kind === 'castle') {
              dmgToBuilding = Math.max(p.damage, Math.ceil(b.maxHp / 10));
            } else if (b.kind === 'wall') {
              dmgToBuilding = Math.round(p.damage * 1.65);
            } else if (b.kind === 'apartment') {
              dmgToBuilding = Math.max(p.damage, Math.ceil(b.maxHp / 3));
            } else {
              dmgToBuilding = Math.max(p.damage, Math.ceil(b.maxHp / 2));
            }
          }

          b.hp -= dmgToBuilding;
          b.hitFlash = 0.06;
          registerFactionContact(state, b.faction, p.faction);
          hit = true;
          const isExplosiveHit = p.kind === 'shell' || p.kind === 'bomb';
          spawnBurst(particles, p.x, p.y, isExplosiveHit ? 14 : 4, isExplosiveHit ? '#EA580C' : '#B91C1C');
          if (isExplosiveHit) {
            events.push({ type: 'explosion', x: p.x, y: p.y });
          } else {
            events.push({ type: 'hit', x: p.x, y: p.y });
          }
          if (b.hp <= 0) {
            b.hp = 0;
            if (b.kind === 'castle') {
              const fallenName = state.factionNames?.[b.faction] ?? FACTION_META[b.faction].labelFa;
              state.lastEventMessage = `قلعه ${fallenName} منهدم شد و از نقشه محو گردید!`;
              state.lastEventCounter += 1;
            } else if (b.kind === 'planted_flag' && b.faction === 'player') {
              state.lastEventMessage = 'پرچم ثابت شما توسط دشمن نابود شد و متراژ زمین کاهش یافت!';
              state.lastEventCounter += 1;
            }
            state.hitstopTimer = Math.max(state.hitstopTimer, 0.055);
            state.cameraShake = Math.min(1, state.cameraShake + 0.55);
            spawnBurst(particles, b.x, b.y, 26, '#552200');
            events.push({ type: 'explosion', x: b.x, y: b.y, heavy: true });
          }
          break;
        }
      }
    }

    if (!hit) {
      state.projectiles[projWrite++] = p;
    } else {
      releaseProjectile(p);
    }
  }
  state.projectiles.length = projWrite;

  // 7b. Advance Tactical Missiles & Execute AoE Detonations (in-place compaction)
  if (!state.missiles) state.missiles = [];
  let mslWrite = 0;
  for (let mi = 0; mi < state.missiles.length; mi++) {
    const m = state.missiles[mi];
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    const totalDist = Math.max(1, Math.hypot(m.targetX - m.startX, m.targetY - m.startY));
    const traveled = Math.hypot(m.x - m.startX, m.y - m.startY);
    m.progress = Math.min(1, traveled / totalDist);

    if (traveled >= totalDist || Math.hypot(m.targetX - m.x, m.targetY - m.y) <= m.speed * dt * 1.15) {
      state.cameraShake = 1;
      state.hitstopTimer = Math.max(state.hitstopTimer, 0.06);
      spawnBurst(particles, m.targetX, m.targetY, 44, '#EA580C');
      spawnBurst(particles, m.targetX, m.targetY, 28, '#FEF08A');
      events.push({ type: 'explosion', x: m.targetX, y: m.targetY, heavy: true });

      const muHits = unitGrid.queryRadius(m.targetX, m.targetY, m.blastRadius + 30);
      for (let j = 0; j < muHits; j++) {
        const u = scratchLivingUnits[unitBuf[j]];
        if (u.isDead || !isHostileIndexed(m.faction, u.faction)) continue;
        const d = Math.hypot(u.x - m.targetX, u.y - m.targetY);
        if (d <= m.blastRadius) {
          const scale = Math.max(0.35, 1 - d / (m.blastRadius * 1.15));
          u.hp -= Math.round(m.unitDamage * scale);
          u.hitFlash = 0.08;
          registerFactionContact(state, u.faction, m.faction);
          if (u.hp <= 0) {
            markUnitDestroyed(u, m.faction, true);
          }
        }
      }

      const mbHits = buildingGrid.queryRadius(m.targetX, m.targetY, m.blastRadius + 150);
      for (let j = 0; j < mbHits; j++) {
        const b = scratchLivingBuildings[bldBuf[j]];
        if (b.hp <= 0 || !isHostileIndexed(m.faction, b.faction)) continue;
        const d = Math.hypot(b.x - m.targetX, b.y - m.targetY);
        if (d <= m.blastRadius + b.width * 0.35) {
          const scale = Math.max(0.35, 1 - d / ((m.blastRadius + b.width * 0.35) * 1.15));
          b.hp -= Math.round(m.buildingDamage * scale);
          b.hitFlash = 0.08;
          registerFactionContact(state, b.faction, m.faction);
          if (b.hp <= 0) {
            b.hp = 0;
            if (b.kind === 'castle') {
              const fallenName = state.factionNames?.[b.faction] ?? FACTION_META[b.faction].labelFa;
              state.lastEventMessage = `قلعه ${fallenName} با اصابت موشک منهدم شد!`;
              state.lastEventCounter += 1;
            } else if (b.kind === 'planted_flag' && b.faction === 'player') {
              state.lastEventMessage = 'پرچم ثابت شما با اصابت موشک نابود شد و متراژ زمین کاهش یافت!';
              state.lastEventCounter += 1;
            }
          }
        }
      }
      if (state.placedMissiles) {
        for (let j = 0; j < state.placedMissiles.length; j++) {
          const pm = state.placedMissiles[j];
          if (pm.hp <= 0 || !isHostileIndexed(m.faction, pm.faction)) continue;
          const d = Math.hypot(pm.x - m.targetX, pm.y - m.targetY);
          if (d <= m.blastRadius + pm.radius) {
            pm.hp = 0;
            spawnBurst(particles, pm.x, pm.y, 18, '#EA580C');
          }
        }
      }
    } else {
      state.missiles[mslWrite++] = m;
    }
  }
  state.missiles.length = mslWrite;

  // Cleanup defeated factions: only when ALL castles of a faction reach hp <= 0 do its remaining structures vanish
  scratchLivingCastleFactions.clear();
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.kind === 'castle' && b.hp > 0) {
      scratchLivingCastleFactions.add(b.faction);
    }
  }
  scratchFallenFactions.clear();
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.kind === 'castle' && b.hp <= 0 && !scratchLivingCastleFactions.has(b.faction)) {
      scratchFallenFactions.add(b.faction);
    }
  }
  if (scratchFallenFactions.size > 0) {
    for (let i = 0; i < state.buildings.length; i++) {
      const b = state.buildings[i];
      if (scratchFallenFactions.has(b.faction) && b.hp > 0) {
        b.hp = 0;
        spawnBurst(particles, b.x, b.y, 12, '#552200');
      }
    }
    let pw = 0;
    for (let i = 0; i < state.pacts.length; i++) {
      const p = state.pacts[i];
      if (!scratchFallenFactions.has(p.factionA) && !scratchFallenFactions.has(p.factionB)) {
        state.pacts[pw++] = p;
      }
    }
    state.pacts.length = pw;

    let qw = 0;
    for (let i = 0; i < state.trainingQueue.length; i++) {
      const q = state.trainingQueue[i];
      if (!scratchFallenFactions.has(q.faction)) {
        state.trainingQueue[qw++] = q;
      }
    }
    state.trainingQueue.length = qw;

    if (state.placedMissiles) {
      let pmw = 0;
      for (let i = 0; i < state.placedMissiles.length; i++) {
        const pm = state.placedMissiles[i];
        if (!scratchFallenFactions.has(pm.faction)) {
          state.placedMissiles[pmw++] = pm;
        }
      }
      state.placedMissiles.length = pmw;
    }
  }

  if (state.placedMissiles) {
    let pmw = 0;
    let selectedStillValid = false;
    for (let i = 0; i < state.placedMissiles.length; i++) {
      const pm = state.placedMissiles[i];
      if (pm.hp > 0) {
        state.placedMissiles[pmw++] = pm;
        if (state.selectedMissileId === pm.id) selectedStillValid = true;
      }
    }
    state.placedMissiles.length = pmw;
    if (state.selectedMissileId && !selectedStillValid) {
      state.selectedMissileId = null;
    }
  }

  // Immediate in-place compaction & cleanup of finished dead units (zero dead array leaks)
  scratchAliveUnitIds.clear();
  let uWrite = 0;
  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    if (!u.isDead || u.koTimer > 0) {
      state.units[uWrite++] = u;
      if (!u.isDead) scratchAliveUnitIds.add(u.id);
    } else {
      u.pendingTargetId = null;
      u.cachedTargetId = null;
    }
  }
  state.units.length = uWrite;

  if (state.selectedUnitIds.length > 0) {
    let sw = 0;
    for (let i = 0; i < state.selectedUnitIds.length; i++) {
      const id = state.selectedUnitIds[i];
      if (scratchAliveUnitIds.has(id)) {
        state.selectedUnitIds[sw++] = id;
      }
    }
    state.selectedUnitIds.length = sw;
  }

  // In-place compaction of destroyed buildings & castles
  let bWrite = 0;
  let playerCastleHpSum = 0;
  let playerCastlesAlive = 0;
  scratchLivingCastleFactions.clear();
  for (let i = 0; i < state.buildings.length; i++) {
    const b = state.buildings[i];
    if (b.hp > 0) {
      state.buildings[bWrite++] = b;
      if (b.kind === 'castle') {
        scratchLivingCastleFactions.add(b.faction);
        if (b.faction === 'player') {
          playerCastlesAlive += 1;
          playerCastleHpSum += Math.round(b.hp);
        }
      }
    }
  }
  state.buildings.length = bWrite;

  if (scratchLivingCastleFactions.size <= 2 && state.pacts.length > 0) {
    state.pacts.length = 0;
    state.lastEventMessage =
      'تنها ۲ فرمانده در میدان باقی مانده‌اند! تمام پیمان‌ها به‌طور کامل فسخ شد و امکان عقد قرارداد جدید وجود ندارد.';
    state.lastEventCounter += 1;
  }

  // 8. Check Win / Loss Conditions
  const myFaction: Faction = 'player';
  state.stats.playerCastleHp = playerCastleHpSum;
  state.stats.enemyCastles = buildEnemyCastleStatuses(
    state.buildings,
    state.activeEnemyFactions,
    state.factionCrests,
    state.aiDoctrines,
    state.factionNames
  );
  let aliveEnemyCastles = 0;
  for (let i = 0; i < state.stats.enemyCastles.length; i++) {
    if (state.stats.enemyCastles[i].hp > 0) aliveEnemyCastles += 1;
  }
  state.stats.enemyCastlesAlive = aliveEnemyCastles;

  if (state.stats.playerCastleHp <= 0) {
    state.phase = 'gameover';
    state.outcome = 'defeat';
    const layout = getFactionLayout(state, myFaction);
    events.push({
      type: 'defeat',
      x: layout.castleX,
      y: layout.castleY,
    });
  } else if (scratchLivingCastleFactions.size <= 1) {
    state.phase = 'gameover';
    state.outcome = playerCastlesAlive > 0 ? 'victory' : 'defeat';
    events.push({
      type: playerCastlesAlive > 0 ? 'victory' : 'defeat',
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

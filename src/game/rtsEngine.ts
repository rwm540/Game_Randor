import { DEFAULT_CREST_ID, assignFactionCrests, isValidCrestId } from './crests';
import {
  BUILDING_BLUEPRINTS,
  UNIT_BLUEPRINTS,
  canAffordBuilding,
  canAffordUnit,
  computeRationEfficiency,
  deductBuildingCost,
  deductUnitCost,
} from './economy';
import {
  generateFactionLayouts,
  generateProceduralTerrain,
  generateRandomMapSeed,
} from './terrain';
import {
  Building,
  BuildingKind,
  CrestId,
  DifficultyLevel,
  EnemyCastleStatus,
  EnemyFaction,
  Faction,
  FactionBaseLayout,
  GameMode,
  Particle,
  Projectile,
  Resources,
  RtsMatchState,
  TensionPhase,
  Unit,
  UnitKind,
  UnitRole,
} from './types';

export const WORLD_WIDTH = 5200;
export const WORLD_HEIGHT = 3200;
export const BREATHING_PHASE_SECONDS = 42;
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
  if (elapsedSeconds < BREATHING_PHASE_SECONDS) {
    return {
      tensionPhase: 'breathing',
      breathingRemainingSec: Math.ceil(BREATHING_PHASE_SECONDS - elapsedSeconds),
    };
  }
  if (elapsedSeconds < 82) {
    return { tensionPhase: 'skirmish', breathingRemainingSec: 0 };
  }
  if (elapsedSeconds < 130) {
    return { tensionPhase: 'intense', breathingRemainingSec: 0 };
  }
  return { tensionPhase: 'total_war', breathingRemainingSec: 0 };
}

function nextId(state: RtsMatchState, prefix: string): string {
  state.nextIdCounter += 1;
  return `${prefix}_${state.nextIdCounter}`;
}

function defaultResources(): Resources {
  return {
    water: 280,
    wheat: 280,
    wood: 340,
    stone: 280,
  };
}

function defaultAiResources(difficulty: DifficultyLevel): Resources {
  const bonus = difficulty === 'brutal' ? 90 : difficulty === 'hard' ? 30 : 0;
  return {
    water: 260 + bonus,
    wheat: 260 + bonus,
    wood: 310 + bonus,
    stone: 260 + bonus,
  };
}

export function getFactionColor(faction: Faction): string {
  return FACTION_META[faction].color;
}

export function getFactionLayout(state: RtsMatchState, faction: Faction): FactionBaseLayout {
  return state.factionLayouts?.[faction] ?? FACTION_META[faction];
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
  factionCrests: Record<Faction, CrestId>
): EnemyCastleStatus[] {
  return activeEnemies.map((faction) => {
    const castle = buildings.find((b) => b.faction === faction && b.kind === 'castle');
    return {
      faction,
      labelFa: FACTION_META[faction].labelFa,
      color: FACTION_META[faction].color,
      crestId: factionCrests[faction] ?? 'crest1',
      hp: Math.max(0, Math.round(castle?.hp ?? 0)),
      maxHp: castle?.maxHp ?? BUILDING_BLUEPRINTS.castle.maxHp,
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
  const difficulty: DifficultyLevel = options?.difficulty ?? 'hard';
  const playerCrestId: CrestId =
    options?.crestId && isValidCrestId(options.crestId) ? options.crestId : DEFAULT_CREST_ID;

  const factionCrests = assignFactionCrests(playerCrestId, activeEnemyFactions);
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
  const factionPopCap = {} as Record<Faction, number>;
  const factionRationEfficiency = {} as Record<Faction, number>;
  const aiTickTimers = {} as Record<EnemyFaction, number>;
  const aiWaveCounts = {} as Record<EnemyFaction, number>;

  factionResources.player = defaultResources();
  factionPopCap.player = 20;
  factionRationEfficiency.player = 1;

  for (let i = 0; i < ENEMY_FACTIONS.length; i++) {
    const ef = ENEMY_FACTIONS[i];
    factionResources[ef] = defaultAiResources(difficulty);
    factionPopCap[ef] = 20;
    factionRationEfficiency[ef] = 1;
    aiTickTimers[ef] = 1.6 + (i % 4) * 0.55;
    aiWaveCounts[ef] = 0;
  }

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
    factionResources,
    factionPopCap,
    factionRationEfficiency,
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
      tensionPhase: 'breathing',
      breathingRemainingSec: BREATHING_PHASE_SECONDS,
    },
    nextIdCounter: 100,
    lastEventMessage:
      mode === 'live'
        ? `نبرد لایو (${terrain.palette.labelFa}) با ${enemyCount} قلعه دشمن آغاز شد! فرصت آماده‌سازی: ${BREATHING_PHASE_SECONDS} ثانیه.`
        : `اقلیم ${terrain.palette.labelFa} · فرصت تنفس (${BREATHING_PHASE_SECONDS} ثانیه) پیش از هجوم ${enemyCount} قلعه دشمن!`,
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
    factionCrests
  );
  state.stats.enemyCastlesAlive = state.stats.enemyCastles.filter((c) => c.hp > 0).length;
  state.selectedBuildingId = playerBarracks.id;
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

  if (faction === 'player') {
    const inHomeTerritory =
      x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY;
    const nearFriendly = state.buildings.some(
      (b) => b.faction === 'player' && b.hp > 0 && Math.hypot(b.x - x, b.y - y) <= 490
    );
    if (!inHomeTerritory && !nearFriendly) return false;
  } else {
    if (x < bounds.minX || x > bounds.maxX || y < bounds.minY || y > bounds.maxY) {
      return false;
    }
  }

  for (const b of state.buildings) {
    if (b.hp <= 0) continue;
    const minDx = (b.width + bp.width) * 0.52;
    const minDy = (b.height + bp.height) * 0.52;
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

  // Clear trees directly under the new building footprint so construction stays smooth
  const bp = BUILDING_BLUEPRINTS[kind];
  if (state.trees?.length) {
    state.trees = state.trees.filter(
      (t) => Math.hypot(t.x - x, t.y - y) > Math.max(bp.width, bp.height) * 0.58
    );
  }

  if (faction === 'player') {
    state.stats.buildingsConstructed += 1;
    state.lastEventMessage = `${BUILDING_BLUEPRINTS[kind].labelFa} ساخته شد.`;
    state.lastEventCounter += 1;
    state.activeBuildMode = null;
  }

  const layout = getFactionLayout(state, faction);
  const building = createBuilding(state, kind, faction, x, y, 0.28, layout);
  state.buildings.push(building);
  return { ok: true, building };
}

export function queueUnitTraining(
  state: RtsMatchState,
  kind: UnitKind,
  faction: Faction,
  count = 1
): { ok: boolean; queued: number; reason?: string } {
  const barracks = state.buildings.find(
    (b) => b.faction === faction && b.kind === 'barracks' && b.hp > 0 && b.buildProgress >= 1
  );
  if (!barracks) {
    return { ok: false, queued: 0, reason: 'ابتدا یک پادگان فعال بسازید.' };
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
        reason: queued > 0 ? undefined : 'ظرفیت جمعیت پر است؛ خانه یا برج بسازید.',
      };
    }
    const res = state.factionResources[faction];
    if (!canAffordUnit(res, kind)) {
      return {
        ok: queued > 0,
        queued,
        reason: queued > 0 ? undefined : 'منابع آب، گندم، چوب یا سنگ کافی نیست.',
      };
    }
    state.factionResources[faction] = deductUnitCost(res, kind);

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
    state.lastEventMessage = `${queued} ${UNIT_BLUEPRINTS[kind].labelFa} در صف اعزام پادگان قرار گرفت.`;
    state.lastEventCounter += 1;
  }
  return { ok: true, queued };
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
  coinCost: number
): void {
  state.stats.coinsSpent += coinCost;
  const pRes = state.factionResources.player;
  if (packId === 'rations') {
    pRes.water += 160;
    pRes.wheat += 160;
    state.lastEventMessage = 'تدارکات اضطراری آب و گندم (+۱۶۰) به انبار رسید.';
  } else if (packId === 'materials') {
    pRes.wood += 140;
    pRes.stone += 140;
    state.lastEventMessage = 'محموله چوب و سنگ (+۱۴۰) تخلیه شد.';
  } else {
    const pBarracks =
      state.buildings.find((b) => b.faction === 'player' && b.kind === 'barracks' && b.hp > 0) ||
      state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle' && b.hp > 0);
    const layout = getFactionLayout(state, 'player');
    const sx = Math.max(120, Math.min(state.worldWidth - 120, (pBarracks?.x ?? layout.castleX) + layout.dirX * 115));
    const sy = Math.max(120, Math.min(state.worldHeight - 120, (pBarracks?.y ?? layout.castleY) + layout.dirY * 65));
    state.units.push(
      createUnit(state, 'tank', 'player', sx, sy, 'spearhead', layout.frontAngle),
      createUnit(state, 'rifle_elite', 'player', sx + 30, sy - 42, 'skirmisher', layout.frontAngle),
      createUnit(state, 'rifle_elite', 'player', sx + 30, sy + 42, 'skirmisher', layout.frontAngle)
    );
    state.lastEventMessage = 'اسکادران ویژه تانک و گارد آبی به خط مقدم پیوست!';
  }
  state.lastEventCounter += 1;
}

function updateResourceEconomy(state: RtsMatchState, dt: number): void {
  const activeFactions: Faction[] = ['player', ...state.activeEnemyFactions];
  const { tensionPhase } = computeTensionPhase(state.stats.elapsedSeconds);
  const diffScale = state.difficulty === 'brutal' ? 1.25 : state.difficulty === 'hard' ? 1.05 : 0.85;
  const aiIncomeBoost =
    (tensionPhase === 'breathing'
      ? 1.05
      : tensionPhase === 'skirmish'
        ? 1.2
        : tensionPhase === 'intense'
          ? 1.4
          : 1.65) * diffScale;

  for (const faction of activeFactions) {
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
      let mult = faction === 'player' ? 1.05 : aiIncomeBoost;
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

    state.factionRationEfficiency[faction] = computeRationEfficiency(res, fUnits);
    state.factionPopCap[faction] = computePopCap(state.buildings, faction);
  }
}

function updateSingleRivalAi(state: RtsMatchState, faction: EnemyFaction, dt: number): void {
  const castle = state.buildings.find(
    (b) => b.faction === faction && b.kind === 'castle' && b.hp > 0
  );
  if (!castle) return;

  state.aiTickTimers[faction] -= dt;
  if (state.aiTickTimers[faction] > 0) return;

  const elapsed = state.stats.elapsedSeconds;
  const { tensionPhase } = computeTensionPhase(elapsed);
  const diffTimerMult = state.difficulty === 'brutal' ? 0.78 : state.difficulty === 'hard' ? 1.0 : 1.28;

  // Breathing phase gives player 42s calm build-up while AI fortifies; then tension escalates rapidly
  const baseTimer =
    tensionPhase === 'breathing'
      ? 3.8
      : tensionPhase === 'skirmish'
        ? 3.0
        : tensionPhase === 'intense'
          ? 2.3
          : 1.75;
  state.aiTickTimers[faction] = baseTimer * diffTimerMult;

  const res = state.factionResources[faction];
  const placement = getFactionLayout(state, faction);
  const bounds = placement.zoneBounds;
  const aiBuildings = state.buildings.filter((b) => b.faction === faction && b.hp > 0);
  const aiFarms = aiBuildings.filter((b) => b.kind === 'farm').length;
  const aiQuarries = aiBuildings.filter((b) => b.kind === 'quarry').length;
  const aiHouses = aiBuildings.filter((b) => b.kind === 'house' || b.kind === 'apartment').length;
  const aiBarracks = aiBuildings.filter((b) => b.kind === 'barracks').length;

  const clampInZone = (x: number, y: number) => ({
    x: Math.max(bounds.minX + 35, Math.min(bounds.maxX - 35, x)),
    y: Math.max(bounds.minY + 35, Math.min(bounds.maxY - 35, y)),
  });

  if (aiFarms < 2 && canAffordBuilding(res, 'farm')) {
    const pos = clampInZone(
      castle.x + placement.dirX * (90 + aiFarms * 120),
      castle.y + placement.dirY * (240 + aiFarms * 40)
    );
    placeBuilding(state, 'farm', faction, pos.x, pos.y);
  } else if (aiQuarries < 2 && canAffordBuilding(res, 'quarry')) {
    const pos = clampInZone(
      castle.x + placement.dirX * (300 + aiQuarries * 105),
      castle.y - placement.dirY * 65
    );
    placeBuilding(state, 'quarry', faction, pos.x, pos.y);
  } else if (aiBarracks < 2 && canAffordBuilding(res, 'barracks')) {
    const pos = clampInZone(
      castle.x + placement.dirX * (245 + aiBarracks * 145),
      castle.y + placement.dirY * (130 - aiBarracks * 115)
    );
    placeBuilding(state, 'barracks', faction, pos.x, pos.y);
  } else if (aiHouses < 4 && canAffordBuilding(res, 'apartment')) {
    const pos = clampInZone(
      castle.x + placement.dirX * (125 + (aiHouses % 2) * 120),
      castle.y + placement.dirY * (60 + aiHouses * 75)
    );
    placeBuilding(state, 'apartment', faction, pos.x, pos.y);
  } else if (aiHouses < 3 && canAffordBuilding(res, 'house')) {
    const pos = clampInZone(
      castle.x + placement.dirX * (140 + (aiHouses % 2) * 110),
      castle.y + placement.dirY * (70 + aiHouses * 85)
    );
    placeBuilding(state, 'house', faction, pos.x, pos.y);
  }

  const aiUnits = state.units.filter((u) => u.faction === faction && !u.isDead);
  const trainBurst = tensionPhase === 'total_war' || state.difficulty === 'brutal' ? 2 : 1;
  if (aiUnits.length < state.factionPopCap[faction]) {
    if (
      elapsed > 16 &&
      aiUnits.filter((u) => u.kind === 'tank').length < (tensionPhase === 'total_war' ? 5 : 3) &&
      canAffordUnit(res, 'tank')
    ) {
      queueUnitTraining(state, 'tank', faction, 1);
    } else if (aiUnits.length % 3 === 1 && canAffordUnit(res, 'rifle_scout')) {
      queueUnitTraining(state, 'rifle_scout', faction, trainBurst);
    } else if (aiUnits.length % 2 === 0 && canAffordUnit(res, 'rifle_elite')) {
      queueUnitTraining(state, 'rifle_elite', faction, trainBurst);
    } else if (canAffordUnit(res, 'rifle_diamond')) {
      queueUnitTraining(state, 'rifle_diamond', faction, trainBurst);
    } else if (canAffordUnit(res, 'rifle_square')) {
      queueUnitTraining(state, 'rifle_square', faction, trainBurst);
    }
  }

  if (tensionPhase === 'breathing') {
    return;
  }

  const minWaveUnits =
    state.difficulty === 'normal'
      ? 5
      : tensionPhase === 'skirmish'
        ? 3
        : tensionPhase === 'intense'
          ? 4
          : 3;
  const idleOrReady = aiUnits.filter((u) => !u.hasMoveOrder);
  if (idleOrReady.length >= minWaveUnits) {
    state.aiWaveCounts[faction] += 1;
    const wave = state.aiWaveCounts[faction];

    const playerCastle = state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle' && b.hp > 0);
    const hostileCastles = state.buildings.filter(
      (b) => b.faction !== faction && b.kind === 'castle' && b.hp > 0
    );
    if (hostileCastles.length === 0) return;

    hostileCastles.sort(
      (a, b) => Math.hypot(a.x - castle.x, a.y - castle.y) - Math.hypot(b.x - castle.x, b.y - castle.y)
    );

    const primaryTarget =
      playerCastle && (tensionPhase === 'intense' || tensionPhase === 'total_war' || wave % 2 === 1)
        ? playerCastle
        : hostileCastles[0];

    const playerProduction = state.buildings.filter(
      (b) => b.faction === 'player' && b.hp > 0 && (b.kind === 'farm' || b.kind === 'quarry' || b.kind === 'barracks')
    );
    const raidTarget =
      playerProduction.length > 0
        ? playerProduction[wave % playerProduction.length]
        : primaryTarget;

    const flankers = idleOrReady.filter((u) => u.role === 'flanker' || u.kind === 'rifle_scout');
    const spearhead = idleOrReady.filter((u) => u.kind === 'tank' || u.kind === 'rifle_elite');
    const skirmishers = idleOrReady.filter((u) => !flankers.includes(u) && !spearhead.includes(u));

    if (skirmishers.length > 0) {
      const destX =
        tensionPhase === 'skirmish'
          ? (castle.x + primaryTarget.x) * 0.52 + (wave % 2 === 0 ? 130 : -130)
          : primaryTarget.x + placement.dirX * 160;
      const destY =
        tensionPhase === 'skirmish'
          ? (castle.y + primaryTarget.y) * 0.52 + (wave % 3 === 0 ? -110 : 110)
          : primaryTarget.y + placement.dirY * 120;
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
        Math.max(140, Math.min(state.worldWidth - 140, raidTarget.x + 90)),
        Math.max(140, Math.min(state.worldHeight - 140, raidTarget.y - 80)),
        faction
      );
    }
    if (spearhead.length > 0) {
      issueMoveArcCommand(
        state,
        spearhead.map((u) => u.id),
        Math.max(140, Math.min(state.worldWidth - 140, primaryTarget.x + 130)),
        Math.max(140, Math.min(state.worldHeight - 140, primaryTarget.y - 100)),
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

  if (prevPhase === 'breathing' && tensionPhase === 'skirmish') {
    state.lastEventMessage = 'پایان فاز تنفس! نیروهای دشمن حملات خود را آغاز کردند!';
    state.lastEventCounter += 1;
  } else if (prevPhase === 'skirmish' && tensionPhase === 'intense') {
    state.lastEventMessage = 'تنش شدید نبرد! امواج زرهی و تانک‌های دشمن نزدیک می‌شوند!';
    state.lastEventCounter += 1;
  } else if (prevPhase === 'intense' && tensionPhase === 'total_war') {
    state.lastEventMessage = 'جنگ تمام‌عیار! حداکثر فشار از سوی قلعه‌های دشمن!';
    state.lastEventCounter += 1;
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

  // 3. Barracks Training Queue
  const diffTrainMult = state.difficulty === 'brutal' ? 1.25 : state.difficulty === 'hard' ? 1.05 : 0.85;
  const aiTrainMult =
    (tensionPhase === 'intense' ? 1.25 : tensionPhase === 'total_war' ? 1.48 : 1.0) * diffTrainMult;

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
    const rate = order.faction === 'player' ? eff : eff * aiTrainMult;
    order.remainingTime -= dt * rate;
    if (order.remainingTime <= 0) {
      completedQueueIds.add(order.id);
      const placement = getFactionLayout(state, order.faction);
      const jitterY = (Math.random() - 0.5) * 90;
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
        Math.max(40, Math.min(state.worldWidth - 40, barracks.x + placement.dirX * 82)),
        Math.max(40, Math.min(state.worldHeight - 40, barracks.y + jitterY)),
        role,
        placement.frontAngle
      );
      spawned.targetX = barracks.rallyX + (Math.random() - 0.5) * 55;
      spawned.targetY = barracks.rallyY + (Math.random() - 0.5) * 90;
      spawned.hasMoveOrder = true;
      state.units.push(spawned);
      if (order.faction === 'player') {
        state.stats.unitsTrained += 1;
        events.push({ type: 'train', x: spawned.x, y: spawned.y });
      }
    }
  }
  if (completedQueueIds.size > 0) {
    state.trainingQueue = state.trainingQueue.filter((q) => !completedQueueIds.has(q.id));
  }

  // 4. All Active AI Rival Commanders (up to 12)
  for (const rival of state.activeEnemyFactions) {
    updateSingleRivalAi(state, rival, dt);
  }

  // 5. Decay transient tactical arcs & update cohesion
  for (const arc of state.tacticalArcs) {
    if (arc.ttl < 9000) arc.ttl -= dt;
    arc.cohesionPct = Math.round(state.factionRationEfficiency[arc.faction] * 100);
  }
  state.tacticalArcs = state.tacticalArcs.filter((a) => a.ttl > 0);

  // 6. Unit Movement, Target Acquisition, Windup & Firing
  const diffDmgMult = state.difficulty === 'brutal' ? 1.15 : state.difficulty === 'hard' ? 1.0 : 0.85;
  const aiDamageMult =
    (tensionPhase === 'total_war' ? 1.18 : tensionPhase === 'intense' ? 1.08 : 1.0) * diffDmgMult;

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
      if (other.faction === u.faction || other.isDead) continue;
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
      if (b.faction === u.faction || b.hp <= 0) continue;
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

    if (u.windupTimer > 0) {
      u.windupTimer -= dt;
      if (u.windupTimer <= 0 && bestTarget) {
        const aimAngle = Math.atan2(bestTarget.y - u.y, bestTarget.x - u.x);
        u.angle = aimAngle;
        const muzzleDist = u.radius + 10;
        const mx = u.x + Math.cos(aimAngle) * muzzleDist;
        const my = u.y + Math.sin(aimAngle) * muzzleDist;
        const projSpeed = u.kind === 'tank' ? 460 : 540;
        const dmgScale = (0.8 + eff * 0.2) * (u.faction === 'player' ? 1 : aiDamageMult);
        const proj: Projectile = {
          id: nextId(state, 'prj'),
          faction: u.faction,
          kind: u.kind === 'tank' ? 'shell' : 'bullet',
          x: mx,
          y: my,
          vx: Math.cos(aimAngle) * projSpeed,
          vy: Math.sin(aimAngle) * projSpeed,
          damage: Math.round(u.damage * dmgScale),
          radius: u.kind === 'tank' ? 6 : 3.8,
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
      u.angle = Math.atan2(bestTarget.y - u.y, bestTarget.x - u.x);
      u.vx *= 0.7;
      u.vy *= 0.7;
      if (u.fireCooldown <= 0) {
        u.windupTimer = u.windupDuration;
        u.pendingTargetId = bestTarget.id;
      }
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

  // 7. Projectile Ballistics & Impacts
  const survivingProjectiles: Projectile[] = [];
  for (const p of state.projectiles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.ttl -= dt;
    if (p.ttl <= 0) continue;

    let hit = false;
    for (const u of state.units) {
      if (u.faction === p.faction || u.isDead) continue;
      if (Math.hypot(u.x - p.x, u.y - p.y) <= u.radius + p.radius + 4) {
        u.hp -= p.damage;
        u.hitFlash = 0.06;
        const norm = Math.hypot(p.vx, p.vy) || 1;
        const kb = p.kind === 'shell' ? 12 : 4;
        u.x += (p.vx / norm) * kb;
        u.y += (p.vy / norm) * kb;
        hit = true;
        spawnBurst(
          particles,
          p.x,
          p.y,
          p.kind === 'shell' ? 14 : 4,
          p.kind === 'shell' ? '#DC2626' : '#F59E0B'
        );
        events.push({ type: 'hit', x: p.x, y: p.y });
        if (p.kind === 'shell') {
          state.cameraShake = Math.min(1, state.cameraShake + 0.28);
        }
        if (u.hp <= 0) {
          u.hp = 0;
          u.isDead = true;
          u.koTimer = 0.35;
          if (u.faction !== 'player') {
            state.stats.enemyUnitsDefeated += 1;
            if (state.mode === 'live' && p.faction === 'player') {
              state.pendingLiveCoinsToCredit += 1;
              state.stats.liveCoinsEarned += 1;
              events.push({ type: 'coin', x: u.x, y: u.y });
            }
          }
          state.hitstopTimer = Math.max(state.hitstopTimer, 0.035);
          state.cameraShake = Math.min(1, state.cameraShake + 0.35);
          spawnBurst(particles, u.x, u.y, 16, '#24221C');
          events.push({ type: 'explosion', x: u.x, y: u.y });
        }
        break;
      }
    }

    if (!hit) {
      for (const b of state.buildings) {
        if (b.faction === p.faction || b.hp <= 0) continue;
        if (
          Math.abs(p.x - b.x) <= b.width * 0.5 + p.radius &&
          Math.abs(p.y - b.y) <= b.height * 0.5 + p.radius
        ) {
          b.hp -= p.damage;
          b.hitFlash = 0.06;
          hit = true;
          spawnBurst(particles, p.x, p.y, p.kind === 'shell' ? 12 : 4, '#B91C1C');
          events.push({ type: 'hit', x: p.x, y: p.y });
          if (b.hp <= 0) {
            b.hp = 0;
            if (state.mode === 'live' && p.faction === 'player' && b.faction !== 'player') {
              const reward = b.kind === 'castle' ? 12 : 3;
              state.pendingLiveCoinsToCredit += reward;
              state.stats.liveCoinsEarned += reward;
              events.push({ type: 'coin', x: b.x, y: b.y });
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

  state.units = state.units.filter((u) => !u.isDead || u.koTimer > 0);
  state.selectedUnitIds = state.selectedUnitIds.filter((id) =>
    state.units.some((u) => u.id === id && !u.isDead)
  );
  state.buildings = state.buildings.filter((b) => b.hp > 0 || b.kind === 'castle');

  // 8. Check Win / Loss Conditions across all Active Enemy Castles
  const playerCastle = state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle');
  state.stats.playerCastleHp = Math.max(0, Math.round(playerCastle?.hp ?? 0));
  state.stats.enemyCastles = buildEnemyCastleStatuses(
    state.buildings,
    state.activeEnemyFactions,
    state.factionCrests
  );
  state.stats.enemyCastlesAlive = state.stats.enemyCastles.filter((c) => c.hp > 0).length;

  if (state.stats.enemyCastlesAlive === 0) {
    state.phase = 'gameover';
    state.outcome = 'victory';
    if (state.mode === 'live') {
      state.pendingLiveCoinsToCredit += 20;
      state.stats.liveCoinsEarned += 20;
      events.push({ type: 'coin', x: state.worldWidth * 0.5, y: state.worldHeight * 0.5 });
    }
    events.push({ type: 'victory', x: state.worldWidth * 0.5, y: state.worldHeight * 0.5 });
  } else if (state.stats.playerCastleHp <= 0) {
    state.phase = 'gameover';
    state.outcome = 'defeat';
    events.push({
      type: 'defeat',
      x: playerCastle?.x ?? state.factionLayouts.player.castleX,
      y: playerCastle?.y ?? state.factionLayouts.player.castleY,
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

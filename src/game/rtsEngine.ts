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
  Building,
  BuildingKind,
  EnemyCastleStatus,
  EnemyFaction,
  Faction,
  GameMode,
  Particle,
  Projectile,
  ResourceNode,
  Resources,
  RtsMatchState,
  TensionPhase,
  Unit,
  UnitKind,
  UnitRole,
} from './types';

export const WORLD_WIDTH = 3400;
export const WORLD_HEIGHT = 2040;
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
    castleX: 280,
    castleY: WORLD_HEIGHT - 300,
    frontAngle: -0.45,
    dirX: 1,
    dirY: -1,
    zoneBounds: { minX: 70, maxX: 1900, minY: 880, maxY: WORLD_HEIGHT - 70 },
  },
  enemy_1: {
    labelFa: 'سرخ',
    color: '#B91C1C',
    castleX: 3120,
    castleY: 310,
    frontAngle: Math.PI - 0.45,
    dirX: -1,
    dirY: 1,
    zoneBounds: { minX: 1820, maxX: 3330, minY: 70, maxY: 960 },
  },
  enemy_2: {
    labelFa: 'بنفش',
    color: '#7C3AED',
    castleX: 280,
    castleY: 300,
    frontAngle: 0.45,
    dirX: 1,
    dirY: 1,
    zoneBounds: { minX: 70, maxX: 1580, minY: 70, maxY: 940 },
  },
  enemy_3: {
    labelFa: 'کهربایی',
    color: '#C2410C',
    castleX: 3120,
    castleY: WORLD_HEIGHT - 300,
    frontAngle: -Math.PI + 0.45,
    dirX: -1,
    dirY: -1,
    zoneBounds: { minX: 1820, maxX: 3330, minY: 1060, maxY: WORLD_HEIGHT - 70 },
  },
  enemy_4: {
    labelFa: 'سبز تیره',
    color: '#15803D',
    castleX: 1700,
    castleY: 280,
    frontAngle: Math.PI * 0.5,
    dirX: 0,
    dirY: 1,
    zoneBounds: { minX: 900, maxX: 2500, minY: 70, maxY: 850 },
  },
  enemy_5: {
    labelFa: 'زرشکی',
    color: '#9F1239',
    castleX: 3100,
    castleY: 1020,
    frontAngle: Math.PI,
    dirX: -1,
    dirY: 0,
    zoneBounds: { minX: 2100, maxX: 3330, minY: 500, maxY: 1500 },
  },
  enemy_6: {
    labelFa: 'فیروزه‌ای',
    color: '#0F766E',
    castleX: 1000,
    castleY: 300,
    frontAngle: 0.9,
    dirX: 1,
    dirY: 1,
    zoneBounds: { minX: 400, maxX: 1700, minY: 70, maxY: 900 },
  },
  enemy_7: {
    labelFa: 'نیلی',
    color: '#4338CA',
    castleX: 2400,
    castleY: 300,
    frontAngle: 2.2,
    dirX: -1,
    dirY: 1,
    zoneBounds: { minX: 1700, maxX: 3000, minY: 70, maxY: 900 },
  },
  enemy_8: {
    labelFa: 'نارنجی',
    color: '#D97706',
    castleX: 2050,
    castleY: 1720,
    frontAngle: -2.5,
    dirX: -1,
    dirY: -1,
    zoneBounds: { minX: 1350, maxX: 2700, minY: 1100, maxY: 1960 },
  },
  enemy_9: {
    labelFa: 'خاکستری',
    color: '#374151',
    castleX: 950,
    castleY: 800,
    frontAngle: 1.3,
    dirX: -1,
    dirY: 1,
    zoneBounds: { minX: 400, maxX: 1500, minY: 350, maxY: 1200 },
  },
  enemy_10: {
    labelFa: 'قهوه‌ای',
    color: '#78350F',
    castleX: 2450,
    castleY: 920,
    frontAngle: Math.PI - 0.3,
    dirX: -1,
    dirY: 1,
    zoneBounds: { minX: 1850, maxX: 3000, minY: 500, maxY: 1400 },
  },
  enemy_11: {
    labelFa: 'سرمه‌ای',
    color: '#1E3A8A',
    castleX: 1700,
    castleY: 720,
    frontAngle: Math.PI * 0.65,
    dirX: -1,
    dirY: 1,
    zoneBounds: { minX: 1100, maxX: 2300, minY: 350, maxY: 1250 },
  },
  enemy_12: {
    labelFa: 'ارغوانی',
    color: '#A21CAF',
    castleX: 2780,
    castleY: 1420,
    frontAngle: -2.8,
    dirX: -1,
    dirY: -1,
    zoneBounds: { minX: 2100, maxX: 3300, minY: 900, maxY: 1950 },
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

export function clampEnemyCount(count: number, min = 1, max = MAX_ENEMIES): number {
  const n = Math.floor(Number(count));
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

export function rollRandomLiveEnemyCount(): number {
  return MIN_LIVE_ENEMIES + Math.floor(Math.random() * (MAX_ENEMIES - MIN_LIVE_ENEMIES + 1));
}

export function getArenaDimensions(enemyCount: number): { width: number; height: number } {
  if (enemyCount <= 4) return { width: 3400, height: 2040 };
  if (enemyCount <= 8) return { width: 4100, height: 2460 };
  return { width: 4800, height: 2880 };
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
    water: 240,
    wheat: 240,
    wood: 290,
    stone: 240,
  };
}

function defaultAiResources(): Resources {
  return {
    water: 240,
    wheat: 240,
    wood: 290,
    stone: 240,
  };
}

export function getFactionColor(faction: Faction): string {
  return FACTION_META[faction].color;
}

interface BasePlacement {
  castleX: number;
  castleY: number;
  dirX: number;
  dirY: number;
  frontAngle: number;
  zoneBounds: { minX: number; maxX: number; minY: number; maxY: number };
}

function computeBasePlacement(
  faction: Faction,
  enemyCount: number,
  worldW: number,
  worldH: number
): BasePlacement {
  if (faction === 'player') {
    return {
      castleX: 280,
      castleY: worldH - 300,
      dirX: 1,
      dirY: -1,
      frontAngle: -0.45,
      zoneBounds: { minX: 70, maxX: Math.round(worldW * 0.54), minY: Math.round(worldH * 0.44), maxY: worldH - 70 },
    };
  }

  const idx = ENEMY_FACTIONS.indexOf(faction);
  // Pre-planned spread slots keeping player SW corner clear (>= 1150px away) and >= 680px between castles
  const normalizedSlots: Array<[number, number]> = [
    [0.91, 0.14], // NE corner
    [0.11, 0.14], // NW corner
    [0.91, 0.85], // SE corner
    [0.50, 0.13], // N center
    [0.90, 0.50], // E center
    [0.31, 0.16], // NNW
    [0.71, 0.15], // NNE
    [0.64, 0.85], // SSE
    [0.24, 0.41], // Mid-NW
    [0.72, 0.46], // Mid-E
    [0.49, 0.40], // Center-N
    [0.76, 0.68], // Mid-SE
  ];

  const [nx, ny] = normalizedSlots[Math.max(0, idx) % normalizedSlots.length];
  // Scale cleanly for low vs high counts
  const cx = Math.round(Math.max(240, Math.min(worldW - 240, nx * worldW)));
  const cy = Math.round(Math.max(230, Math.min(worldH - 230, ny * worldH)));

  const playerX = 280;
  const playerY = worldH - 300;
  const toPlayerAngle = Math.atan2(playerY - cy, playerX - cx);
  const dirX = Math.cos(toPlayerAngle) >= 0 ? 1 : -1;
  const dirY = Math.sin(toPlayerAngle) >= 0 ? 1 : -1;
  const padX = enemyCount <= 4 ? 560 : 420;
  const padY = enemyCount <= 4 ? 420 : 330;

  return {
    castleX: cx,
    castleY: cy,
    dirX,
    dirY,
    frontAngle: toPlayerAngle,
    zoneBounds: {
      minX: Math.max(70, cx - padX),
      maxX: Math.min(worldW - 70, cx + padX),
      minY: Math.max(70, cy - padY),
      maxY: Math.min(worldH - 70, cy + padY),
    },
  };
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
  const meta = dirOverride ?? FACTION_META[faction];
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
    rallyX: Math.max(90, Math.min(state.worldWidth - 90, x + meta.dirX * 190)),
    rallyY: Math.max(90, Math.min(state.worldHeight - 90, y + meta.dirY * 110)),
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
  const angle = frontAngleOverride ?? FACTION_META[faction].frontAngle;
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
  activeEnemies: EnemyFaction[]
): EnemyCastleStatus[] {
  return activeEnemies.map((faction) => {
    const castle = buildings.find((b) => b.faction === faction && b.kind === 'castle');
    return {
      faction,
      labelFa: FACTION_META[faction].labelFa,
      color: FACTION_META[faction].color,
      hp: Math.max(0, Math.round(castle?.hp ?? 0)),
      maxHp: castle?.maxHp ?? BUILDING_BLUEPRINTS.castle.maxHp,
    };
  });
}

function spawnBaseForFaction(
  state: RtsMatchState,
  faction: Faction,
  placement: BasePlacement
): Building {
  const cx = placement.castleX;
  const cy = placement.castleY;
  const dx = placement.dirX;
  const dy = placement.dirY;

  const castle = createBuilding(state, 'castle', faction, cx, cy, 1, placement);
  const house1 = createBuilding(state, 'house', faction, cx + dx * 155, cy - dy * 80, 1, placement);
  const apt1 = createBuilding(state, 'apartment', faction, cx + dx * 55, cy + dy * 165, 1, placement);
  const barracks = createBuilding(state, 'barracks', faction, cx + dx * 255, cy + dy * 130, 1, placement);
  const farm = createBuilding(state, 'farm', faction, cx - dx * 65, cy + dy * 155, 1, placement);

  state.buildings.push(castle, house1, apt1, barracks, farm);

  const fx = Math.max(120, Math.min(state.worldWidth - 120, cx + dx * 370));
  const fy = Math.max(120, Math.min(state.worldHeight - 120, cy + dy * 210));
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
    radius: 115,
    cohesionPct: 100,
    ttl: 9999,
  });

  return barracks;
}

function buildResourceNodes(worldW: number, worldH: number): ResourceNode[] {
  const rx = (t: number) => Math.round(t * worldW);
  const ry = (t: number) => Math.round(t * worldH);
  return [
    // Crossroads & Central Contest Zone
    { id: 'res_c_st1', kind: 'stone', x: rx(0.50), y: ry(0.41), radius: 44, remaining: 2600, maxAmount: 2600 },
    { id: 'res_c_st2', kind: 'stone', x: rx(0.50), y: ry(0.59), radius: 44, remaining: 2600, maxAmount: 2600 },
    { id: 'res_c_wd1', kind: 'wood', x: rx(0.43), y: ry(0.50), radius: 44, remaining: 2600, maxAmount: 2600 },
    { id: 'res_c_wd2', kind: 'wood', x: rx(0.57), y: ry(0.50), radius: 44, remaining: 2600, maxAmount: 2600 },
    // West flank (near Player expansion)
    { id: 'res_w_wa', kind: 'water', x: rx(0.19), y: ry(0.56), radius: 46, remaining: 2200, maxAmount: 2200 },
    { id: 'res_w_wh', kind: 'wheat', x: rx(0.30), y: ry(0.62), radius: 46, remaining: 2200, maxAmount: 2200 },
    { id: 'res_w_wd', kind: 'wood', x: rx(0.14), y: ry(0.65), radius: 40, remaining: 2000, maxAmount: 2000 },
    // North flank
    { id: 'res_n_wa', kind: 'water', x: rx(0.50), y: ry(0.22), radius: 46, remaining: 2200, maxAmount: 2200 },
    { id: 'res_n_wh', kind: 'wheat', x: rx(0.39), y: ry(0.27), radius: 46, remaining: 2200, maxAmount: 2200 },
    { id: 'res_n_st', kind: 'stone', x: rx(0.61), y: ry(0.26), radius: 42, remaining: 2200, maxAmount: 2200 },
    // East flank
    { id: 'res_e_wa', kind: 'water', x: rx(0.81), y: ry(0.50), radius: 46, remaining: 2200, maxAmount: 2200 },
    { id: 'res_e_wh', kind: 'wheat', x: rx(0.69), y: ry(0.50), radius: 46, remaining: 2200, maxAmount: 2200 },
    { id: 'res_e_wd', kind: 'wood', x: rx(0.86), y: ry(0.60), radius: 40, remaining: 2000, maxAmount: 2000 },
    // South flank
    { id: 'res_s_wa', kind: 'water', x: rx(0.45), y: ry(0.82), radius: 46, remaining: 2200, maxAmount: 2200 },
    { id: 'res_s_wh', kind: 'wheat', x: rx(0.35), y: ry(0.77), radius: 46, remaining: 2200, maxAmount: 2200 },
    { id: 'res_s_st', kind: 'stone', x: rx(0.56), y: ry(0.77), radius: 42, remaining: 2200, maxAmount: 2200 },
  ];
}

export function createInitialMatchState(
  phase: 'title' | 'playing' = 'playing',
  mode: GameMode = 'demo',
  demoPlayerName = 'فرمانده',
  requestedEnemyCount?: number
): RtsMatchState {
  const enemyCount =
    mode === 'live'
      ? requestedEnemyCount !== undefined
        ? clampEnemyCount(requestedEnemyCount, MIN_LIVE_ENEMIES, MAX_ENEMIES)
        : rollRandomLiveEnemyCount()
      : clampEnemyCount(requestedEnemyCount ?? 3, 1, MAX_ENEMIES);

  const activeEnemyFactions = ENEMY_FACTIONS.slice(0, enemyCount);
  const { width: worldWidth, height: worldHeight } = getArenaDimensions(enemyCount);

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
    factionResources[ef] = defaultAiResources();
    factionPopCap[ef] = 20;
    factionRationEfficiency[ef] = 1;
    aiTickTimers[ef] = 1.6 + (i % 4) * 0.55;
    aiWaveCounts[ef] = 0;
  }

  const state: RtsMatchState = {
    worldWidth,
    worldHeight,
    mode,
    demoPlayerName,
    phase,
    outcome: 'none',
    activeEnemyFactions,
    factionResources,
    factionPopCap,
    factionRationEfficiency,
    buildings: [],
    units: [],
    resourceNodes: buildResourceNodes(worldWidth, worldHeight),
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
        ? `نبرد لایو با ${enemyCount} قلعه دشمن آغاز شد! فرصت آماده‌سازی: ${BREATHING_PHASE_SECONDS} ثانیه (هر کوین = $0.50).`
        : `فرصت تنفس و آماده‌سازی (${BREATHING_PHASE_SECONDS} ثانیه) پیش از هجوم ${enemyCount} قلعه دشمن!`,
    lastEventCounter: 0,
  };

  const playerPlacement = computeBasePlacement('player', enemyCount, worldWidth, worldHeight);
  const playerBarracks = spawnBaseForFaction(state, 'player', playerPlacement);

  for (const enemy of activeEnemyFactions) {
    const placement = computeBasePlacement(enemy, enemyCount, worldWidth, worldHeight);
    spawnBaseForFaction(state, enemy, placement);
  }

  state.factionPopCap.player = computePopCap(state.buildings, 'player');
  for (const ef of activeEnemyFactions) {
    state.factionPopCap[ef] = computePopCap(state.buildings, ef);
  }

  state.stats.enemyCastles = buildEnemyCastleStatuses(state.buildings, activeEnemyFactions);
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
  const margin = 64;
  if (x < margin || x > state.worldWidth - margin || y < margin || y > state.worldHeight - margin) {
    return false;
  }

  if (faction === 'player') {
    const inHomeTerritory = x <= state.worldWidth * 0.46 && y >= state.worldHeight * 0.44;
    const nearFriendly = state.buildings.some(
      (b) => b.faction === 'player' && b.hp > 0 && Math.hypot(b.x - x, b.y - y) <= 440
    );
    if (!inHomeTerritory && !nearFriendly) return false;
  } else {
    const placement = computeBasePlacement(
      faction,
      state.activeEnemyFactions.length,
      state.worldWidth,
      state.worldHeight
    );
    const bounds = placement.zoneBounds;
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
  if (faction === 'player') {
    state.stats.buildingsConstructed += 1;
    state.lastEventMessage = `${BUILDING_BLUEPRINTS[kind].labelFa} ساخته شد.`;
    state.lastEventCounter += 1;
    state.activeBuildMode = null;
  }

  const placement = computeBasePlacement(
    faction,
    state.activeEnemyFactions.length,
    state.worldWidth,
    state.worldHeight
  );
  const building = createBuilding(state, kind, faction, x, y, 0.25, placement);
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
    Math.hypot(dx, dy) > 12 ? Math.atan2(dy, dx) : FACTION_META[faction].frontAngle;

  const arcRadius = Math.max(70, Math.min(185, 55 + movingUnits.length * 14));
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
    pRes.water += 140;
    pRes.wheat += 140;
    state.lastEventMessage = 'تدارکات اضطراری آب و گندم (+۱۴۰) به انبار رسید.';
  } else if (packId === 'materials') {
    pRes.wood += 120;
    pRes.stone += 120;
    state.lastEventMessage = 'محموله چوب و سنگ (+۱۲۰) تخلیه شد.';
  } else {
    const pBarracks =
      state.buildings.find((b) => b.faction === 'player' && b.kind === 'barracks' && b.hp > 0) ||
      state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle' && b.hp > 0);
    const sx = (pBarracks?.x ?? 490) + 110;
    const sy = (pBarracks?.y ?? state.worldHeight - 360) - 60;
    state.units.push(
      createUnit(state, 'tank', 'player', sx, sy, 'spearhead'),
      createUnit(state, 'rifle_elite', 'player', sx + 30, sy - 42, 'skirmisher'),
      createUnit(state, 'rifle_elite', 'player', sx + 30, sy + 42, 'skirmisher')
    );
    state.lastEventMessage = 'اسکادران ویژه تانک و گارد آبی به خط مقدم پیوست!';
  }
  state.lastEventCounter += 1;
}

function updateResourceEconomy(state: RtsMatchState, dt: number): void {
  const activeFactions: Faction[] = ['player', ...state.activeEnemyFactions];
  const { tensionPhase } = computeTensionPhase(state.stats.elapsedSeconds);
  const aiIncomeBoost =
    tensionPhase === 'breathing'
      ? 1.05
      : tensionPhase === 'skirmish'
        ? 1.2
        : tensionPhase === 'intense'
          ? 1.4
          : 1.65;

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
      let mult = faction === 'player' ? 1 : aiIncomeBoost;
      if (b.kind === 'farm' || b.kind === 'quarry') {
        const nearNode = state.resourceNodes.some(
          (n) =>
            n.remaining > 0 &&
            Math.hypot(n.x - b.x, n.y - b.y) < 195 &&
            ((b.kind === 'farm' && (n.kind === 'water' || n.kind === 'wheat')) ||
              (b.kind === 'quarry' && (n.kind === 'wood' || n.kind === 'stone')))
        );
        if (nearNode) mult *= 1.65;
      }
      dWater += bp.waterPerSec * mult;
      dWheat += bp.wheatPerSec * mult;
      dWood += bp.woodPerSec * mult;
      dStone += bp.stonePerSec * mult;
    }

    for (const u of state.units) {
      if (u.faction !== faction || u.isDead) continue;
      for (const n of state.resourceNodes) {
        if (n.remaining <= 0) continue;
        if (Math.hypot(u.x - n.x, u.y - n.y) < n.radius + 75) {
          const harvest = 0.9 * dt;
          n.remaining = Math.max(0, n.remaining - harvest);
          res[n.kind] += harvest;
          break;
        }
      }
    }

    const foodUpkeep = fUnits * 0.22;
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

  // Breathing phase gives player 42s calm build-up while AI fortifies; then tension escalates rapidly
  state.aiTickTimers[faction] =
    tensionPhase === 'breathing'
      ? 3.8
      : tensionPhase === 'skirmish'
        ? 3.0
        : tensionPhase === 'intense'
          ? 2.3
          : 1.75;

  const res = state.factionResources[faction];
  const placement = computeBasePlacement(
    faction,
    state.activeEnemyFactions.length,
    state.worldWidth,
    state.worldHeight
  );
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

  // Hard AI prioritizes economy + double barracks + apartments
  if (aiFarms < 2 && canAffordBuilding(res, 'farm')) {
    const pos = clampInZone(
      castle.x + placement.dirX * (85 + aiFarms * 115),
      castle.y + placement.dirY * (235 + aiFarms * 35)
    );
    placeBuilding(state, 'farm', faction, pos.x, pos.y);
  } else if (aiQuarries < 2 && canAffordBuilding(res, 'quarry')) {
    const pos = clampInZone(
      castle.x + placement.dirX * (290 + aiQuarries * 100),
      castle.y - placement.dirY * 60
    );
    placeBuilding(state, 'quarry', faction, pos.x, pos.y);
  } else if (aiBarracks < 2 && canAffordBuilding(res, 'barracks')) {
    const pos = clampInZone(
      castle.x + placement.dirX * (235 + aiBarracks * 135),
      castle.y + placement.dirY * (120 - aiBarracks * 110)
    );
    placeBuilding(state, 'barracks', faction, pos.x, pos.y);
  } else if (aiHouses < 4 && canAffordBuilding(res, 'apartment')) {
    const pos = clampInZone(
      castle.x + placement.dirX * (120 + (aiHouses % 2) * 115),
      castle.y + placement.dirY * (55 + aiHouses * 75)
    );
    placeBuilding(state, 'apartment', faction, pos.x, pos.y);
  } else if (aiHouses < 3 && canAffordBuilding(res, 'house')) {
    const pos = clampInZone(
      castle.x + placement.dirX * (135 + (aiHouses % 2) * 105),
      castle.y + placement.dirY * (65 + aiHouses * 80)
    );
    placeBuilding(state, 'house', faction, pos.x, pos.y);
  }

  // Aggressive mixed army training (tanks + vanguard elites + diamond + scouts)
  const aiUnits = state.units.filter((u) => u.faction === faction && !u.isDead);
  const trainBurst = tensionPhase === 'total_war' ? 2 : 1;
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

  // During breathing phase, AI ONLY fortifies around its own base — NO player rushes yet!
  if (tensionPhase === 'breathing') {
    return;
  }

  const minWaveUnits = tensionPhase === 'skirmish' ? 3 : tensionPhase === 'intense' ? 4 : 3;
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

    // Hard mode biases strongly toward attacking the player once tension spikes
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
          ? (castle.x + primaryTarget.x) * 0.52 + (wave % 2 === 0 ? 110 : -110)
          : primaryTarget.x + 160;
      const destY =
        tensionPhase === 'skirmish'
          ? (castle.y + primaryTarget.y) * 0.52 + (wave % 3 === 0 ? -90 : 90)
          : primaryTarget.y - 120;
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
      b.buildProgress = Math.min(1, b.buildProgress + dt * 0.45);
      if (b.buildProgress >= 1) {
        events.push({ type: 'build', x: b.x, y: b.y });
      }
    }
  }

  // 2. Economy & Rations
  updateResourceEconomy(state, dt);

  // 3. Barracks Training Queue (AI gets escalating training rate in Intense & Total War phases)
  const aiTrainMult =
    tensionPhase === 'intense' ? 1.25 : tensionPhase === 'total_war' ? 1.48 : 1.0;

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
      const placement = computeBasePlacement(
        order.faction,
        state.activeEnemyFactions.length,
        state.worldWidth,
        state.worldHeight
      );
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
        Math.max(40, Math.min(state.worldWidth - 40, barracks.x + placement.dirX * 72)),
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
  const aiDamageMult = tensionPhase === 'total_war' ? 1.18 : tensionPhase === 'intense' ? 1.08 : 1.0;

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
    const aggroRadius = u.range + 175;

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
  state.stats.enemyCastles = buildEnemyCastleStatuses(state.buildings, state.activeEnemyFactions);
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
      x: playerCastle?.x ?? 280,
      y: playerCastle?.y ?? state.worldHeight - 300,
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

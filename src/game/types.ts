export type EnemyFaction =
  | 'enemy_1'
  | 'enemy_2'
  | 'enemy_3'
  | 'enemy_4'
  | 'enemy_5'
  | 'enemy_6'
  | 'enemy_7'
  | 'enemy_8'
  | 'enemy_9'
  | 'enemy_10'
  | 'enemy_11'
  | 'enemy_12';

export type Faction = 'player' | EnemyFaction;
export type TensionPhase = 'breathing' | 'skirmish' | 'intense' | 'total_war';
export type DifficultyLevel = 'normal' | 'hard' | 'brutal';

export type CrestId =
  | 'crest0'
  | 'crest1'
  | 'crest2'
  | 'crest3'
  | 'crest4'
  | 'crest5'
  | 'crest6'
  | 'crest7'
  | 'crest8'
  | 'crest9'
  | 'crest10'
  | 'black_knight'
  | 'white_knight';

export type TerrainBiome = 'meadow' | 'steppe' | 'highland' | 'riverlands';

export interface TreeProp {
  id: string;
  x: number;
  y: number;
  radius: number;
  variant: 'pine' | 'oak' | 'cypress';
  swayOffset: number;
  tint: string;
}

export interface RiverBridge {
  x: number;
  y: number;
  angle: number;
  width: number;
}

export interface RiverPath {
  points: Array<{ x: number; y: number }>;
  width: number;
  bridges: RiverBridge[];
}

export interface HillPatch {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotation: number;
}

export type GameMode = 'demo' | 'live';
export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';
export type GameOutcome = 'none' | 'victory' | 'defeat';

export type WalletProviderType = 'metamask' | 'trustwallet' | 'local-web3';

export interface Resources {
  water: number;
  wheat: number;
  wood: number;
  stone: number;
}

export type ResourceNodeKind = 'water' | 'wheat' | 'wood' | 'stone';

export interface ResourceNode {
  id: string;
  kind: ResourceNodeKind;
  x: number;
  y: number;
  radius: number;
  remaining: number;
  maxAmount: number;
}

export type BuildingKind =
  | 'castle'
  | 'house'
  | 'apartment'
  | 'barracks'
  | 'farm'
  | 'quarry';

export interface Building {
  id: string;
  kind: BuildingKind;
  faction: Faction;
  x: number;
  y: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  buildProgress: number; // 0..1 (1 = complete)
  rallyX: number;
  rallyY: number;
  hitFlash: number;
}

export type UnitKind =
  | 'rifle_square'   // oio_player_1
  | 'rifle_diamond'  // oio_payer_2
  | 'rifle_scout'    // O_player_5
  | 'rifle_elite'    // OO_Player_6
  | 'tank';          // tank

export type UnitRole = 'skirmisher' | 'flanker' | 'spearhead' | 'defender';

export interface Unit {
  id: string;
  kind: UnitKind;
  faction: Faction;
  role: UnitRole;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  radius: number;
  hp: number;
  maxHp: number;
  damage: number;
  range: number;
  fireCooldown: number;
  fireRate: number;
  windupTimer: number;
  windupDuration: number;
  pendingTargetId: string | null;
  speed: number;
  targetX: number;
  targetY: number;
  hasMoveOrder: boolean;
  arcGroupId: string | null;
  hitFlash: number;
  recoil: number;
  koTimer: number; // >0 means playing KO fade/topple before removal
  isDead: boolean;
}

export interface TacticalArc {
  id: string;
  faction: Faction;
  cx: number;
  cy: number;
  facingAngle: number;
  radius: number;
  cohesionPct: number; // 0..100 (based on ration efficiency & squad integrity)
  ttl: number;
}

export interface Projectile {
  id: string;
  faction: Faction;
  kind: 'bullet' | 'shell';
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  radius: number;
  ttl: number;
  targetX: number;
  targetY: number;
}

export interface TrainingOrder {
  id: string;
  unitKind: UnitKind;
  faction: Faction;
  barracksId: string;
  remainingTime: number;
  totalTime: number;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface FloatingPopup {
  active: boolean;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface EnemyCastleStatus {
  faction: EnemyFaction;
  labelFa: string;
  color: string;
  crestId: CrestId;
  hp: number;
  maxHp: number;
}

export interface MatchStats {
  elapsedSeconds: number;
  unitsTrained: number;
  enemyUnitsDefeated: number;
  buildingsConstructed: number;
  coinsSpent: number;
  liveCoinsEarned: number;
  playerCastleHp: number;
  enemyCount: number;
  enemyCastlesAlive: number;
  enemyCastles: EnemyCastleStatus[];
  tensionPhase: TensionPhase;
  breathingRemainingSec: number;
}

export interface FactionBaseLayout {
  castleX: number;
  castleY: number;
  dirX: number;
  dirY: number;
  frontAngle: number;
  zoneBounds: { minX: number; maxX: number; minY: number; maxY: number };
}

export interface RtsMatchState {
  worldWidth: number;
  worldHeight: number;
  terrainSeed: number;
  biome: TerrainBiome;
  biomeLabelFa: string;
  difficulty: DifficultyLevel;
  mode: GameMode;
  demoPlayerName: string;
  playerCrestId: CrestId;
  factionCrests: Record<Faction, CrestId>;
  factionLayouts: Record<Faction, FactionBaseLayout>;
  phase: GamePhase;
  outcome: GameOutcome;
  activeEnemyFactions: EnemyFaction[];
  factionResources: Record<Faction, Resources>;
  factionPopCap: Record<Faction, number>;
  factionRationEfficiency: Record<Faction, number>;
  buildings: Building[];
  units: Unit[];
  trees: TreeProp[];
  rivers: RiverPath[];
  hills: HillPatch[];
  resourceNodes: ResourceNode[];
  projectiles: Projectile[];
  tacticalArcs: TacticalArc[];
  trainingQueue: TrainingOrder[];
  selectedUnitIds: string[];
  selectedBuildingId: string | null;
  activeBuildMode: BuildingKind | null;
  deployBatchSize: 1 | 3 | 5;
  hitstopTimer: number;
  cameraShake: number;
  pendingLiveCoinsToCredit: number;
  aiTickTimers: Record<EnemyFaction, number>;
  aiWaveCounts: Record<EnemyFaction, number>;
  stats: MatchStats;
  nextIdCounter: number;
  lastEventMessage: string;
  lastEventCounter: number;
}

export interface CoinPurchaseRecord {
  id: string;
  txType?: 'purchase' | 'earned_reward' | 'live_entry';
  coinsBought: number;
  pricePerCoinUsd: number;
  totalUsd: number;
  chainTxHash?: string | null;
  timestamp: string;
}

export interface WalletProfile {
  username: string;
  walletAddress: string;
  providerType: WalletProviderType;
  selectedCrest?: CrestId;
  coinBalance: number;
  earnedCoins?: number;
  earnedUsd?: number;
  totalUsdSpent: number;
  liveEntryPaid: boolean;
  liveEntryTxHash?: string | null;
  purchases: CoinPurchaseRecord[];
  createdAt: string;
}

export interface CoinMarketState {
  basePriceUsd: number; // 0.50
  currentPriceUsd: number; // fluctuates (often cheaper, e.g. 0.28..0.50)
  discountPct: number;
  trend: 'down' | 'stable' | 'up';
  history: number[];
  updatedAt: number;
}

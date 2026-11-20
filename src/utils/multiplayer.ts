import {
  ActiveMissile,
  AiDoctrine,
  AutoTradeRule,
  Building,
  BuildingKind,
  CrestId,
  DifficultyLevel,
  DiplomacyOfferTerms,
  DiplomaticPact,
  EnemyFaction,
  Faction,
  FactionBaseLayout,
  GameMode,
  HillPatch,
  MarketListing,
  MatchStats,
  MissileKind,
  MultiplayerRoomSummary,
  PactKind,
  PlacedMissile,
  Projectile,
  ResourceNode,
  ResourceNodeKind,
  Resources,
  RiverPath,
  RoadPath,
  RtsMatchState,
  TacticalArc,
  TerrainBiome,
  TrainingOrder,
  TreeProp,
  Unit,
  UnitKind,
} from '../game/types';

export interface MultiplayerMatchInitPayload {
  roomCode: string;
  assignedFaction: Faction;
  humanControlledFactions: Faction[];
  factionNames: Partial<Record<Faction, string>>;
  worldWidth: number;
  worldHeight: number;
  terrainSeed: number;
  biome: TerrainBiome;
  biomeLabelFa: string;
  difficulty: DifficultyLevel;
  mode: GameMode;
  activeEnemyFactions: EnemyFaction[];
  factionCrests: Record<Faction, CrestId>;
  factionLayouts: Record<Faction, FactionBaseLayout>;
  aiDoctrines: Record<EnemyFaction, AiDoctrine>;
  diplomacyTerms: Record<EnemyFaction, DiplomacyOfferTerms>;
  trees: TreeProp[];
  rivers: RiverPath[];
  roads?: RoadPath[];
  hills: HillPatch[];
  resourceNodes: ResourceNode[];
}

export interface MultiplayerSnapshotPayload {
  roomCode: string;
  phase: RtsMatchState['phase'];
  outcome: RtsMatchState['outcome'];
  buildings: Building[];
  units: Unit[];
  projectiles: Projectile[];
  missiles: ActiveMissile[];
  placedMissiles?: PlacedMissile[];
  roads?: RoadPath[];
  tacticalArcs: TacticalArc[];
  trainingQueue: TrainingOrder[];
  factionResources: Record<Faction, Resources>;
  factionDollars: Record<Faction, number>;
  factionPopCap: Record<Faction, number>;
  factionRationEfficiency: Record<Faction, number>;
  factionAutoTradeRules?: Record<Faction, AutoTradeRule[]>;
  pacts: DiplomaticPact[];
  stats: MatchStats;
  lastEventMessage: string;
  lastEventCounter: number;
  humanControlledFactions: Faction[];
}

export type ServerWsMessage =
  | { type: 'welcome'; clientId: string }
  | { type: 'rooms:list'; rooms: MultiplayerRoomSummary[] }
  | { type: 'room:joined'; room: MultiplayerRoomSummary; assignedFaction: Faction; clientId: string }
  | { type: 'room:updated'; room: MultiplayerRoomSummary }
  | { type: 'room:left' }
  | { type: 'room:started'; init: MultiplayerMatchInitPayload; snapshot: MultiplayerSnapshotPayload }
  | { type: 'room:state'; snapshot: MultiplayerSnapshotPayload }
  | { type: 'market:listings'; listings: MarketListing[] }
  | { type: 'error'; message: string };

export type ClientWsMessage =
  | {
      type: 'room:create';
      username: string;
      crestId: CrestId;
      mode: GameMode;
      difficulty: DifficultyLevel;
      enemyCount: number;
      walletAddress?: string | null;
      initialLiveDollars?: number;
    }
  | {
      type: 'room:join';
      roomCode: string;
      username: string;
      crestId: CrestId;
      walletAddress?: string | null;
      initialLiveDollars?: number;
    }
  | { type: 'room:leave' }
  | { type: 'room:start' }
  | { type: 'cmd:build'; kind: BuildingKind; x: number; y: number; angle?: number; prevSegmentId?: string | null }
  | { type: 'cmd:train'; kind: UnitKind; count: number; barracksId?: string | null }
  | { type: 'cmd:move'; unitIds: string[]; x: number; y: number }
  | { type: 'cmd:rally'; buildingId: string; x: number; y: number }
  | { type: 'cmd:diplomacy_sign'; targetFaction: Faction; kind: PactKind; durationMinutes?: number }
  | { type: 'cmd:diplomacy_break'; targetFaction: Faction }
  | { type: 'cmd:system_trade'; resource: ResourceNodeKind; side: 'buy' | 'sell'; quantity: number }
  | { type: 'cmd:set_auto_trade'; rules: AutoTradeRule[] }
  | { type: 'cmd:demolish'; buildingId: string }
  | { type: 'cmd:missile'; kind: MissileKind; x: number; y: number }
  | { type: 'cmd:place_missile'; kind: MissileKind; x: number; y: number }
  | { type: 'cmd:fire_missile'; padId: string; x: number; y: number }
  | { type: 'cmd:transfer'; unitIds: string[]; targetBuildingId: string };

export function applyServerSnapshotToState(
  prev: RtsMatchState,
  snap: MultiplayerSnapshotPayload
): RtsMatchState {
  const myFaction = prev.controlledFaction || 'player';
  const prevBarracksIds = new Set(
    prev.buildings.filter((b) => b.faction === myFaction && b.kind === 'barracks').map((b) => b.id)
  );
  const newlyBuiltBarracks = snap.buildings.find(
    (b) => b.faction === myFaction && b.kind === 'barracks' && b.hp > 0 && !prevBarracksIds.has(b.id)
  );
  const stillValidSelected = prev.selectedBuildingId
    ? snap.buildings.some((b) => b.id === prev.selectedBuildingId && b.hp > 0)
    : false;
  const fallbackBarracks = snap.buildings.find(
    (b) => b.faction === myFaction && b.kind === 'barracks' && b.hp > 0
  );
  const selectedBuildingId = newlyBuiltBarracks
    ? newlyBuiltBarracks.id
    : stillValidSelected
      ? prev.selectedBuildingId
      : fallbackBarracks?.id ?? null;

  const myAliveCastle = snap.buildings.some(
    (b) => b.faction === myFaction && b.kind === 'castle' && b.hp > 0
  );
  const clientPhase = !myAliveCastle ? 'gameover' : snap.phase;
  const clientOutcome = !myAliveCastle
    ? 'defeat'
    : snap.phase === 'gameover'
      ? 'victory'
      : snap.outcome;

  const nextPlacedMissiles = snap.placedMissiles ?? [];
  const nextSelectedMissileId =
    prev.selectedMissileId && nextPlacedMissiles.some((pm) => pm.id === prev.selectedMissileId && pm.hp > 0)
      ? prev.selectedMissileId
      : null;

  return {
    ...prev,
    phase: clientPhase,
    outcome: clientOutcome,
    buildings: snap.buildings,
    units: snap.units,
    roads: snap.roads ?? prev.roads,
    projectiles: snap.projectiles,
    missiles: snap.missiles ?? [],
    placedMissiles: nextPlacedMissiles,
    tacticalArcs: snap.tacticalArcs,
    trainingQueue: snap.trainingQueue,
    selectedBuildingId,
    selectedMissileId: nextSelectedMissileId,
    factionResources: snap.factionResources,
    factionDollars: snap.factionDollars,
    factionPopCap: snap.factionPopCap,
    factionRationEfficiency: snap.factionRationEfficiency,
    factionAutoTradeRules: snap.factionAutoTradeRules ?? prev.factionAutoTradeRules,
    pacts: snap.pacts,
    stats: snap.stats,
    lastEventMessage: snap.lastEventMessage,
    lastEventCounter: snap.lastEventCounter,
    humanControlledFactions: snap.humanControlledFactions,
  };
}

export function buildMatchStateFromInit(
  init: MultiplayerMatchInitPayload,
  snap: MultiplayerSnapshotPayload,
  localUsername: string
): RtsMatchState {
  return {
    worldWidth: init.worldWidth,
    worldHeight: init.worldHeight,
    terrainSeed: init.terrainSeed,
    biome: init.biome,
    biomeLabelFa: init.biomeLabelFa,
    difficulty: init.difficulty,
    mode: init.mode,
    demoPlayerName: localUsername,
    playerCrestId: init.factionCrests[init.assignedFaction] ?? 'crest5',
    factionCrests: init.factionCrests,
    factionLayouts: init.factionLayouts,
    phase: snap.phase,
    outcome: snap.outcome,
    activeEnemyFactions: init.activeEnemyFactions,
    humanControlledFactions: init.humanControlledFactions,
    controlledFaction: init.assignedFaction,
    roomCode: init.roomCode,
    factionNames: init.factionNames,
    factionResources: snap.factionResources,
    factionDollars: snap.factionDollars,
    factionPopCap: snap.factionPopCap,
    factionRationEfficiency: snap.factionRationEfficiency,
    factionAutoTradeRules: snap.factionAutoTradeRules,
    aiDoctrines: init.aiDoctrines,
    pacts: snap.pacts,
    diplomacyTerms: init.diplomacyTerms,
    buildings: snap.buildings,
    units: snap.units,
    trees: init.trees,
    rivers: init.rivers,
    roads: snap.roads ?? init.roads ?? [],
    hills: init.hills,
    resourceNodes: init.resourceNodes,
    projectiles: snap.projectiles,
    missiles: snap.missiles ?? [],
    placedMissiles: snap.placedMissiles ?? [],
    tacticalArcs: snap.tacticalArcs,
    trainingQueue: snap.trainingQueue,
    selectedUnitIds: [],
    selectedBuildingId: null,
    selectedMissileId: null,
    activeBuildMode: null,
    activeMissileKind: null,
    deployBatchSize: 3,
    hitstopTimer: 0,
    cameraShake: 0,
    pendingLiveCoinsToCredit: 0,
    aiTickTimers: {} as RtsMatchState['aiTickTimers'],
    aiWaveCounts: {} as RtsMatchState['aiWaveCounts'],
    stats: snap.stats,
    nextIdCounter: 1000,
    lastEventMessage: snap.lastEventMessage,
    lastEventCounter: snap.lastEventCounter,
  };
}

export class RandorMultiplayerClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<(msg: ServerWsMessage) => void>();
  private reconnectTimer: number | null = null;
  private closedManually = false;

  connect(): void {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.closedManually = false;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const sock = new WebSocket(url);
    this.ws = sock;

    sock.onmessage = (ev) => {
      try {
        const msg = JSON.parse(String(ev.data)) as ServerWsMessage;
        for (const cb of this.listeners) cb(msg);
      } catch {
        // ignore malformed packets
      }
    };

    sock.onclose = () => {
      if (!this.closedManually) {
        if (this.reconnectTimer !== null) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => this.connect(), 2200);
      }
    };
  }

  disconnect(): void {
    this.closedManually = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  subscribe(cb: (msg: ServerWsMessage) => void): () => void {
    this.listeners.add(cb);
    return () => {
      this.listeners.delete(cb);
    };
  }

  send(msg: ClientWsMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.ws.send(JSON.stringify(msg));
    return true;
  }
}

export async function fetchOpenMultiplayerRooms(): Promise<MultiplayerRoomSummary[]> {
  try {
    const res = await fetch('/api/rooms');
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: MultiplayerRoomSummary[] };
    return data.rooms ?? [];
  } catch {
    return [];
  }
}

export async function fetchP2PListings(mode?: GameMode): Promise<MarketListing[]> {
  try {
    const qs = mode ? `?mode=${encodeURIComponent(mode)}` : '';
    const res = await fetch(`/api/market/listings${qs}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { listings?: MarketListing[] };
    return data.listings ?? [];
  } catch {
    return [];
  }
}

export async function createP2PListing(payload: {
  sellerName: string;
  sellerFaction?: Faction;
  roomCode?: string | null;
  resource: ResourceNodeKind;
  quantity: number;
  priceDollars: number;
  mode: GameMode;
  clientId?: string | null;
}): Promise<{ ok: boolean; listing?: MarketListing; error?: string }> {
  const res = await fetch('/api/market/listings', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { listing?: MarketListing; error?: string };
  if (!res.ok) return { ok: false, error: data.error || 'خطا در ثبت آگهی بازار' };
  return { ok: true, listing: data.listing };
}

export async function buyP2PListing(payload: {
  listingId: string;
  buyerName: string;
  buyerFaction?: Faction;
  roomCode?: string | null;
  clientId?: string | null;
}): Promise<{ ok: boolean; listing?: MarketListing; error?: string }> {
  const res = await fetch('/api/market/buy', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { listing?: MarketListing; error?: string };
  if (!res.ok) return { ok: false, error: data.error || 'خرید از بازار انجام نشد' };
  return { ok: true, listing: data.listing };
}

export async function cancelP2PListing(listingId: string): Promise<boolean> {
  const res = await fetch('/api/market/cancel', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ listingId }),
  });
  return res.ok;
}

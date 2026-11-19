import React, { useEffect, useRef } from 'react';
import { BUILDING_BLUEPRINTS, MISSILE_BLUEPRINTS } from '../game/economy';
import {
  FACTION_META,
  areFactionsHostile,
  clearUnitSelection,
  countFactionUnits,
  demolishBuilding,
  findFriendlyUnitAt,
  getActivePactBetween,
  getFactionColor,
  getFactionLayout,
  isValidBuildLocation,
  issueMoveArcCommand,
  launchMissile,
  placeBuilding,
  selectUnitsInWorldRect,
  stepSimulation,
  transferUnitsToAlliedBase,
} from '../game/rtsEngine';
import { getResourceLabel, t } from '../i18n/translations';
import { CrestAtlas, SpriteAtlas, SpriteKey } from '../game/sprites';
import { BIOME_PALETTES } from '../game/terrain';
import { gameAudio } from '../game/audio';
import {
  ActiveMissile,
  Building,
  BuildingKind,
  CrestId,
  DifficultyLevel,
  DiplomacyOfferTerms,
  DiplomaticPact,
  EnemyCastleStatus,
  EnemyFaction,
  Faction,
  FloatingPopup,
  GameMode,
  LanguageCode,
  MissileKind,
  Particle,
  RoadPath,
  RtsMatchState,
  TensionPhase,
  TrainingOrder,
  TreeProp,
  Unit,
  UnitKind,
} from '../game/types';

export interface HudSnapshot {
  mode: GameMode;
  demoPlayerName: string;
  phase: RtsMatchState['phase'];
  outcome: RtsMatchState['outcome'];
  biomeLabelFa: string;
  biome: RtsMatchState['biome'];
  terrainSeed: number;
  difficulty: DifficultyLevel;
  playerCrestId: CrestId;
  controlledFaction: Faction;
  roomCode: string | null;
  humanControlledFactions: Faction[];
  factionNames: Partial<Record<Faction, string>>;
  water: number;
  wheat: number;
  wood: number;
  stone: number;
  gameDollars: number;
  popCount: number;
  popCap: number;
  rationPct: number;
  selectedUnitCount: number;
  selectedBuildingId: string | null;
  selectedBuildingKind: BuildingKind | null;
  selectedBuildingName: string | null;
  selectedBuildingIsDemolishable: boolean;
  selectedBarracksIndex: number | null;
  totalOwnBarracks: number;
  selectedBarracksQueueCount: number;
  activeBuildMode: BuildingKind | null;
  activeMissileKind: MissileKind | null;
  castleX: number;
  castleY: number;
  alliedBarracks: Array<{ id: string; faction: Faction; name: string; ownerLabel: string }>;
  deployBatchSize: 1 | 3 | 5;
  queueCount: number;
  playerCastleHp: number;
  playerCastleMaxHp: number;
  enemyCount: number;
  enemyCastlesAlive: number;
  livingCastlesCount: number;
  enemyCastles: EnemyCastleStatus[];
  pacts: DiplomaticPact[];
  diplomacyTerms: Record<EnemyFaction, DiplomacyOfferTerms>;
  tensionPhase: TensionPhase;
  breathingRemainingSec: number;
  elapsedSeconds: number;
  unitsTrained: number;
  enemyUnitsDefeated: number;
  buildingsConstructed: number;
  coinsSpent: number;
  liveCoinsEarned: number;
  eventMessage: string;
}

interface BattlefieldCanvasProps {
  matchRef: React.MutableRefObject<RtsMatchState>;
  spritesRef: React.MutableRefObject<SpriteAtlas>;
  crestsRef: React.MutableRefObject<CrestAtlas>;
  lang: LanguageCode;
  touchTool: 'command' | 'pan';
  onHudSync: (snapshot: HudSnapshot) => void;
  onPhaseChange: (phase: RtsMatchState['phase']) => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onRestart: () => void;
  onPlaceBuildingCmd?: (
    kind: BuildingKind,
    x: number,
    y: number,
    angle?: number,
    prevSegmentId?: string | null
  ) => void;
  onMoveUnitsCmd?: (unitIds: string[], x: number, y: number) => void;
  onSetRallyCmd?: (buildingId: string, x: number, y: number) => void;
  onDemolishBuildingCmd?: (buildingId: string) => void;
  onLaunchMissileCmd?: (kind: MissileKind, x: number, y: number) => void;
  onTransferUnitsCmd?: (unitIds: string[], targetBuildingId: string) => void;
  cameraRef: React.MutableRefObject<{ x: number; y: number; zoom: number }>;
}

const PARTICLE_POOL_SIZE = 320;
const POPUP_POOL_SIZE = 44;
const EXPLOSION_POOL_SIZE = 28;

interface ExplosionWave {
  active: boolean;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  maxRadius: number;
}

function getMinimapRect(viewW: number, viewH: number, worldW: number, worldH: number) {
  const aspect = worldH / Math.max(1, worldW);
  const isMobile = viewW < 640;
  const w = isMobile ? Math.min(114, Math.round(viewW * 0.3)) : Math.min(208, Math.round(viewW * 0.21));
  const h = Math.round(w * aspect);
  return {
    x: isMobile ? 10 : viewW - w - 16,
    y: isMobile ? 166 : viewH - h - 98,
    w,
    h,
  };
}

export function buildHudSnapshot(state: RtsMatchState): HudSnapshot {
  const myFaction = state.controlledFaction || 'player';
  const pLayout = getFactionLayout(state, myFaction);
  const pCastle = state.buildings.find((b) => b.faction === myFaction && b.kind === 'castle' && b.hp > 0);
  const selBuilding = state.buildings.find((b) => b.id === state.selectedBuildingId && b.hp > 0);
  const ownBarracks = state.buildings.filter(
    (b) => b.faction === myFaction && b.kind === 'barracks' && b.hp > 0
  );
  const selectedBarracksPos = ownBarracks.findIndex((b) => b.id === state.selectedBuildingId);
  const selectedBarracksQueueCount =
    selectedBarracksPos >= 0
      ? state.trainingQueue.filter((q) => q.barracksId === ownBarracks[selectedBarracksPos].id).length
      : 0;
  const alliedBarracks = state.buildings
    .filter(
      (b) =>
        b.kind === 'barracks' &&
        b.hp > 0 &&
        b.faction !== myFaction &&
        !areFactionsHostile(state, myFaction, b.faction)
    )
    .map((b) => ({
      id: b.id,
      faction: b.faction,
      name: b.name || BUILDING_BLUEPRINTS.barracks.labelFa,
      ownerLabel: state.factionNames?.[b.faction] || FACTION_META[b.faction].labelFa,
    }));
  const pRes = state.factionResources[myFaction] ?? { water: 0, wheat: 0, wood: 0, stone: 0 };
  return {
    mode: state.mode,
    demoPlayerName: state.factionNames?.[myFaction] || state.demoPlayerName,
    phase: state.phase,
    outcome: state.outcome,
    biomeLabelFa: state.biomeLabelFa,
    biome: state.biome,
    terrainSeed: state.terrainSeed,
    difficulty: state.difficulty,
    playerCrestId: state.factionCrests?.[myFaction] ?? state.playerCrestId,
    controlledFaction: myFaction,
    roomCode: state.roomCode ?? null,
    humanControlledFactions: state.humanControlledFactions ?? ['player'],
    factionNames: state.factionNames ?? {},
    water: Math.round(pRes.water),
    wheat: Math.round(pRes.wheat),
    wood: Math.round(pRes.wood),
    stone: Math.round(pRes.stone),
    gameDollars: Math.round((state.factionDollars?.[myFaction] ?? 0) * 100) / 100,
    popCount: countFactionUnits(state.units, myFaction),
    popCap: state.factionPopCap[myFaction] ?? 20,
    rationPct: Math.round((state.factionRationEfficiency[myFaction] ?? 1) * 100),
    selectedUnitCount: state.selectedUnitIds.length,
    selectedBuildingId: selBuilding ? selBuilding.id : null,
    selectedBuildingKind: selBuilding ? selBuilding.kind : null,
    selectedBuildingName: selBuilding
      ? selBuilding.name || BUILDING_BLUEPRINTS[selBuilding.kind]?.labelFa || null
      : null,
    selectedBuildingIsDemolishable: Boolean(
      selBuilding && selBuilding.faction === myFaction && selBuilding.kind !== 'castle'
    ),
    selectedBarracksIndex: selectedBarracksPos >= 0 ? selectedBarracksPos + 1 : null,
    totalOwnBarracks: ownBarracks.length,
    selectedBarracksQueueCount,
    activeBuildMode: state.activeBuildMode,
    activeMissileKind: state.activeMissileKind ?? null,
    castleX: pCastle?.x ?? pLayout.castleX,
    castleY: pCastle?.y ?? pLayout.castleY,
    alliedBarracks,
    deployBatchSize: state.deployBatchSize,
    queueCount: state.trainingQueue.filter((q) => q.faction === myFaction).length,
    playerCastleHp: Math.round(pCastle?.hp ?? 0),
    playerCastleMaxHp: pCastle?.maxHp ?? BUILDING_BLUEPRINTS.castle.maxHp,
    enemyCount: state.stats.enemyCount,
    enemyCastlesAlive: state.stats.enemyCastlesAlive,
    livingCastlesCount: state.buildings.filter((b) => b.kind === 'castle' && b.hp > 0).length,
    enemyCastles: state.stats.enemyCastles,
    pacts: state.pacts ?? [],
    diplomacyTerms: state.diplomacyTerms,
    tensionPhase: state.stats.tensionPhase,
    breathingRemainingSec: state.stats.breathingRemainingSec,
    elapsedSeconds: Math.round(state.stats.elapsedSeconds),
    unitsTrained: state.stats.unitsTrained,
    enemyUnitsDefeated: state.stats.enemyUnitsDefeated,
    buildingsConstructed: state.stats.buildingsConstructed,
    coinsSpent: state.stats.coinsSpent,
    liveCoinsEarned: state.stats.liveCoinsEarned,
    eventMessage: state.lastEventMessage,
  };
}

function spawnPopup(
  popups: FloatingPopup[],
  x: number,
  y: number,
  text: string,
  color: string
): void {
  for (let i = 0; i < popups.length; i++) {
    const p = popups[i];
    if (!p.active) {
      p.active = true;
      p.x = x;
      p.y = y - 10;
      p.text = text;
      p.color = color;
      p.maxLife = 1.15;
      p.life = 1.15;
      return;
    }
  }
}

export const BattlefieldCanvas: React.FC<BattlefieldCanvasProps> = ({
  matchRef,
  spritesRef,
  crestsRef,
  lang,
  touchTool,
  onHudSync,
  onPhaseChange,
  onTogglePause,
  onToggleMute,
  onRestart,
  onPlaceBuildingCmd,
  onMoveUnitsCmd,
  onSetRallyCmd,
  onDemolishBuildingCmd,
  onLaunchMissileCmd,
  onTransferUnitsCmd,
  cameraRef,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const touchToolRef = useRef<'command' | 'pan'>(touchTool);
  touchToolRef.current = touchTool;
  const langRef = useRef<LanguageCode>(lang);
  langRef.current = lang;

  const callbacksRef = useRef({
    onHudSync,
    onPhaseChange,
    onTogglePause,
    onToggleMute,
    onRestart,
    onPlaceBuildingCmd,
    onMoveUnitsCmd,
    onSetRallyCmd,
    onDemolishBuildingCmd,
    onLaunchMissileCmd,
    onTransferUnitsCmd,
  });
  callbacksRef.current = {
    onHudSync,
    onPhaseChange,
    onTogglePause,
    onToggleMute,
    onRestart,
    onPlaceBuildingCmd,
    onMoveUnitsCmd,
    onSetRallyCmd,
    onDemolishBuildingCmd,
    onLaunchMissileCmd,
    onTransferUnitsCmd,
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles: Particle[] = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      life: 0,
      maxLife: 0.3,
      color: '#24221C',
    }));

    const popups: FloatingPopup[] = Array.from({ length: POPUP_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      text: '',
      color: '#15803D',
      life: 0,
      maxLife: 1,
    }));

    const explosions: ExplosionWave[] = Array.from({ length: EXPLOSION_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      life: 0,
      maxLife: 0.42,
      maxRadius: 46,
    }));

    const keysPressed = new Set<string>();
    const pointerState = {
      isDraggingMarquee: false,
      isDragBuilding: false,
      lastBuildDragX: 0,
      lastBuildDragY: 0,
      lastBuildSegmentId: null as string | null,
      dragBuildCount: 0,
      isPanning: false,
      isDraggingMinimap: false,
      dragStartScreenX: 0,
      dragStartScreenY: 0,
      dragCurrentScreenX: 0,
      dragCurrentScreenY: 0,
      hoverWorldX: 400,
      hoverWorldY: 1200,
      panLastX: 0,
      panLastY: 0,
      pinchStartDist: 0,
      pinchStartZoom: 0.65,
      pinchMidX: 0,
      pinchMidY: 0,
      longPressTriggered: false,
      twoFingerCancelLock: false,
      twoFingerTapStart: 0,
      twoFingerMoved: false,
      twoFingerDistStart: 0,
      twoFingerMidStartX: 0,
      twoFingerMidStartY: 0,
      targetReticleX: 0,
      targetReticleY: 0,
      targetReticleTimer: 0,
      targetReticleHostile: false,
    };

    let longPressTimer: number | null = null;
    const cancelLongPress = () => {
      if (longPressTimer !== null) {
        window.clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    };

    let viewW = container.clientWidth || 1280;
    let viewH = container.clientHeight || 720;
    let userManualZoom = false;

    const fitCameraToView = () => {
      const rect = container.getBoundingClientRect();
      viewW = Math.max(320, rect.width);
      viewH = Math.max(240, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const world = matchRef.current;
      const fitZoom = Math.max(
        0.18,
        Math.min(0.85, Math.min((viewW - 32) / world.worldWidth, (viewH - 160) / world.worldHeight))
      );
      if (cameraRef.current.zoom <= 0 || !userManualZoom) {
        if (world.phase === 'title') {
          cameraRef.current.zoom = fitZoom;
          cameraRef.current.x = world.worldWidth * 0.5;
          cameraRef.current.y = world.worldHeight * 0.5;
        } else {
          const pLayout = getFactionLayout(world, world.controlledFaction || 'player');
          const basePlayingZoom = viewW < 640 ? 0.48 : Math.max(0.58, Math.min(0.76, fitZoom * 2.1));
          cameraRef.current.zoom = basePlayingZoom;
          cameraRef.current.x = pLayout.castleX + pLayout.dirX * 260;
          cameraRef.current.y = pLayout.castleY + pLayout.dirY * 140;
        }
      }
    };

    fitCameraToView();
    const ro = new ResizeObserver(fitCameraToView);
    ro.observe(container);

    const screenToWorld = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const cam = cameraRef.current;
      const wx = (sx - viewW * 0.5) / cam.zoom + cam.x;
      const wy = (sy - viewH * 0.5) / cam.zoom + cam.y;
      return { sx, sy, wx, wy };
    };

    const jumpCameraFromMinimap = (sx: number, sy: number) => {
      const world = matchRef.current;
      const mm = getMinimapRect(viewW, viewH, world.worldWidth, world.worldHeight);
      const rx = Math.max(0, Math.min(1, (sx - mm.x) / mm.w));
      const ry = Math.max(0, Math.min(1, (sy - mm.y) / mm.h));
      cameraRef.current.x = rx * world.worldWidth;
      cameraRef.current.y = ry * world.worldHeight;
    };

    const triggerMoveOrder = (state: RtsMatchState, wx: number, wy: number) => {
      const myFaction = state.controlledFaction || 'player';
      const validIds = state.selectedUnitIds.filter((id) =>
        state.units.some((u) => u.id === id && u.faction === myFaction && !u.isDead)
      );
      if (validIds.length === 0) {
        state.selectedUnitIds = [];
        return;
      }
      state.selectedUnitIds = validIds;

      const hitEnemyUnit = state.units.some(
        (u) => u.faction !== myFaction && !u.isDead && Math.hypot(u.x - wx, u.y - wy) <= u.radius + 24
      );
      const hitEnemyBld = state.buildings.some(
        (b) =>
          b.faction !== myFaction &&
          b.hp > 0 &&
          Math.abs(b.x - wx) <= b.width * 0.58 &&
          Math.abs(b.y - wy) <= b.height * 0.58
      );
      pointerState.targetReticleX = wx;
      pointerState.targetReticleY = wy;
      pointerState.targetReticleTimer = 0.7;
      pointerState.targetReticleHostile = hitEnemyUnit || hitEnemyBld;

      if (state.roomCode && callbacksRef.current.onMoveUnitsCmd) {
        callbacksRef.current.onMoveUnitsCmd(validIds, wx, wy);
      } else {
        issueMoveArcCommand(state, validIds, wx, wy, myFaction);
      }
      gameAudio.playBuild();
      callbacksRef.current.onHudSync(buildHudSnapshot(state));
    };

    const handleTapOrClick = (wx: number, wy: number) => {
      const state = matchRef.current;
      const myFaction = state.controlledFaction || 'player';

      if (state.activeMissileKind) {
        const mKind = state.activeMissileKind;
        if (state.roomCode && callbacksRef.current.onLaunchMissileCmd) {
          callbacksRef.current.onLaunchMissileCmd(mKind, wx, wy);
          state.activeMissileKind = null;
          gameAudio.playMissileLaunch();
          spawnPopup(popups, wx, wy, '🚀', '#B91C1C');
          callbacksRef.current.onHudSync(buildHudSnapshot(state));
          return;
        }
        const mRes = launchMissile(state, mKind, myFaction, wx, wy);
        if (mRes.ok) {
          gameAudio.playMissileLaunch();
          spawnPopup(popups, wx, wy, '🚀', '#B91C1C');
        } else if (mRes.reason) {
          state.lastEventMessage = mRes.reason;
          state.lastEventCounter += 1;
        }
        callbacksRef.current.onHudSync(buildHudSnapshot(state));
        return;
      }

      if (state.activeBuildMode) {
        const bKind = state.activeBuildMode;
        const keepBuildMode = bKind === 'wall' || bKind === 'trench';
        const myCastle = state.buildings.find(
          (b) => b.faction === myFaction && b.kind === 'castle' && b.hp > 0
        );
        const tangentAngle = keepBuildMode
          ? Math.atan2(wy - (myCastle?.y ?? wy), wx - (myCastle?.x ?? wx)) + Math.PI * 0.5
          : undefined;
        if (state.roomCode && callbacksRef.current.onPlaceBuildingCmd) {
          callbacksRef.current.onPlaceBuildingCmd(bKind, wx, wy, tangentAngle, null);
          if (!keepBuildMode) state.activeBuildMode = null;
          gameAudio.playBuild();
          spawnPopup(popups, wx, wy, BUILDING_BLUEPRINTS[bKind]?.labelEn || 'Build', '#1D4ED8');
          callbacksRef.current.onHudSync(buildHudSnapshot(state));
          return;
        }
        const result = placeBuilding(state, bKind, myFaction, wx, wy, keepBuildMode, {
          angle: tangentAngle,
          prevSegmentId: null,
        });
        if (result.ok) {
          gameAudio.playBuild();
          spawnPopup(popups, wx, wy, BUILDING_BLUEPRINTS[bKind]?.labelFa || 'ساخت', '#1D4ED8');
        } else if (result.reason) {
          state.lastEventMessage = result.reason;
          state.lastEventCounter += 1;
        }
        callbacksRef.current.onHudSync(buildHudSnapshot(state));
        return;
      }

      const clickedUnit = findFriendlyUnitAt(state, wx, wy, myFaction, 10);
      if (clickedUnit) {
        state.selectedUnitIds = [clickedUnit.id];
        callbacksRef.current.onHudSync(buildHudSnapshot(state));
        return;
      }

      const clickedBuilding = state.buildings.find(
        (b) =>
          b.faction === myFaction &&
          b.hp > 0 &&
          Math.abs(b.x - wx) <= b.width * 0.48 &&
          Math.abs(b.y - wy) <= b.height * 0.48
      );
      if (clickedBuilding) {
        state.selectedBuildingId = clickedBuilding.id;
        if (clickedBuilding.kind === 'barracks') {
          state.selectedUnitIds = [];
        }
        callbacksRef.current.onHudSync(buildHudSnapshot(state));
        return;
      }

      if (state.selectedUnitIds.length > 0) {
        const clickedAllyBarracks = state.buildings.find(
          (b) =>
            b.faction !== myFaction &&
            b.kind === 'barracks' &&
            b.hp > 0 &&
            !areFactionsHostile(state, myFaction, b.faction) &&
            Math.abs(b.x - wx) <= b.width * 0.52 &&
            Math.abs(b.y - wy) <= b.height * 0.52
        );
        if (clickedAllyBarracks) {
          if (state.roomCode && callbacksRef.current.onTransferUnitsCmd) {
            callbacksRef.current.onTransferUnitsCmd(state.selectedUnitIds, clickedAllyBarracks.id);
            spawnPopup(popups, clickedAllyBarracks.x, clickedAllyBarracks.y, '⇄', '#1D4ED8');
          } else {
            const tr = transferUnitsToAlliedBase(
              state,
              state.selectedUnitIds,
              clickedAllyBarracks.id,
              myFaction
            );
            if (tr.ok) {
              spawnPopup(popups, clickedAllyBarracks.x, clickedAllyBarracks.y, '⇄', '#1D4ED8');
            }
          }
          gameAudio.playBuild();
          callbacksRef.current.onHudSync(buildHudSnapshot(state));
          return;
        }
        triggerMoveOrder(state, wx, wy);
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      const state = matchRef.current;
      const myFaction = state.controlledFaction || 'player';
      if (state.phase !== 'playing') return;
      const { sx, sy, wx, wy } = screenToWorld(e.clientX, e.clientY);
      pointerState.hoverWorldX = wx;
      pointerState.hoverWorldY = wy;

      const mm = getMinimapRect(viewW, viewH, state.worldWidth, state.worldHeight);
      if (sx >= mm.x && sx <= mm.x + mm.w && sy >= mm.y && sy <= mm.y + mm.h) {
        if (e.button === 0) {
          pointerState.isDraggingMinimap = true;
          jumpCameraFromMinimap(sx, sy);
          return;
        }
      }

      if (e.button === 1 || (e.button === 0 && e.altKey)) {
        pointerState.isPanning = true;
        pointerState.panLastX = sx;
        pointerState.panLastY = sy;
        return;
      }

      if (e.button === 2) {
        pointerState.isDraggingMarquee = false;
        pointerState.isDragBuilding = false;
        if (state.activeMissileKind) {
          state.activeMissileKind = null;
          spawnPopup(popups, wx, wy, '✕', '#64748B');
          callbacksRef.current.onHudSync(buildHudSnapshot(state));
          return;
        }
        if (state.activeBuildMode) {
          state.activeBuildMode = null;
          spawnPopup(popups, wx, wy, '✕', '#64748B');
          callbacksRef.current.onHudSync(buildHudSnapshot(state));
          return;
        }
        if (state.selectedUnitIds.length > 0) {
          const clickedAllyBarracks = state.buildings.find(
            (b) =>
              b.faction !== myFaction &&
              b.kind === 'barracks' &&
              b.hp > 0 &&
              !areFactionsHostile(state, myFaction, b.faction) &&
              Math.abs(b.x - wx) <= b.width * 0.52 &&
              Math.abs(b.y - wy) <= b.height * 0.52
          );
          if (clickedAllyBarracks) {
            if (state.roomCode && callbacksRef.current.onTransferUnitsCmd) {
              callbacksRef.current.onTransferUnitsCmd(state.selectedUnitIds, clickedAllyBarracks.id);
            } else {
              transferUnitsToAlliedBase(state, state.selectedUnitIds, clickedAllyBarracks.id, myFaction);
            }
            spawnPopup(popups, clickedAllyBarracks.x, clickedAllyBarracks.y, '⇄', '#1D4ED8');
            callbacksRef.current.onHudSync(buildHudSnapshot(state));
            return;
          }
        }
        if (clearUnitSelection(state)) {
          spawnPopup(popups, wx, wy, '✕', '#64748B');
          state.lastEventMessage =
            langRef.current === 'fa' ? 'انتخاب نیروها لغو شد.' : 'Unit selection cleared.';
          state.lastEventCounter += 1;
          callbacksRef.current.onHudSync(buildHudSnapshot(state));
          return;
        }
        const selectedBld = state.buildings.find(
          (b) => b.id === state.selectedBuildingId && b.faction === myFaction && b.kind === 'barracks'
        );
        if (selectedBld) {
          const rx = Math.max(80, Math.min(state.worldWidth - 80, wx));
          const ry = Math.max(80, Math.min(state.worldHeight - 80, wy));
          selectedBld.rallyX = rx;
          selectedBld.rallyY = ry;
          if (state.roomCode && callbacksRef.current.onSetRallyCmd) {
            callbacksRef.current.onSetRallyCmd(selectedBld.id, rx, ry);
          }
          pointerState.targetReticleX = rx;
          pointerState.targetReticleY = ry;
          pointerState.targetReticleTimer = 0.65;
          pointerState.targetReticleHostile = false;
          state.lastEventMessage = 'نقطه تجمع پادگان تنظیم شد.';
          callbacksRef.current.onHudSync(buildHudSnapshot(state));
        } else if (state.selectedBuildingId) {
          state.selectedBuildingId = null;
          callbacksRef.current.onHudSync(buildHudSnapshot(state));
        }
        return;
      }

      if (e.button === 0) {
        if (state.activeMissileKind) {
          handleTapOrClick(wx, wy);
          return;
        }
        if (state.activeBuildMode) {
          if (state.activeBuildMode === 'wall' || state.activeBuildMode === 'trench') {
            pointerState.isDragBuilding = true;
            pointerState.lastBuildDragX = wx;
            pointerState.lastBuildDragY = wy;
            pointerState.lastBuildSegmentId = null;
            pointerState.dragBuildCount = 0;
          } else {
            handleTapOrClick(wx, wy);
          }
          return;
        }

        pointerState.isDraggingMarquee = true;
        pointerState.dragStartScreenX = sx;
        pointerState.dragStartScreenY = sy;
        pointerState.dragCurrentScreenX = sx;
        pointerState.dragCurrentScreenY = sy;
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      const state = matchRef.current;
      const { sx, sy, wx, wy } = screenToWorld(e.clientX, e.clientY);
      pointerState.hoverWorldX = wx;
      pointerState.hoverWorldY = wy;

      if (pointerState.isDraggingMinimap) {
        jumpCameraFromMinimap(sx, sy);
      } else if (pointerState.isPanning) {
        const dx = sx - pointerState.panLastX;
        const dy = sy - pointerState.panLastY;
        pointerState.panLastX = sx;
        pointerState.panLastY = sy;
        cameraRef.current.x -= dx / cameraRef.current.zoom;
        cameraRef.current.y -= dy / cameraRef.current.zoom;
      } else if (
        pointerState.isDragBuilding &&
        (state.activeBuildMode === 'wall' || state.activeBuildMode === 'trench')
      ) {
        const bKind = state.activeBuildMode;
        const stepLen = bKind === 'wall' ? 34 : 38;
        let dist = Math.hypot(wx - pointerState.lastBuildDragX, wy - pointerState.lastBuildDragY);
        if (dist >= stepLen) {
          const myFacNow = state.controlledFaction || 'player';
          while (dist >= stepLen) {
            const ang = Math.atan2(
              wy - pointerState.lastBuildDragY,
              wx - pointerState.lastBuildDragX
            );
            if (pointerState.dragBuildCount === 0) {
              if (state.roomCode && callbacksRef.current.onPlaceBuildingCmd) {
                callbacksRef.current.onPlaceBuildingCmd(
                  bKind,
                  pointerState.lastBuildDragX,
                  pointerState.lastBuildDragY,
                  ang,
                  null
                );
              } else {
                const firstRes = placeBuilding(
                  state,
                  bKind,
                  myFacNow,
                  pointerState.lastBuildDragX,
                  pointerState.lastBuildDragY,
                  true,
                  { angle: ang, prevSegmentId: null }
                );
                if (firstRes.ok && firstRes.building) {
                  pointerState.lastBuildSegmentId = firstRes.building.id;
                  gameAudio.playBuild();
                }
              }
              pointerState.dragBuildCount += 1;
            }
            const nx = pointerState.lastBuildDragX + Math.cos(ang) * stepLen;
            const ny = pointerState.lastBuildDragY + Math.sin(ang) * stepLen;
            pointerState.lastBuildDragX = nx;
            pointerState.lastBuildDragY = ny;
            if (state.roomCode && callbacksRef.current.onPlaceBuildingCmd) {
              callbacksRef.current.onPlaceBuildingCmd(
                bKind,
                nx,
                ny,
                ang,
                pointerState.lastBuildSegmentId
              );
              gameAudio.playBuild();
            } else {
              const nextRes = placeBuilding(state, bKind, myFacNow, nx, ny, true, {
                angle: ang,
                prevSegmentId: pointerState.lastBuildSegmentId,
              });
              if (nextRes.ok && nextRes.building) {
                pointerState.lastBuildSegmentId = nextRes.building.id;
                gameAudio.playBuild();
              }
            }
            pointerState.dragBuildCount += 1;
            dist = Math.hypot(wx - pointerState.lastBuildDragX, wy - pointerState.lastBuildDragY);
          }
          callbacksRef.current.onHudSync(buildHudSnapshot(state));
        }
      } else if (pointerState.isDraggingMarquee) {
        pointerState.dragCurrentScreenX = sx;
        pointerState.dragCurrentScreenY = sy;
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      const state = matchRef.current;
      if (pointerState.isDragBuilding) {
        pointerState.isDragBuilding = false;
        const { wx, wy } = screenToWorld(e.clientX, e.clientY);
        if (pointerState.dragBuildCount === 0) {
          handleTapOrClick(wx, wy);
        }
        pointerState.lastBuildSegmentId = null;
        pointerState.dragBuildCount = 0;
        return;
      }
      if (pointerState.isDraggingMinimap) {
        pointerState.isDraggingMinimap = false;
        return;
      }
      if (pointerState.isPanning) {
        pointerState.isPanning = false;
        return;
      }
      if (!pointerState.isDraggingMarquee || e.button !== 0) return;
      pointerState.isDraggingMarquee = false;

      const { sx, sy, wx, wy } = screenToWorld(e.clientX, e.clientY);
      const dragDist = Math.hypot(
        sx - pointerState.dragStartScreenX,
        sy - pointerState.dragStartScreenY
      );

      if (dragDist > 12) {
        const cam = cameraRef.current;
        const x1 = (pointerState.dragStartScreenX - viewW * 0.5) / cam.zoom + cam.x;
        const y1 = (pointerState.dragStartScreenY - viewH * 0.5) / cam.zoom + cam.y;
        const myFaction = state.controlledFaction || 'player';
        state.selectedUnitIds = selectUnitsInWorldRect(state, x1, y1, wx, wy, myFaction);
        callbacksRef.current.onHudSync(buildHudSnapshot(state));
        return;
      }

      handleTapOrClick(wx, wy);
    };

    // Mobile & Android Touch Support
    const handleTouchStart = (e: TouchEvent) => {
      const state = matchRef.current;
      if (state.phase !== 'playing') return;
      e.preventDefault();

      if (e.touches.length === 2) {
        cancelLongPress();
        pointerState.isDraggingMarquee = false;
        pointerState.isPanning = false;
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const midX = (t1.clientX + t2.clientX) * 0.5;
        const midY = (t1.clientY + t2.clientY) * 0.5;
        pointerState.pinchStartDist = dist;
        pointerState.pinchStartZoom = cameraRef.current.zoom;
        pointerState.pinchMidX = midX;
        pointerState.pinchMidY = midY;
        pointerState.twoFingerTapStart = performance.now();
        pointerState.twoFingerMoved = false;
        pointerState.twoFingerDistStart = dist;
        pointerState.twoFingerMidStartX = midX;
        pointerState.twoFingerMidStartY = midY;
        pointerState.twoFingerCancelLock = false;
        return;
      }

      if (e.touches.length === 1) {
        cancelLongPress();
        pointerState.longPressTriggered = false;
        pointerState.twoFingerCancelLock = false;
        const touch = e.touches[0];
        const { sx, sy, wx, wy } = screenToWorld(touch.clientX, touch.clientY);
        pointerState.hoverWorldX = wx;
        pointerState.hoverWorldY = wy;

        const mm = getMinimapRect(viewW, viewH, state.worldWidth, state.worldHeight);
        if (sx >= mm.x && sx <= mm.x + mm.w && sy >= mm.y && sy <= mm.y + mm.h) {
          pointerState.isDraggingMinimap = true;
          jumpCameraFromMinimap(sx, sy);
          return;
        }

        if (state.activeMissileKind) {
          handleTapOrClick(wx, wy);
          return;
        }

        if (state.activeBuildMode) {
          if (state.activeBuildMode === 'wall' || state.activeBuildMode === 'trench') {
            pointerState.isDragBuilding = true;
            pointerState.lastBuildDragX = wx;
            pointerState.lastBuildDragY = wy;
            pointerState.lastBuildSegmentId = null;
            pointerState.dragBuildCount = 0;
          } else {
            handleTapOrClick(wx, wy);
          }
          return;
        }

        if (touchToolRef.current === 'pan') {
          pointerState.isPanning = true;
          pointerState.panLastX = sx;
          pointerState.panLastY = sy;
          pointerState.dragStartScreenX = sx;
          pointerState.dragStartScreenY = sy;
        } else {
          pointerState.isDraggingMarquee = true;
          pointerState.dragStartScreenX = sx;
          pointerState.dragStartScreenY = sy;
          pointerState.dragCurrentScreenX = sx;
          pointerState.dragCurrentScreenY = sy;
        }

        longPressTimer = window.setTimeout(() => {
          longPressTimer = null;
          const liveState = matchRef.current;
          if (liveState.phase !== 'playing') return;
          if (liveState.activeMissileKind) {
            liveState.activeMissileKind = null;
            pointerState.longPressTriggered = true;
            pointerState.isDraggingMarquee = false;
            pointerState.isPanning = false;
            spawnPopup(popups, wx, wy, '✕', '#64748B');
            callbacksRef.current.onHudSync(buildHudSnapshot(liveState));
          } else if (liveState.activeBuildMode) {
            liveState.activeBuildMode = null;
            pointerState.longPressTriggered = true;
            pointerState.isDraggingMarquee = false;
            pointerState.isPanning = false;
            pointerState.isDragBuilding = false;
            spawnPopup(popups, wx, wy, '✕', '#64748B');
            callbacksRef.current.onHudSync(buildHudSnapshot(liveState));
          } else if (clearUnitSelection(liveState)) {
            pointerState.longPressTriggered = true;
            pointerState.isDraggingMarquee = false;
            pointerState.isPanning = false;
            spawnPopup(popups, wx, wy, '✕', '#64748B');
            liveState.lastEventMessage =
              langRef.current === 'fa' ? 'انتخاب نیروها لغو شد.' : 'Unit selection cleared.';
            liveState.lastEventCounter += 1;
            callbacksRef.current.onHudSync(buildHudSnapshot(liveState));
          }
        }, 420);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      const state = matchRef.current;
      if (state.phase !== 'playing') return;
      e.preventDefault();

      if (e.touches.length === 2 && pointerState.pinchStartDist > 10) {
        cancelLongPress();
        userManualZoom = true;
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
        const midX = (t1.clientX + t2.clientX) * 0.5;
        const midY = (t1.clientY + t2.clientY) * 0.5;
        if (
          Math.abs(dist - pointerState.twoFingerDistStart) > 14 ||
          Math.hypot(midX - pointerState.twoFingerMidStartX, midY - pointerState.twoFingerMidStartY) > 14
        ) {
          pointerState.twoFingerMoved = true;
        }

        const scale = dist / pointerState.pinchStartDist;
        cameraRef.current.zoom = Math.max(0.18, Math.min(1.65, pointerState.pinchStartZoom * scale));

        cameraRef.current.x -= (midX - pointerState.pinchMidX) / cameraRef.current.zoom;
        cameraRef.current.y -= (midY - pointerState.pinchMidY) / cameraRef.current.zoom;
        pointerState.pinchMidX = midX;
        pointerState.pinchMidY = midY;
        return;
      }

      if (e.touches.length === 1) {
        const touch = e.touches[0];
        const { sx, sy, wx, wy } = screenToWorld(touch.clientX, touch.clientY);
        pointerState.hoverWorldX = wx;
        pointerState.hoverWorldY = wy;

        if (Math.hypot(sx - pointerState.dragStartScreenX, sy - pointerState.dragStartScreenY) > 10) {
          cancelLongPress();
        }

        if (pointerState.isDraggingMinimap) {
          jumpCameraFromMinimap(sx, sy);
        } else if (pointerState.isPanning) {
          const dx = sx - pointerState.panLastX;
          const dy = sy - pointerState.panLastY;
          pointerState.panLastX = sx;
          pointerState.panLastY = sy;
          cameraRef.current.x -= dx / cameraRef.current.zoom;
          cameraRef.current.y -= dy / cameraRef.current.zoom;
        } else if (
          pointerState.isDragBuilding &&
          (state.activeBuildMode === 'wall' || state.activeBuildMode === 'trench')
        ) {
          const bKind = state.activeBuildMode;
          const stepLen = bKind === 'wall' ? 34 : 38;
          let dist = Math.hypot(wx - pointerState.lastBuildDragX, wy - pointerState.lastBuildDragY);
          if (dist >= stepLen) {
            const myFacNow = state.controlledFaction || 'player';
            while (dist >= stepLen) {
              const ang = Math.atan2(
                wy - pointerState.lastBuildDragY,
                wx - pointerState.lastBuildDragX
              );
              if (pointerState.dragBuildCount === 0) {
                if (state.roomCode && callbacksRef.current.onPlaceBuildingCmd) {
                  callbacksRef.current.onPlaceBuildingCmd(
                    bKind,
                    pointerState.lastBuildDragX,
                    pointerState.lastBuildDragY,
                    ang,
                    null
                  );
                } else {
                  const firstRes = placeBuilding(
                    state,
                    bKind,
                    myFacNow,
                    pointerState.lastBuildDragX,
                    pointerState.lastBuildDragY,
                    true,
                    { angle: ang, prevSegmentId: null }
                  );
                  if (firstRes.ok && firstRes.building) {
                    pointerState.lastBuildSegmentId = firstRes.building.id;
                    gameAudio.playBuild();
                  }
                }
                pointerState.dragBuildCount += 1;
              }
              const nx = pointerState.lastBuildDragX + Math.cos(ang) * stepLen;
              const ny = pointerState.lastBuildDragY + Math.sin(ang) * stepLen;
              pointerState.lastBuildDragX = nx;
              pointerState.lastBuildDragY = ny;
              if (state.roomCode && callbacksRef.current.onPlaceBuildingCmd) {
                callbacksRef.current.onPlaceBuildingCmd(
                  bKind,
                  nx,
                  ny,
                  ang,
                  pointerState.lastBuildSegmentId
                );
                gameAudio.playBuild();
              } else {
                const nextRes = placeBuilding(state, bKind, myFacNow, nx, ny, true, {
                  angle: ang,
                  prevSegmentId: pointerState.lastBuildSegmentId,
                });
                if (nextRes.ok && nextRes.building) {
                  pointerState.lastBuildSegmentId = nextRes.building.id;
                  gameAudio.playBuild();
                }
              }
              pointerState.dragBuildCount += 1;
              dist = Math.hypot(wx - pointerState.lastBuildDragX, wy - pointerState.lastBuildDragY);
            }
            callbacksRef.current.onHudSync(buildHudSnapshot(state));
          }
        } else if (pointerState.isDraggingMarquee) {
          pointerState.dragCurrentScreenX = sx;
          pointerState.dragCurrentScreenY = sy;
        }
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      cancelLongPress();
      const wasDragBuilding = pointerState.isDragBuilding;
      const placedInDrag = pointerState.dragBuildCount;
      pointerState.isDragBuilding = false;
      pointerState.lastBuildSegmentId = null;
      pointerState.dragBuildCount = 0;
      const state = matchRef.current;
      if (wasDragBuilding && placedInDrag === 0 && e.touches.length === 0) {
        const ch = e.changedTouches[0];
        if (ch && state.phase === 'playing') {
          const { wx, wy } = screenToWorld(ch.clientX, ch.clientY);
          handleTapOrClick(wx, wy);
        }
        return;
      }
      if (e.touches.length > 0) {
        if (
          !pointerState.twoFingerMoved &&
          performance.now() - pointerState.twoFingerTapStart < 320 &&
          state.phase === 'playing'
        ) {
          if (state.activeMissileKind) {
            state.activeMissileKind = null;
            pointerState.twoFingerCancelLock = true;
            callbacksRef.current.onHudSync(buildHudSnapshot(state));
          } else if (state.activeBuildMode) {
            state.activeBuildMode = null;
            pointerState.twoFingerCancelLock = true;
            callbacksRef.current.onHudSync(buildHudSnapshot(state));
          } else if (clearUnitSelection(state)) {
            pointerState.twoFingerCancelLock = true;
            state.lastEventMessage =
              langRef.current === 'fa' ? 'انتخاب نیروها لغو شد.' : 'Unit selection cleared.';
            state.lastEventCounter += 1;
            callbacksRef.current.onHudSync(buildHudSnapshot(state));
          }
        }
        pointerState.pinchStartDist = 0;
        return;
      }

      if (pointerState.twoFingerCancelLock || pointerState.longPressTriggered) {
        pointerState.twoFingerCancelLock = false;
        pointerState.longPressTriggered = false;
        pointerState.isPanning = false;
        pointerState.isDraggingMarquee = false;
        return;
      }

      if (pointerState.isDraggingMinimap) {
        pointerState.isDraggingMinimap = false;
        return;
      }

      const changed = e.changedTouches[0];
      if (!changed) {
        pointerState.isPanning = false;
        pointerState.isDraggingMarquee = false;
        return;
      }

      const { sx, sy, wx, wy } = screenToWorld(changed.clientX, changed.clientY);

      if (pointerState.isPanning) {
        pointerState.isPanning = false;
        const moveDist = Math.hypot(sx - pointerState.dragStartScreenX, sy - pointerState.dragStartScreenY);
        if (moveDist < 10 && state.phase === 'playing') {
          handleTapOrClick(wx, wy);
        }
        return;
      }

      if (pointerState.isDraggingMarquee) {
        pointerState.isDraggingMarquee = false;
        const dragDist = Math.hypot(sx - pointerState.dragStartScreenX, sy - pointerState.dragStartScreenY);
        if (dragDist > 16) {
          const cam = cameraRef.current;
          const x1 = (pointerState.dragStartScreenX - viewW * 0.5) / cam.zoom + cam.x;
          const y1 = (pointerState.dragStartScreenY - viewH * 0.5) / cam.zoom + cam.y;
          const myFaction = state.controlledFaction || 'player';
          state.selectedUnitIds = selectUnitsInWorldRect(state, x1, y1, wx, wy, myFaction);
          callbacksRef.current.onHudSync(buildHudSnapshot(state));
        } else if (state.phase === 'playing') {
          handleTapOrClick(wx, wy);
        }
      }
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      userManualZoom = true;
      const factor = e.deltaY > 0 ? 0.9 : 1.1;
      cameraRef.current.zoom = Math.max(0.18, Math.min(1.65, cameraRef.current.zoom * factor));
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      const state = matchRef.current;
      const code = e.code;

      if (code === 'Escape' || code === 'KeyP') {
        if (code === 'Escape') {
          if (state.activeMissileKind) {
            state.activeMissileKind = null;
            callbacksRef.current.onHudSync(buildHudSnapshot(state));
            return;
          }
          if (state.activeBuildMode) {
            state.activeBuildMode = null;
            callbacksRef.current.onHudSync(buildHudSnapshot(state));
            return;
          }
          if (clearUnitSelection(state)) {
            callbacksRef.current.onHudSync(buildHudSnapshot(state));
            return;
          }
        }
        if (state.phase === 'playing' || state.phase === 'paused') {
          e.preventDefault();
          callbacksRef.current.onTogglePause();
          return;
        }
      }

      if ((code === 'Delete' || code === 'Backspace') && state.phase === 'playing' && state.selectedBuildingId) {
        const myFac = state.controlledFaction || 'player';
        const sel = state.buildings.find(
          (b) => b.id === state.selectedBuildingId && b.faction === myFac && b.kind !== 'castle' && b.hp > 0
        );
        if (sel) {
          e.preventDefault();
          if (state.roomCode && callbacksRef.current.onDemolishBuildingCmd) {
            callbacksRef.current.onDemolishBuildingCmd(sel.id);
          } else {
            demolishBuilding(state, sel.id, myFac);
          }
          spawnPopup(popups, sel.x, sel.y, '✕', '#B91C1C');
          callbacksRef.current.onHudSync(buildHudSnapshot(state));
          return;
        }
      }

      if (code === 'KeyM' && state.phase === 'playing') {
        callbacksRef.current.onToggleMute();
      } else if (code === 'KeyR' && (state.phase === 'playing' || state.phase === 'gameover')) {
        callbacksRef.current.onRestart();
      } else if (code === 'KeyA' && (e.ctrlKey || e.metaKey) && state.phase === 'playing') {
        e.preventDefault();
        const myFaction = state.controlledFaction || 'player';
        state.selectedUnitIds = state.units
          .filter((u) => u.faction === myFaction && !u.isDead)
          .map((u) => u.id);
        callbacksRef.current.onHudSync(buildHudSnapshot(state));
      }

      keysPressed.add(code);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysPressed.delete(e.code);
    };

    const clearInputs = () => {
      cancelLongPress();
      keysPressed.clear();
      pointerState.isDraggingMarquee = false;
      pointerState.isDragBuilding = false;
      pointerState.isPanning = false;
      pointerState.isDraggingMinimap = false;
      pointerState.pinchStartDist = 0;
      pointerState.longPressTriggered = false;
      pointerState.twoFingerCancelLock = false;
    };

    canvas.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
    canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
    canvas.addEventListener('touchend', handleTouchEnd, { passive: false });
    canvas.addEventListener('touchcancel', clearInputs);
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    canvas.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);

    let lastTime = performance.now();
    let hudTimer = 0;
    let lastObservedPhase = matchRef.current.phase;
    let rafId = 0;
    let timeoutId: number | null = null;
    let disposed = false;
    const seenMpProjectileIds = new Set<string>();
    const seenMpMissileIds = new Set<string>();
    const seenMpDeadUnitIds = new Set<string>();

    const loop = (now: number) => {
      if (disposed) return;
      const frameStart = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(rawDt, 0.05);
      const state = matchRef.current;

      const panSpeed = 760 / Math.max(0.25, cameraRef.current.zoom);
      if (keysPressed.has('KeyW') || keysPressed.has('ArrowUp')) cameraRef.current.y -= panSpeed * dt;
      if (keysPressed.has('KeyS') || keysPressed.has('ArrowDown')) cameraRef.current.y += panSpeed * dt;
      if (keysPressed.has('KeyA') || keysPressed.has('ArrowLeft')) cameraRef.current.x -= panSpeed * dt;
      if (keysPressed.has('KeyD') || keysPressed.has('ArrowRight')) cameraRef.current.x += panSpeed * dt;

      const halfVisW = Math.min(state.worldWidth * 0.49, viewW / (2 * cameraRef.current.zoom));
      const halfVisH = Math.min(state.worldHeight * 0.49, viewH / (2 * cameraRef.current.zoom));
      cameraRef.current.x = Math.max(halfVisW, Math.min(state.worldWidth - halfVisW, cameraRef.current.x));
      cameraRef.current.y = Math.max(halfVisH - 20, Math.min(state.worldHeight - halfVisH + 40, cameraRef.current.y));

      if (state.phase === 'title') {
        const panSpanX = Math.max(0, state.worldWidth * 0.5 - halfVisW);
        const panSpanY = Math.max(0, state.worldHeight * 0.5 - halfVisH);
        cameraRef.current.x = state.worldWidth * 0.5 + Math.sin(now * 0.00022) * Math.min(180, panSpanX);
        cameraRef.current.y = state.worldHeight * 0.5 + Math.cos(now * 0.00018) * Math.min(90, panSpanY);
      }

      if (state.phase === 'playing' && !state.roomCode) {
        const { events } = stepSimulation(state, dt, particles);
        for (const ev of events) {
          if (ev.type === 'rifle') gameAudio.playRifle(ev.unitKind);
          else if (ev.type === 'cannon') gameAudio.playCannon();
          else if (ev.type === 'missile_launch') gameAudio.playMissileLaunch();
          else if (ev.type === 'build') {
            gameAudio.playBuild();
            spawnPopup(popups, ev.x, ev.y - 24, '✓', '#1D4ED8');
          } else if (ev.type === 'coin') {
            gameAudio.playCoin();
            spawnPopup(popups, ev.x, ev.y - 18, '+$0.50', '#15803D');
          } else if (ev.type === 'explosion') {
            gameAudio.playExplosion(Boolean(ev.heavy));
            for (let ei = 0; ei < explosions.length; ei++) {
              const ex = explosions[ei];
              if (!ex.active) {
                ex.active = true;
                ex.x = ev.x;
                ex.y = ev.y;
                ex.life = 0.42;
                ex.maxLife = 0.42;
                ex.maxRadius = ev.heavy ? 54 : 46;
                break;
              }
            }
          } else if (ev.type === 'victory') gameAudio.playFanfare(true);
          else if (ev.type === 'defeat') gameAudio.playFanfare(false);
        }
      } else if (state.phase === 'playing' && state.roomCode) {
        const currentProjIds = new Set<string>();
        for (const p of state.projectiles) {
          currentProjIds.add(p.id);
          if (!seenMpProjectileIds.has(p.id)) {
            if (p.kind === 'bullet') gameAudio.playRifle();
            else gameAudio.playCannon();
          }
        }
        seenMpProjectileIds.clear();
        currentProjIds.forEach((id) => seenMpProjectileIds.add(id));

        const currentMissileIds = new Set<string>();
        for (const m of state.missiles ?? []) {
          currentMissileIds.add(m.id);
          if (!seenMpMissileIds.has(m.id)) {
            gameAudio.playMissileLaunch();
          }
        }
        for (const prevMId of seenMpMissileIds) {
          if (!currentMissileIds.has(prevMId)) {
            gameAudio.playExplosion(true);
          }
        }
        seenMpMissileIds.clear();
        currentMissileIds.forEach((id) => seenMpMissileIds.add(id));

        const currentDeadIds = new Set<string>();
        for (const u of state.units) {
          if (u.isDead) {
            currentDeadIds.add(u.id);
            if (!seenMpDeadUnitIds.has(u.id)) {
              gameAudio.playExplosion(u.kind === 'tank');
            }
          }
        }
        seenMpDeadUnitIds.clear();
        currentDeadIds.forEach((id) => seenMpDeadUnitIds.add(id));
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!p.active) continue;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
        p.life -= dt;
        if (p.life <= 0) p.active = false;
      }

      for (let i = 0; i < popups.length; i++) {
        const fp = popups[i];
        if (!fp.active) continue;
        fp.life -= dt;
        if (fp.life <= 0) fp.active = false;
      }

      for (let i = 0; i < explosions.length; i++) {
        const ex = explosions[i];
        if (!ex.active) continue;
        ex.life -= dt;
        if (ex.life <= 0) ex.active = false;
      }

      if (pointerState.targetReticleTimer > 0) {
        pointerState.targetReticleTimer = Math.max(0, pointerState.targetReticleTimer - dt);
      }

      if (state.phase !== lastObservedPhase) {
        const prevPhase = lastObservedPhase;
        lastObservedPhase = state.phase;
        if (prevPhase === 'title' && state.phase === 'playing' && !userManualZoom) {
          const pLayout = getFactionLayout(state, state.controlledFaction || 'player');
          cameraRef.current.zoom = viewW < 640 ? 0.48 : Math.max(0.58, Math.min(0.76, viewW / 2150));
          cameraRef.current.x = pLayout.castleX + pLayout.dirX * 260;
          cameraRef.current.y = pLayout.castleY + pLayout.dirY * 140;
        }
        callbacksRef.current.onPhaseChange(state.phase);
        callbacksRef.current.onHudSync(buildHudSnapshot(state));
      }

      if (state.phase === 'playing') {
        hudTimer += dt;
        if (hudTimer >= 0.16) {
          hudTimer = 0;
          callbacksRef.current.onHudSync(buildHudSnapshot(state));
        }
      }

      renderScene(
        ctx,
        viewW,
        viewH,
        state,
        spritesRef.current,
        crestsRef.current,
        cameraRef.current,
        particles,
        popups,
        explosions,
        pointerState,
        langRef.current,
        now
      );

      const frameElapsed = performance.now() - frameStart;
      const yieldMs =
        state.phase !== 'playing'
          ? 110
          : frameElapsed > 8
            ? Math.min(60, Math.round(frameElapsed + 22))
            : 34;
      timeoutId = window.setTimeout(() => {
        if (!disposed) rafId = requestAnimationFrame(loop);
      }, yieldMs);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      ro.disconnect();
      canvas.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      canvas.removeEventListener('touchstart', handleTouchStart);
      canvas.removeEventListener('touchmove', handleTouchMove);
      canvas.removeEventListener('touchend', handleTouchEnd);
      canvas.removeEventListener('touchcancel', clearInputs);
      canvas.removeEventListener('wheel', handleWheel);
      canvas.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
    };
  }, [matchRef, spritesRef, crestsRef, cameraRef]);

  return (
    <div ref={containerRef} className="fixed inset-0 overflow-hidden bg-[#E5DEC9]">
      <canvas
        ref={canvasRef}
        data-testid="battlefield-canvas"
        className="block w-full h-full cursor-crosshair touch-none select-none"
      />
    </div>
  );
};

function drawCroppedSprite(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  key: SpriteKey,
  cx: number,
  cy: number,
  targetW: number,
  targetH: number
): boolean {
  const sprite = atlas[key];
  if (!sprite) return false;
  ctx.drawImage(sprite.canvas, cx - targetW * 0.5, cy - targetH * 0.5, targetW, targetH);
  return true;
}

function drawCroppedSpriteContain(
  ctx: CanvasRenderingContext2D,
  atlas: SpriteAtlas,
  key: SpriteKey,
  cx: number,
  cy: number,
  boxW: number,
  boxH: number
): boolean {
  const sprite = atlas[key];
  if (!sprite) return false;
  const aspect = sprite.width / Math.max(1, sprite.height);
  let drawW = boxW;
  let drawH = drawW / aspect;
  if (drawH > boxH) {
    drawH = boxH;
    drawW = drawH * aspect;
  }
  const bottomY = cy + boxH * 0.5;
  ctx.drawImage(sprite.canvas, cx - drawW * 0.5, bottomY - drawH, drawW, drawH);
  return true;
}

function renderRoads(
  ctx: CanvasRenderingContext2D,
  roads: RoadPath[],
  atlas: SpriteAtlas,
  visLeft: number,
  visRight: number,
  visTop: number,
  visBottom: number,
  worldW: number,
  worldH: number
): void {
  if (!roads || roads.length === 0) return;

  for (const road of roads) {
    if (road.points.length < 2) continue;

    // 1. Continuous asphalt shoulder bed + curved bend joints
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#2B2E33';
    ctx.lineWidth = road.width + 8;
    ctx.beginPath();
    ctx.moveTo(road.points[0].x, road.points[0].y);
    for (let i = 1; i < road.points.length; i++) {
      ctx.lineTo(road.points[i].x, road.points[i].y);
    }
    ctx.stroke();

    ctx.strokeStyle = '#383C42';
    ctx.lineWidth = road.width;
    ctx.stroke();
    ctx.restore();

    // 2. Tile crisp road texture seamlessly along each segment
    const spriteKey: SpriteKey =
      road.kind === 'highway'
        ? 'road_highway'
        : road.kind === 'weathered'
          ? 'road_weathered'
          : 'road_seamless';
    const sprite = atlas[spriteKey];

    for (let i = 0; i < road.points.length - 1; i++) {
      const p0 = road.points[i];
      const p1 = road.points[i + 1];
      const minX = Math.min(p0.x, p1.x) - road.width;
      const maxX = Math.max(p0.x, p1.x) + road.width;
      const minY = Math.min(p0.y, p1.y) - road.width;
      const maxY = Math.max(p0.y, p1.y) + road.width;
      if (maxX < visLeft || minX > visRight || maxY < visTop || minY > visBottom) {
        continue;
      }

      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const angle = Math.atan2(dy, dx);

      ctx.save();
      ctx.translate(p0.x, p0.y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.rect(0, -road.width * 0.5, len, road.width);
      ctx.clip();

      if (sprite) {
        const tileW = Math.max(24, road.width * (sprite.width / Math.max(1, sprite.height)));
        for (let x = 0; x < len; x += tileW) {
          ctx.drawImage(sprite.canvas, x, -road.width * 0.5, tileW + 0.8, road.width);
        }
      } else {
        ctx.fillStyle = '#374151';
        ctx.fillRect(0, -road.width * 0.5, len, road.width);
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -road.width * 0.42);
        ctx.lineTo(len, -road.width * 0.42);
        ctx.moveTo(0, road.width * 0.42);
        ctx.lineTo(len, road.width * 0.42);
        ctx.stroke();
        ctx.strokeStyle = '#F3F4F6';
        ctx.setLineDash([16, 14]);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(len, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Draw paved circular junction/turnaround discs at bends & interior endpoints
    for (let i = 0; i < road.points.length; i++) {
      const pt = road.points[i];
      if (pt.x + road.width < visLeft || pt.x - road.width > visRight || pt.y + road.width < visTop || pt.y - road.width > visBottom) {
        continue;
      }
      const isEdge =
        pt.x <= 24 || pt.x >= worldW - 24 || pt.y <= 24 || pt.y >= worldH - 24;
      if (isEdge) continue;
      const isEndpoint = i === 0 || i === road.points.length - 1;
      const padRadius = isEndpoint ? road.width * 0.64 : road.width * 0.52;
      ctx.save();
      ctx.fillStyle = '#2B2E33';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, padRadius + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#34383E';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, padRadius, 0, Math.PI * 2);
      ctx.fill();
      if (isEndpoint) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, padRadius * 0.62, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

function renderTree(ctx: CanvasRenderingContext2D, tree: TreeProp, now: number, zoom: number): void {
  const simplified = zoom < 0.34;
  const sway = simplified ? 0 : Math.sin(now * 0.0018 + tree.swayOffset) * 2.2;
  ctx.save();
  ctx.translate(tree.x, tree.y);

  if (!simplified) {
    // Soft ground shadow
    ctx.fillStyle = 'rgba(36, 34, 28, 0.16)';
    ctx.beginPath();
    ctx.ellipse(3, tree.radius * 0.55, tree.radius * 0.88, tree.radius * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Trunk
  ctx.fillStyle = '#5C3A21';
  ctx.fillRect(-3.5, 0, 7, tree.radius * 0.65);

  if (tree.variant === 'pine') {
    ctx.fillStyle = tree.tint;
    ctx.strokeStyle = '#1E291B';
    ctx.lineWidth = 1.4;
    const layers = simplified ? 1 : 2;
    for (let layer = 0; layer < layers; layer++) {
      const yOff = -layer * (tree.radius * 0.58);
      const halfW = tree.radius * (0.95 - layer * 0.22);
      ctx.beginPath();
      ctx.moveTo(sway * (layer + 1) * 0.4, yOff - tree.radius * 1.15);
      ctx.lineTo(-halfW, yOff + 4);
      ctx.lineTo(halfW, yOff + 4);
      ctx.closePath();
      ctx.fill();
      if (!simplified) ctx.stroke();
    }
  } else if (tree.variant === 'cypress') {
    ctx.fillStyle = tree.tint;
    ctx.strokeStyle = '#1E291B';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(sway * 0.5, -tree.radius * 0.62, tree.radius * 0.52, tree.radius * 1.25, sway * 0.02, 0, Math.PI * 2);
    ctx.fill();
    if (!simplified) ctx.stroke();
  } else {
    // Oak layered canopy
    ctx.fillStyle = tree.tint;
    ctx.strokeStyle = '#1E291B';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sway * 0.5, -tree.radius * 0.42, tree.radius * 0.85, 0, Math.PI * 2);
    ctx.fill();
    if (!simplified) {
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath();
      ctx.arc(sway * 0.5 - tree.radius * 0.22, -tree.radius * 0.6, tree.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function renderScene(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  state: RtsMatchState,
  atlas: SpriteAtlas,
  crests: CrestAtlas,
  cam: { x: number; y: number; zoom: number },
  particles: Particle[],
  popups: FloatingPopup[],
  explosions: ExplosionWave[],
  pointerState: {
    isDraggingMarquee: boolean;
    dragStartScreenX: number;
    dragStartScreenY: number;
    dragCurrentScreenX: number;
    dragCurrentScreenY: number;
    hoverWorldX: number;
    hoverWorldY: number;
    targetReticleX: number;
    targetReticleY: number;
    targetReticleTimer: number;
    targetReticleHostile: boolean;
  },
  lang: LanguageCode,
  now: number
): void {
  const myFaction = state.controlledFaction || 'player';
  const palette = BIOME_PALETTES[state.biome] ?? BIOME_PALETTES.meadow;

  ctx.fillStyle = '#E0D9C8';
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.save();
  const shakeAmt = state.cameraShake * state.cameraShake * 9;
  const shakeX = shakeAmt > 0.1 ? (Math.random() - 0.5) * shakeAmt : 0;
  const shakeY = shakeAmt > 0.1 ? (Math.random() - 0.5) * shakeAmt : 0;

  ctx.translate(viewW * 0.5 + shakeX, viewH * 0.5 + shakeY);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  // Visible world bounds for fast frustum culling on massive 7600x4600 arenas
  const halfW = viewW / (2 * cam.zoom) + 220;
  const halfH = viewH / (2 * cam.zoom) + 220;
  const visLeft = Math.max(0, cam.x - halfW);
  const visRight = Math.min(state.worldWidth, cam.x + halfW);
  const visTop = Math.max(0, cam.y - halfH);
  const visBottom = Math.min(state.worldHeight, cam.y + halfH);

  ctx.fillStyle = palette.groundColor;
  ctx.fillRect(0, 0, state.worldWidth, state.worldHeight);

  // Grid culled & batched in one path, adaptive spacing at wide zoom
  const gridStep = cam.zoom < 0.42 ? 320 : 160;
  ctx.strokeStyle = palette.gridColor;
  ctx.lineWidth = 1;
  const startGx = Math.floor(visLeft / gridStep) * gridStep;
  const startGy = Math.floor(visTop / gridStep) * gridStep;
  ctx.beginPath();
  for (let gx = startGx; gx <= visRight; gx += gridStep) {
    ctx.moveTo(gx, visTop);
    ctx.lineTo(gx, visBottom);
  }
  for (let gy = startGy; gy <= visBottom; gy += gridStep) {
    ctx.moveTo(visLeft, gy);
    ctx.lineTo(visRight, gy);
  }
  ctx.stroke();

  // Topographic Hill Patches
  for (const h of state.hills) {
    if (h.x + h.rx < visLeft || h.x - h.rx > visRight || h.y + h.ry < visTop || h.y - h.ry > visBottom) {
      continue;
    }
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.rotate(h.rotation);
    ctx.fillStyle = palette.hillColor;
    ctx.strokeStyle = palette.hillStroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, h.rx, h.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (cam.zoom >= 0.35) {
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.ellipse(0, 0, h.rx * 0.62, h.ry * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Procedural Asphalt Roads (3 road textures)
  renderRoads(
    ctx,
    state.roads ?? [],
    atlas,
    visLeft,
    visRight,
    visTop,
    visBottom,
    state.worldWidth,
    state.worldHeight
  );

  // Procedural Rivers & Bridges
  for (const river of state.rivers) {
    if (river.points.length < 2) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer bank
    ctx.strokeStyle = palette.riverBankColor;
    ctx.lineWidth = river.width + 20;
    ctx.beginPath();
    ctx.moveTo(river.points[0].x, river.points[0].y);
    for (let i = 1; i < river.points.length; i++) {
      ctx.lineTo(river.points[i].x, river.points[i].y);
    }
    ctx.stroke();

    // Main water channel
    ctx.strokeStyle = palette.riverColor;
    ctx.lineWidth = river.width;
    ctx.stroke();

    // Animated water current highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 4;
    ctx.setLineDash([18, 22]);
    ctx.lineDashOffset = -(now * 0.025);
    ctx.stroke();
    ctx.setLineDash([]);

    // Bridges
    for (const br of river.bridges) {
      ctx.save();
      ctx.translate(br.x, br.y);
      ctx.rotate(br.angle);
      ctx.fillStyle = '#D6C7A9';
      ctx.strokeStyle = '#24221C';
      ctx.lineWidth = 2.2;
      ctx.fillRect(-br.width * 0.5, -river.width * 0.72, br.width, river.width * 1.44);
      ctx.strokeRect(-br.width * 0.5, -river.width * 0.72, br.width, river.width * 1.44);
      ctx.strokeStyle = 'rgba(36, 34, 28, 0.35)';
      ctx.lineWidth = 1.5;
      for (let px = -br.width * 0.35; px <= br.width * 0.35; px += 18) {
        ctx.beginPath();
        ctx.moveTo(px, -river.width * 0.7);
        ctx.lineTo(px, river.width * 0.7);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  // Arena outer ink border
  ctx.strokeStyle = '#24221C';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, state.worldWidth - 24, state.worldHeight - 24);

  // Player Territory Perimeter Hint & Resource-Synergy Circles during Build Mode
  if (state.activeBuildMode && state.phase === 'playing') {
    const pZone = getFactionLayout(state, myFaction).zoneBounds;
    ctx.save();
    ctx.setLineDash([16, 12]);
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.45)';
    ctx.lineWidth = 3;
    ctx.strokeRect(pZone.minX, pZone.minY, pZone.maxX - pZone.minX, pZone.maxY - pZone.minY);
    ctx.restore();
  }

  // Resource Nodes
  for (const node of state.resourceNodes) {
    if (node.remaining <= 0) continue;
    if (node.x < visLeft - 80 || node.x > visRight + 80 || node.y < visTop - 80 || node.y > visBottom + 80) {
      continue;
    }

    const showSynergy =
      state.activeBuildMode &&
      state.phase === 'playing' &&
      ((state.activeBuildMode === 'farm' && (node.kind === 'water' || node.kind === 'wheat')) ||
        (state.activeBuildMode === 'quarry' && (node.kind === 'wood' || node.kind === 'stone')));

    ctx.save();
    ctx.translate(node.x, node.y);

    if (showSynergy) {
      ctx.strokeStyle = 'rgba(21, 128, 61, 0.45)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 210, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (node.kind === 'water') {
      ctx.fillStyle = 'rgba(37, 99, 235, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, node.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#1E3A8A';
      ctx.font = 'bold 12px Vazirmatn, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(getResourceLabel(lang, 'water'), 0, 4);
    } else if (node.kind === 'wheat') {
      ctx.fillStyle = 'rgba(217, 119, 6, 0.2)';
      ctx.beginPath();
      ctx.arc(0, 0, node.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = '#92400E';
      for (let i = -12; i <= 12; i += 8) {
        ctx.beginPath();
        ctx.moveTo(i, 12);
        ctx.lineTo(i - 2, -12);
        ctx.stroke();
      }
      ctx.fillStyle = '#78350F';
      ctx.font = 'bold 12px Vazirmatn, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(getResourceLabel(lang, 'wheat'), 0, 25);
    } else if (node.kind === 'wood') {
      ctx.fillStyle = 'rgba(21, 128, 61, 0.18)';
      ctx.beginPath();
      ctx.arc(0, 0, node.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#15803D';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#166534';
      for (const ox of [-10, 10, 0]) {
        const oy = ox === 0 ? -6 : 6;
        ctx.beginPath();
        ctx.moveTo(ox, oy - 14);
        ctx.lineTo(ox - 9, oy + 4);
        ctx.lineTo(ox + 9, oy + 4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#14532D';
      ctx.font = 'bold 12px Vazirmatn, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(getResourceLabel(lang, 'wood'), 0, 26);
    } else {
      ctx.fillStyle = 'rgba(87, 83, 78, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, node.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#44403C';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#57534E';
      ctx.fillRect(-16, -8, 14, 12);
      ctx.fillRect(2, -12, 15, 16);
      ctx.fillStyle = '#292524';
      ctx.font = 'bold 12px Vazirmatn, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(getResourceLabel(lang, 'stone'), 0, 25);
    }
    ctx.restore();
  }

  // Procedural 2D Trees (visible frustum)
  for (const tree of state.trees) {
    if (tree.x < visLeft - 40 || tree.x > visRight + 40 || tree.y < visTop - 40 || tree.y > visBottom + 40) {
      continue;
    }
    renderTree(ctx, tree, now, cam.zoom);
  }

  // Curved Tactical Arcs
  for (const arc of state.tacticalArcs) {
    const color = getFactionColor(arc.faction);
    ctx.save();
    ctx.translate(arc.cx, arc.cy);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, arc.radius * 0.65, arc.facingAngle - 0.88, arc.facingAngle + 0.88);
    ctx.stroke();

    ctx.setLineDash([5, 5]);
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, arc.radius * 0.78, arc.facingAngle - 0.75, arc.facingAngle + 0.75);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    const labelX = Math.cos(arc.facingAngle) * (arc.radius * 0.72);
    const labelY = Math.sin(arc.facingAngle) * (arc.radius * 0.72) - 10;
    ctx.fillStyle = '#F9F7F2';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.fillRect(labelX - 20, labelY - 10, 40, 17);
    ctx.strokeRect(labelX - 20, labelY - 10, 40, 17);
    ctx.fillStyle = color;
    ctx.font = '700 11px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${arc.cohesionPct}%`, labelX, labelY + 2);
    ctx.restore();
  }

  // Selected Barracks Rally Line
  const selectedBld = state.buildings.find(
    (b) => b.id === state.selectedBuildingId && b.faction === myFaction && b.kind === 'barracks' && b.hp > 0
  );
  if (selectedBld) {
    ctx.save();
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(selectedBld.x, selectedBld.y);
    ctx.lineTo(selectedBld.rallyX, selectedBld.rallyY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#1D4ED8';
    ctx.beginPath();
    ctx.arc(selectedBld.rallyX, selectedBld.rallyY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Target Command Reticle
  if (pointerState.targetReticleTimer > 0) {
    const tNorm = pointerState.targetReticleTimer / 0.7;
    ctx.save();
    ctx.translate(pointerState.targetReticleX, pointerState.targetReticleY);
    ctx.globalAlpha = tNorm;
    ctx.strokeStyle = pointerState.targetReticleHostile ? '#B91C1C' : '#1D4ED8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 12 + (1 - tNorm) * 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  renderFortificationLines(ctx, state, visLeft, visRight, visTop, visBottom);

  const dict = t(lang);
  const ownBarracksIds = state.buildings
    .filter((bld) => bld.faction === myFaction && bld.kind === 'barracks' && bld.hp > 0)
    .map((bld) => bld.id);
  const sortedBuildings = [...state.buildings].sort((a, b) => a.y - b.y);
  for (const b of sortedBuildings) {
    if (b.hp <= 0) continue;
    if (b.x < visLeft - 140 || b.x > visRight + 140 || b.y < visTop - 140 || b.y > visBottom + 140) {
      continue;
    }
    const crestId = state.factionCrests?.[b.faction] ?? 'crest5';
    const labelOverride =
      state.factionNames?.[b.faction] ||
      (b.faction === myFaction ? state.demoPlayerName || dict.myCastle : undefined);
    const activePact =
      b.kind === 'castle' && b.faction !== myFaction
        ? getActivePactBetween(state, myFaction, b.faction)
        : undefined;
    const pactBadge = activePact
      ? activePact.kind === 'alliance_permanent'
        ? dict.statusAlliance
        : `${dict.statusPeace} ${Math.ceil(activePact.remainingSeconds)}s`
      : undefined;
    const barracksIndex =
      b.kind === 'barracks' && b.faction === myFaction ? ownBarracksIds.indexOf(b.id) + 1 : undefined;
    const barracksOrders =
      b.kind === 'barracks' ? state.trainingQueue.filter((q) => q.barracksId === b.id) : undefined;
    const activeOrder = barracksOrders?.[0];
    const unitLabelForBadge = activeOrder
      ? (() => {
          const map: Record<UnitKind, string> = {
            rifle_square: dict.rifleSquare,
            rifle_diamond: dict.rifleDiamond,
            rifle_scout: dict.rifleScout,
            rifle_elite: dict.rifleElite,
            bomber: dict.bomber,
            tank: dict.tank,
          };
          return map[activeOrder.unitKind];
        })()
      : undefined;
    renderBuilding(
      ctx,
      b,
      atlas,
      crests[crestId],
      state.selectedBuildingId === b.id,
      now,
      labelOverride,
      pactBadge,
      barracksIndex && barracksIndex > 0 ? barracksIndex : undefined,
      barracksOrders,
      unitLabelForBadge
    );
  }

  if (state.activeBuildMode && state.phase === 'playing') {
    const bp = BUILDING_BLUEPRINTS[state.activeBuildMode];
    const valid = isValidBuildLocation(
      state,
      state.activeBuildMode,
      myFaction,
      pointerState.hoverWorldX,
      pointerState.hoverWorldY
    );
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = valid ? 'rgba(21, 128, 61, 0.22)' : 'rgba(185, 28, 28, 0.26)';
    ctx.strokeStyle = valid ? '#15803D' : '#B91C1C';
    ctx.lineWidth = 2.4;

    if (state.activeBuildMode === 'wall' || state.activeBuildMode === 'trench') {
      const stripWidth = state.activeBuildMode === 'wall' ? 22 : 28;
      if (pointerState.isDragBuilding) {
        const x0 = pointerState.lastBuildDragX;
        const y0 = pointerState.lastBuildDragY;
        const x1 = pointerState.hoverWorldX;
        const y1 = pointerState.hoverWorldY;
        ctx.lineCap = 'round';
        ctx.strokeStyle = valid ? 'rgba(21, 128, 61, 0.35)' : 'rgba(185, 28, 28, 0.35)';
        ctx.lineWidth = stripWidth;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        ctx.setLineDash([7, 6]);
        ctx.strokeStyle = valid ? '#15803D' : '#B91C1C';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.lineCap = 'round';
        ctx.strokeStyle = valid ? 'rgba(21, 128, 61, 0.38)' : 'rgba(185, 28, 28, 0.38)';
        ctx.lineWidth = stripWidth;
        ctx.beginPath();
        ctx.moveTo(pointerState.hoverWorldX - 18, pointerState.hoverWorldY);
        ctx.lineTo(pointerState.hoverWorldX + 18, pointerState.hoverWorldY);
        ctx.stroke();

        ctx.strokeStyle = valid ? '#15803D' : '#B91C1C';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pointerState.hoverWorldX, pointerState.hoverWorldY, stripWidth * 0.56, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.fillRect(
        pointerState.hoverWorldX - bp.width * 0.5,
        pointerState.hoverWorldY - bp.height * 0.5,
        bp.width,
        bp.height
      );
      ctx.strokeRect(
        pointerState.hoverWorldX - bp.width * 0.5,
        pointerState.hoverWorldY - bp.height * 0.5,
        bp.width,
        bp.height
      );
    }
    ctx.restore();
  }

  if (state.activeMissileKind && state.phase === 'playing') {
    const mbp = MISSILE_BLUEPRINTS[state.activeMissileKind];
    const pCastle = state.buildings.find((b) => b.faction === myFaction && b.kind === 'castle' && b.hp > 0);
    const pLay = getFactionLayout(state, myFaction);
    const cx = pCastle?.x ?? pLay.castleX;
    const cy = pCastle?.y ?? pLay.castleY;
    const dist = Math.hypot(pointerState.hoverWorldX - cx, pointerState.hoverWorldY - cy);
    const inRange = dist <= mbp.rangeKm;

    ctx.save();
    ctx.setLineDash([14, 10]);
    ctx.strokeStyle = 'rgba(185, 28, 28, 0.55)';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, mbp.rangeKm, 0, Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([6, 5]);
    ctx.fillStyle = inRange ? 'rgba(22, 163, 74, 0.16)' : 'rgba(185, 28, 28, 0.2)';
    ctx.strokeStyle = inRange ? '#15803D' : '#B91C1C';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(pointerState.hoverWorldX, pointerState.hoverWorldY, mbp.blastRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(pointerState.hoverWorldX - 18, pointerState.hoverWorldY);
    ctx.lineTo(pointerState.hoverWorldX + 18, pointerState.hoverWorldY);
    ctx.moveTo(pointerState.hoverWorldX, pointerState.hoverWorldY - 18);
    ctx.lineTo(pointerState.hoverWorldX, pointerState.hoverWorldY + 18);
    ctx.stroke();
    ctx.restore();
  }

  const sortedUnits = [...state.units].sort((a, b) => a.y - b.y);
  for (const u of sortedUnits) {
    if (u.x < visLeft - 60 || u.x > visRight + 60 || u.y < visTop - 60 || u.y > visBottom + 60) {
      continue;
    }
    renderUnit(ctx, u, atlas, state.selectedUnitIds.includes(u.id));
  }

  for (const p of state.projectiles) {
    ctx.save();
    const color = getFactionColor(p.faction);
    if (p.kind === 'shell') {
      const shellAngle = Math.atan2(p.vy, p.vx);
      ctx.translate(p.x, p.y);
      ctx.rotate(shellAngle);

      // Fiery propellant streak behind shell
      const trailGrad = ctx.createLinearGradient(-26, 0, -4, 0);
      trailGrad.addColorStop(0, 'rgba(234, 88, 12, 0)');
      trailGrad.addColorStop(1, 'rgba(251, 146, 60, 0.88)');
      ctx.fillStyle = trailGrad;
      ctx.beginPath();
      ctx.moveTo(-26, 0);
      ctx.lineTo(-5, -3.5);
      ctx.lineTo(-5, 3.5);
      ctx.closePath();
      ctx.fill();

      const shellSprite = atlas.tank_shell;
      if (shellSprite) {
        const shellLen = 28;
        const shellThick = shellLen * (shellSprite.height / Math.max(1, shellSprite.width));
        ctx.drawImage(shellSprite.canvas, -shellLen * 0.5, -shellThick * 0.5, shellLen, shellThick);
      } else {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#24221C';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    } else if (p.kind === 'bomb') {
      const bombAngle = Math.atan2(p.vy, p.vx);
      ctx.translate(p.x, p.y);
      ctx.rotate(bombAngle);

      const flameGrad = ctx.createLinearGradient(-22, 0, -4, 0);
      flameGrad.addColorStop(0, 'rgba(249, 115, 22, 0)');
      flameGrad.addColorStop(1, 'rgba(251, 146, 60, 0.92)');
      ctx.fillStyle = flameGrad;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(-5, -4);
      ctx.lineTo(-5, 4);
      ctx.closePath();
      ctx.fill();

      // Heavy iron mortar / anti-tank warhead
      ctx.fillStyle = '#1F2937';
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(2, 0, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(6, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const bulletSprite = atlas.rifle_bullet;
      if (bulletSprite) {
        const bulletAngle = Math.atan2(p.vy, p.vx);
        ctx.translate(p.x, p.y);
        ctx.rotate(bulletAngle);
        const len = 17;
        const thick = len * (bulletSprite.height / Math.max(1, bulletSprite.width));
        ctx.drawImage(bulletSprite.canvas, -len * 0.5, -thick * 0.5, len, thick);
      } else {
        ctx.fillStyle = '#F9F7F2';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  for (const m of state.missiles ?? []) {
    renderActiveMissile(ctx, m, atlas, now);
  }

  for (let i = 0; i < explosions.length; i++) {
    const ex = explosions[i];
    if (!ex.active) continue;
    const progress = 1 - Math.max(0, ex.life / ex.maxLife);
    const radius = 10 + progress * ex.maxRadius;
    const alpha = Math.max(0, 1 - progress);
    ctx.save();
    ctx.translate(ex.x, ex.y);
    ctx.globalAlpha = alpha * 0.45;
    ctx.fillStyle = '#FB923C';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = Math.max(1.5, 5 * alpha);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.35 * (1 - progress * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (let i = 0; i < particles.length; i++) {
    const pt = particles[i];
    if (!pt.active) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
    ctx.restore();
  }

  for (let i = 0; i < popups.length; i++) {
    const fp = popups[i];
    if (!fp.active) continue;
    const progress = 1 - fp.life / fp.maxLife;
    ctx.save();
    ctx.globalAlpha = Math.max(0, fp.life / fp.maxLife);
    ctx.font = 'bold 13px Vazirmatn, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#F9F7F2';
    ctx.strokeText(fp.text, fp.x, fp.y - progress * 26);
    ctx.fillStyle = fp.color;
    ctx.fillText(fp.text, fp.x, fp.y - progress * 26);
    ctx.restore();
  }

  ctx.restore();

  if (state.phase === 'playing' || state.phase === 'paused') {
    renderMinimap(ctx, viewW, viewH, state, cam);
  }

  if (pointerState.isDraggingMarquee) {
    const x = Math.min(pointerState.dragStartScreenX, pointerState.dragCurrentScreenX);
    const y = Math.min(pointerState.dragStartScreenY, pointerState.dragCurrentScreenY);
    const w = Math.abs(pointerState.dragCurrentScreenX - pointerState.dragStartScreenX);
    const h = Math.abs(pointerState.dragCurrentScreenY - pointerState.dragStartScreenY);
    if (w > 4 || h > 4) {
      ctx.save();
      ctx.fillStyle = 'rgba(29, 78, 216, 0.14)';
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 1.5;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }
  }
}

function renderMinimap(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  state: RtsMatchState,
  cam: { x: number; y: number; zoom: number }
): void {
  const palette = BIOME_PALETTES[state.biome] ?? BIOME_PALETTES.meadow;
  const mm = getMinimapRect(viewW, viewH, state.worldWidth, state.worldHeight);
  const sx = mm.w / state.worldWidth;
  const sy = mm.h / state.worldHeight;

  ctx.save();
  ctx.fillStyle = palette.groundColor;
  ctx.fillRect(mm.x, mm.y, mm.w, mm.h);
  ctx.strokeStyle = '#24221C';
  ctx.lineWidth = 2;
  ctx.strokeRect(mm.x, mm.y, mm.w, mm.h);

  // Roads on minimap
  if (state.roads && state.roads.length > 0) {
    ctx.strokeStyle = 'rgba(55, 65, 81, 0.55)';
    ctx.lineWidth = 1.6;
    for (const rd of state.roads) {
      if (rd.points.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(mm.x + rd.points[0].x * sx, mm.y + rd.points[0].y * sy);
      for (let i = 1; i < rd.points.length; i++) {
        ctx.lineTo(mm.x + rd.points[i].x * sx, mm.y + rd.points[i].y * sy);
      }
      ctx.stroke();
    }
  }

  // Rivers on minimap
  ctx.strokeStyle = 'rgba(37, 99, 235, 0.55)';
  ctx.lineWidth = 2;
  for (const r of state.rivers) {
    if (r.points.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(mm.x + r.points[0].x * sx, mm.y + r.points[0].y * sy);
    for (let i = 1; i < r.points.length; i++) {
      ctx.lineTo(mm.x + r.points[i].x * sx, mm.y + r.points[i].y * sy);
    }
    ctx.stroke();
  }

  // Trees on minimap
  ctx.fillStyle = 'rgba(21, 128, 61, 0.45)';
  for (const t of state.trees) {
    ctx.fillRect(mm.x + t.x * sx - 0.8, mm.y + t.y * sy - 0.8, 1.6, 1.6);
  }

  for (const n of state.resourceNodes) {
    if (n.remaining <= 0) continue;
    ctx.fillStyle =
      n.kind === 'water'
        ? '#2563EB'
        : n.kind === 'wheat'
          ? '#D97706'
          : n.kind === 'wood'
            ? '#15803D'
            : '#57534E';
    ctx.fillRect(mm.x + n.x * sx - 1.5, mm.y + n.y * sy - 1.5, 3, 3);
  }

  for (const b of state.buildings) {
    if (b.hp <= 0) continue;
    ctx.fillStyle = getFactionColor(b.faction);
    const sz = b.kind === 'castle' ? 5.5 : 3;
    ctx.fillRect(mm.x + b.x * sx - sz * 0.5, mm.y + b.y * sy - sz * 0.5, sz, sz);
  }

  for (const u of state.units) {
    if (u.isDead) continue;
    ctx.fillStyle = getFactionColor(u.faction);
    ctx.fillRect(mm.x + u.x * sx - 1, mm.y + u.y * sy - 1, 2, 2);
  }

  const visW = (viewW / cam.zoom) * sx;
  const visH = (viewH / cam.zoom) * sy;
  const vx = mm.x + (cam.x * sx - visW * 0.5);
  const vy = mm.y + (cam.y * sy - visH * 0.5);
  ctx.strokeStyle = '#24221C';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(
    Math.max(mm.x, vx),
    Math.max(mm.y, vy),
    Math.min(mm.w, visW),
    Math.min(mm.h, visH)
  );
  ctx.restore();
}

function renderBuilding(
  ctx: CanvasRenderingContext2D,
  b: Building,
  atlas: SpriteAtlas,
  crestImg: HTMLImageElement | undefined,
  isSelected: boolean,
  now: number,
  labelOverride?: string,
  pactBadge?: string,
  barracksIndex?: number,
  barracksOrders?: TrainingOrder[],
  activeUnitLabel?: string
): void {
  const factionColor = getFactionColor(b.faction);
  ctx.save();
  ctx.translate(b.x, b.y);

  const isFortLine = b.kind === 'wall' || b.kind === 'trench';

  if (b.kind === 'farm' || b.kind === 'quarry') {
    ctx.fillStyle = 'rgba(36, 34, 28, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, b.height * 0.34, b.width * 0.46, b.height * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (!isFortLine) {
    ctx.strokeStyle = '#24221C';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-b.width * 0.68, b.height * 0.5);
    ctx.lineTo(b.width * 0.68, b.height * 0.5);
    ctx.stroke();
  }

  if (isSelected) {
    ctx.strokeStyle = factionColor;
    ctx.lineWidth = 2.2;
    if (isFortLine) {
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.strokeRect(-b.width * 0.56, -b.height * 0.56, b.width * 1.12, b.height * 1.12);
    }
  }

  ctx.globalAlpha = b.buildProgress < 1 ? 0.45 + b.buildProgress * 0.55 : 1;

  if (b.kind === 'castle') {
    const castleKey: SpriteKey =
      b.faction === 'player' || Math.round(hashUnitSeed(b.faction) * 10) % 2 === 0
        ? 'castle'
        : 'castle_stronghold';
    const drawn =
      drawCroppedSpriteContain(ctx, atlas, castleKey, 0, 0, b.width, b.height) ||
      drawCroppedSpriteContain(ctx, atlas, 'castle', 0, 0, b.width, b.height);
    if (!drawn) {
      ctx.fillStyle = '#24221C';
      ctx.fillRect(-b.width * 0.4, -b.height * 0.4, b.width * 0.8, b.height * 0.85);
    }
    const wave = Math.sin(now * 0.005 + b.x) * 2.0;
    const poleX = 0;
    const poleTopY = -b.height * 0.82;
    const poleBaseY = -b.height * 0.44;
    ctx.strokeStyle = '#24221C';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(poleX, poleBaseY);
    ctx.lineTo(poleX, poleTopY);
    ctx.stroke();

    const fx = poleX + 1;
    const fy = poleTopY + 2 + wave * 0.3;
    const fw = 34;
    const fh = 22;
    if (crestImg && crestImg.complete && crestImg.naturalWidth > 0) {
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(fx, fy, fw, fh);
      ctx.drawImage(crestImg, fx + 1, fy + 1, fw - 2, fh - 2);
      ctx.strokeStyle = factionColor;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(fx, fy, fw, fh);
      ctx.restore();
    } else {
      drawCroppedSprite(ctx, atlas, 'flag', 18, -b.height * 0.64 + wave * 0.25, 48, 48);
    }

    const label = labelOverride || FACTION_META[b.faction].labelFa;
    ctx.fillStyle = factionColor;
    ctx.fillRect(-44, b.height * 0.54, 88, 17);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 10px Vazirmatn, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label.slice(0, 14), 0, b.height * 0.54 + 12);

    if (pactBadge) {
      ctx.fillStyle = '#FEF3C7';
      ctx.strokeStyle = '#24221C';
      ctx.lineWidth = 1.3;
      ctx.fillRect(-46, -b.height * 0.5 - 32, 92, 16);
      ctx.strokeRect(-46, -b.height * 0.5 - 32, 92, 16);
      ctx.fillStyle = '#92400E';
      ctx.font = 'bold 10px Vazirmatn, sans-serif';
      ctx.fillText(pactBadge.slice(0, 16), 0, -b.height * 0.5 - 20);
    }
  } else if (b.kind === 'house') {
    const drawn = drawCroppedSpriteContain(ctx, atlas, 'house', 0, 0, b.width, b.height);
    if (!drawn) {
      ctx.fillStyle = '#24221C';
      ctx.fillRect(-b.width * 0.45, -b.height * 0.45, b.width * 0.9, b.height * 0.9);
    }
  } else if (b.kind === 'apartment') {
    const aptKey: SpriteKey = hashUnitSeed(b.id) < 0.6 ? 'apartment_mid' : 'apartment_tall';
    const altKey: SpriteKey = aptKey === 'apartment_mid' ? 'apartment_tall' : 'apartment_mid';
    const drawn = drawCroppedSpriteContain(ctx, atlas, aptKey, 0, 0, b.width, b.height);
    if (!drawn) {
      drawCroppedSpriteContain(ctx, atlas, altKey, 0, 0, b.width, b.height);
    }
  } else if (b.kind === 'barracks') {
    const drawn = drawCroppedSprite(ctx, atlas, 'barracks', 0, 0, b.width, b.height);
    if (!drawn) {
      drawCroppedSprite(ctx, atlas, 'apartment_mid', -12, -2, b.width * 0.55, b.height * 0.88);
    }
    // Fly the chosen faction crest cleanly on the Modern Military Base spire flagpole
    const wave = Math.sin(now * 0.005 + b.x) * 1.8;
    const poleX = b.width * 0.01;
    const poleTopY = -b.height * 0.52;
    const poleBaseY = -b.height * 0.31;
    ctx.strokeStyle = '#24221C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(poleX, poleBaseY);
    ctx.lineTo(poleX, poleTopY);
    ctx.stroke();

    const flagX = poleX + 1;
    const flagY = poleTopY + 1 + wave * 0.25;
    const flagW = 26;
    const flagH = 17;
    if (crestImg && crestImg.complete && crestImg.naturalWidth > 0) {
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(flagX, flagY, flagW, flagH);
      ctx.drawImage(crestImg, flagX + 1, flagY + 1, flagW - 2, flagH - 2);
      ctx.strokeStyle = factionColor;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(flagX, flagY, flagW, flagH);
      ctx.restore();
    } else {
      ctx.fillStyle = factionColor;
      ctx.fillRect(flagX, flagY, flagW, flagH);
    }

    if (barracksIndex) {
      ctx.save();
      ctx.fillStyle = isSelected ? '#1D4ED8' : '#24221C';
      ctx.fillRect(b.width * 0.5 - 24, -b.height * 0.5 + 2, 22, 15);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`#${barracksIndex}`, b.width * 0.5 - 13, -b.height * 0.5 + 13);
      ctx.restore();
    }

    if (b.name) {
      ctx.save();
      ctx.fillStyle = '#F9F7F2';
      ctx.strokeStyle = factionColor;
      ctx.lineWidth = 1.2;
      ctx.fillRect(-44, b.height * 0.52, 88, 15);
      ctx.strokeRect(-44, b.height * 0.52, 88, 15);
      ctx.fillStyle = '#24221C';
      ctx.font = 'bold 9.5px Vazirmatn, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.name.slice(0, 15), 0, b.height * 0.52 + 11);
      ctx.restore();
    }

    if (barracksOrders && barracksOrders.length > 0 && activeUnitLabel) {
      const head = barracksOrders[0];
      const pct = Math.max(0, Math.min(1, 1 - head.remainingTime / Math.max(0.1, head.totalTime)));
      ctx.save();
      ctx.fillStyle = '#F9F7F2';
      ctx.strokeStyle = '#24221C';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-46, -b.height * 0.5 - 32, 92, 18);
      ctx.strokeRect(-46, -b.height * 0.5 - 32, 92, 18);
      ctx.fillStyle = '#DCFCE7';
      ctx.fillRect(-45, -b.height * 0.5 - 31, Math.round(90 * pct), 16);
      ctx.fillStyle = '#24221C';
      ctx.font = 'bold 10px Vazirmatn, sans-serif';
      ctx.textAlign = 'center';
      const txt =
        barracksOrders.length > 1
          ? `${activeUnitLabel} ×${barracksOrders.length}`
          : activeUnitLabel;
      ctx.fillText(txt.slice(0, 15), 0, -b.height * 0.5 - 19);
      ctx.restore();
    }
  } else if (b.kind === 'farm') {
    const drawn = drawCroppedSprite(ctx, atlas, 'farm', 0, 0, b.width, b.height);
    if (!drawn) {
      ctx.fillStyle = '#FEF3C7';
      ctx.strokeStyle = '#92400E';
      ctx.lineWidth = 2;
      ctx.fillRect(-b.width * 0.45, -b.height * 0.4, b.width * 0.9, b.height * 0.8);
      ctx.strokeRect(-b.width * 0.45, -b.height * 0.4, b.width * 0.9, b.height * 0.8);
    }
  } else if (b.kind === 'quarry') {
    const drawn = drawCroppedSprite(ctx, atlas, 'quarry', 0, 0, b.width, b.height);
    if (!drawn) {
      ctx.fillStyle = '#E7E5E4';
      ctx.strokeStyle = '#44403C';
      ctx.lineWidth = 2;
      ctx.fillRect(-b.width * 0.45, -b.height * 0.4, b.width * 0.9, b.height * 0.8);
      ctx.strokeRect(-b.width * 0.45, -b.height * 0.4, b.width * 0.9, b.height * 0.8);
    }
  } else if (b.kind === 'wall' || b.kind === 'trench') {
    // Rendered continuously as road-like fortification ribbons by renderFortificationLines()
  }

  if (b.hitFlash > 0) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    if (isFortLine) {
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-b.width * 0.5, -b.height * 0.5, b.width, b.height);
    }
  }

  if (!isFortLine || b.hp < b.maxHp || isSelected) {
    const hpRatio = Math.max(0, b.hp / b.maxHp);
    const barW = isFortLine ? 32 : b.width * 0.84;
    const barY = isFortLine ? -22 : -b.height * 0.5 - 11;
    ctx.fillStyle = 'rgba(36, 34, 28, 0.85)';
    ctx.fillRect(-barW * 0.5, barY, barW, isFortLine ? 4 : 5);
    ctx.fillStyle = factionColor;
    ctx.fillRect(-barW * 0.5, barY, barW * hpRatio, isFortLine ? 4 : 5);
  }

  ctx.restore();
}

function renderFortificationLines(
  ctx: CanvasRenderingContext2D,
  state: RtsMatchState,
  visLeft: number,
  visRight: number,
  visTop: number,
  visBottom: number
): void {
  const activeForts = state.buildings.filter(
    (b) => (b.kind === 'trench' || b.kind === 'wall') && b.hp > 0
  );
  if (activeForts.length === 0) return;

  const byId = new Map<string, Building>();
  const hasChild = new Set<string>();
  for (const b of activeForts) {
    byId.set(b.id, b);
  }
  for (const b of activeForts) {
    if (b.prevSegmentId && byId.has(b.prevSegmentId)) {
      hasChild.add(b.prevSegmentId);
    }
  }

  interface FortSpan {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    ang: number;
    len: number;
    alpha: number;
    kind: 'trench' | 'wall';
  }

  const trenchSpans: FortSpan[] = [];
  const wallSpans: FortSpan[] = [];

  for (const b of activeForts) {
    const prev =
      b.prevSegmentId && byId.get(b.prevSegmentId)?.kind === b.kind && byId.get(b.prevSegmentId)?.faction === b.faction
        ? byId.get(b.prevSegmentId)!
        : null;

    let x1: number;
    let y1: number;
    let x2: number;
    let y2: number;
    let ang: number;

    if (prev) {
      x1 = prev.x;
      y1 = prev.y;
      x2 = b.x;
      y2 = b.y;
      ang = Math.atan2(y2 - y1, x2 - x1);
    } else if (!hasChild.has(b.id)) {
      ang = b.angle ?? 0;
      const halfSpan = b.kind === 'wall' ? 16 : 18;
      x1 = b.x - Math.cos(ang) * halfSpan;
      y1 = b.y - Math.sin(ang) * halfSpan;
      x2 = b.x + Math.cos(ang) * halfSpan;
      y2 = b.y + Math.sin(ang) * halfSpan;
    } else {
      // Root segment whose outgoing child already bridges cleanly from this point
      continue;
    }

    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    if (maxX < visLeft - 140 || minX > visRight + 140 || maxY < visTop - 140 || minY > visBottom + 140) {
      continue;
    }

    const span: FortSpan = {
      x1,
      y1,
      x2,
      y2,
      ang,
      len: Math.hypot(x2 - x1, y2 - y1),
      alpha: b.buildProgress < 1 ? 0.5 + b.buildProgress * 0.5 : 1,
      kind: b.kind,
    };
    if (b.kind === 'trench') {
      trenchSpans.push(span);
    } else {
      wallSpans.push(span);
    }
  }

  // 1) Continuous road-like Trenches (سنگر خطی جبهه)
  if (trenchSpans.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer dark ink border
    ctx.strokeStyle = '#24221C';
    ctx.lineWidth = 31;
    for (const sp of trenchSpans) {
      ctx.globalAlpha = sp.alpha;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1);
      ctx.lineTo(sp.x2, sp.y2);
      ctx.stroke();
    }

    // Earthen berm rim
    ctx.strokeStyle = '#6B5338';
    ctx.lineWidth = 27;
    for (const sp of trenchSpans) {
      ctx.globalAlpha = sp.alpha;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1);
      ctx.lineTo(sp.x2, sp.y2);
      ctx.stroke();
    }

    // Recessed trench channel
    ctx.strokeStyle = '#3E2F1E';
    ctx.lineWidth = 16;
    for (const sp of trenchSpans) {
      ctx.globalAlpha = sp.alpha;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1);
      ctx.lineTo(sp.x2, sp.y2);
      ctx.stroke();
    }

    // Wooden duckboard planks perpendicular to trench axis
    ctx.strokeStyle = '#785838';
    ctx.lineWidth = 2.4;
    for (const sp of trenchSpans) {
      ctx.globalAlpha = sp.alpha;
      const nx = -Math.sin(sp.ang);
      const ny = Math.cos(sp.ang);
      const steps = Math.max(2, Math.floor(sp.len / 10));
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const tFrac = i / steps;
        const px = sp.x1 + (sp.x2 - sp.x1) * tFrac;
        const py = sp.y1 + (sp.y2 - sp.y1) * tFrac;
        ctx.moveTo(px - nx * 6, py - ny * 6);
        ctx.lineTo(px + nx * 6, py + ny * 6);
      }
      ctx.stroke();
    }

    // Continuous burlap sandbag parapet along front edge
    for (const sp of trenchSpans) {
      ctx.globalAlpha = sp.alpha;
      const nx = -Math.sin(sp.ang);
      const ny = Math.cos(sp.ang);
      const bagCount = Math.max(2, Math.round(sp.len / 13));
      for (let i = 0; i <= bagCount; i++) {
        const tFrac = i / bagCount;
        const bx = sp.x1 + (sp.x2 - sp.x1) * tFrac - nx * 10;
        const by = sp.y1 + (sp.y2 - sp.y1) * tFrac - ny * 10;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(sp.ang);
        ctx.fillStyle = i % 2 === 0 ? '#C2A673' : '#A88B59';
        ctx.strokeStyle = '#24221C';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 7.2, 4.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    ctx.restore();
  }

  // 2) Continuous road-like 3D Brown Walls (دیوار سه‌بعدی قهوه‌ای پیوسته)
  if (wallSpans.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Ground drop shadow
    ctx.strokeStyle = 'rgba(36, 34, 28, 0.28)';
    ctx.lineWidth = 24;
    for (const sp of wallSpans) {
      ctx.globalAlpha = sp.alpha;
      ctx.beginPath();
      ctx.moveTo(sp.x1 + 3, sp.y1 + 7);
      ctx.lineTo(sp.x2 + 3, sp.y2 + 7);
      ctx.stroke();
    }

    // 3D vertical lower brown masonry skirt outline
    ctx.strokeStyle = '#24221C';
    ctx.lineWidth = 23;
    for (const sp of wallSpans) {
      ctx.globalAlpha = sp.alpha;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1 + 5);
      ctx.lineTo(sp.x2, sp.y2 + 5);
      ctx.stroke();
    }

    // 3D vertical lower brown masonry fill
    ctx.strokeStyle = '#5C3A21';
    ctx.lineWidth = 19;
    for (const sp of wallSpans) {
      ctx.globalAlpha = sp.alpha;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1 + 5);
      ctx.lineTo(sp.x2, sp.y2 + 5);
      ctx.stroke();
    }

    // 3D elevated top brown cap outline
    ctx.strokeStyle = '#24221C';
    ctx.lineWidth = 21;
    for (const sp of wallSpans) {
      ctx.globalAlpha = sp.alpha;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1 - 3);
      ctx.lineTo(sp.x2, sp.y2 - 3);
      ctx.stroke();
    }

    // 3D elevated warm brown rampart cap
    ctx.strokeStyle = '#8B5A2B';
    ctx.lineWidth = 17;
    for (const sp of wallSpans) {
      ctx.globalAlpha = sp.alpha;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1 - 3);
      ctx.lineTo(sp.x2, sp.y2 - 3);
      ctx.stroke();
    }

    // Top specular ridge
    ctx.strokeStyle = '#A47148';
    ctx.lineWidth = 6;
    for (const sp of wallSpans) {
      ctx.globalAlpha = sp.alpha;
      ctx.beginPath();
      ctx.moveTo(sp.x1, sp.y1 - 4);
      ctx.lineTo(sp.x2, sp.y2 - 4);
      ctx.stroke();
    }

    // Perpendicular masonry/timber joints along the brown rampart
    ctx.strokeStyle = 'rgba(36, 34, 28, 0.36)';
    ctx.lineWidth = 1.3;
    for (const sp of wallSpans) {
      ctx.globalAlpha = sp.alpha;
      const nx = -Math.sin(sp.ang);
      const ny = Math.cos(sp.ang);
      const joints = Math.max(2, Math.floor(sp.len / 14));
      ctx.beginPath();
      for (let i = 1; i < joints; i++) {
        const tFrac = i / joints;
        const px = sp.x1 + (sp.x2 - sp.x1) * tFrac;
        const py = sp.y1 + (sp.y2 - sp.y1) * tFrac - 3;
        ctx.moveTo(px - nx * 7.5, py - ny * 7.5);
        ctx.lineTo(px + nx * 7.5, py + ny * 7.5);
      }
      ctx.stroke();
    }

    ctx.restore();
  }
}

function renderActiveMissile(
  ctx: CanvasRenderingContext2D,
  m: ActiveMissile,
  atlas: SpriteAtlas,
  now: number
): void {
  const color = getFactionColor(m.faction);
  // Target warning crosshair ring
  ctx.save();
  ctx.translate(m.targetX, m.targetY);
  const pulse = 0.65 + Math.sin(now * 0.015) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.strokeStyle = '#B91C1C';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, m.blastRadius * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Flight trajectory faint arc line + missile sprite
  ctx.save();
  ctx.strokeStyle = 'rgba(234, 88, 12, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(m.startX, m.startY);
  ctx.lineTo(m.x, m.y);
  ctx.stroke();
  ctx.restore();

  const angle = Math.atan2(m.vy, m.vx);
  const arcLift = Math.sin(Math.min(1, m.progress) * Math.PI) * 58;
  const sprite = atlas[m.kind];
  const drawH = m.kind === 'missile_3' ? 56 : m.kind === 'missile_2' ? 48 : 42;

  // Ground shadow
  ctx.save();
  ctx.fillStyle = 'rgba(36, 34, 28, 0.25)';
  ctx.beginPath();
  ctx.ellipse(m.x, m.y + 12, 14, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(m.x, m.y - arcLift);
  ctx.rotate(angle + Math.PI * 0.5);

  // Thruster exhaust flame below rocket tail
  const flameH = 16 + Math.sin(now * 0.04) * 5;
  ctx.fillStyle = '#FB923C';
  ctx.beginPath();
  ctx.moveTo(-6, drawH * 0.44);
  ctx.lineTo(0, drawH * 0.44 + flameH);
  ctx.lineTo(6, drawH * 0.44);
  ctx.closePath();
  ctx.fill();

  if (sprite) {
    const drawW = drawH * (sprite.width / Math.max(1, sprite.height));
    ctx.drawImage(sprite.canvas, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  } else {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -drawH * 0.5);
    ctx.lineTo(-10, drawH * 0.4);
    ctx.lineTo(10, drawH * 0.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function hashUnitSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function renderUnit(
  ctx: CanvasRenderingContext2D,
  u: Unit,
  atlas: SpriteAtlas,
  isSelected: boolean
): void {
  const factionColor = getFactionColor(u.faction);
  ctx.save();
  ctx.translate(u.x, u.y);

  // Dead infantry shatter into flying pieces from their SVG sprite
  if (u.isDead && u.kind !== 'tank') {
    const maxKo = u.koMaxTimer || 0.85;
    const progress = Math.max(0, Math.min(1, 1 - u.koTimer / maxKo));
    const fade = Math.max(0, 1 - Math.pow(progress, 1.55));
    const sprite = atlas[u.kind];
    const seed = hashUnitSeed(u.id);

    ctx.globalAlpha = fade * 0.35;
    ctx.fillStyle = '#B91C1C';
    ctx.beginPath();
    ctx.ellipse(0, 4, u.radius * (0.9 + progress * 0.5), u.radius * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = fade;
    if (sprite) {
      const spriteSize = 38;
      const drawW = spriteSize;
      const drawH = spriteSize * 1.15;
      const cols = 2;
      const rows = 3;
      const srcPieceW = sprite.canvas.width / cols;
      const srcPieceH = sprite.canvas.height / rows;
      const dstPieceW = drawW / cols;
      const dstPieceH = drawH / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          const pieceAngle = u.angle + (c === 0 ? -1 : 1) * 0.9 + (r - 1) * 0.85 + seed * 2.4 + idx * 0.45;
          const speedDist = 20 + ((idx * 17 + Math.round(seed * 29)) % 24);
          const dist = speedDist * progress;
          const spin = (idx % 2 === 0 ? 1 : -1) * progress * (2.6 + (idx % 3) * 0.9);
          const ox = (c - 0.5) * dstPieceW;
          const oy = (r - 1) * dstPieceH;

          ctx.save();
          ctx.translate(Math.cos(pieceAngle) * dist, Math.sin(pieceAngle) * dist - Math.sin(progress * Math.PI) * 10);
          ctx.rotate(u.angle + Math.PI * 0.5 + spin);
          ctx.drawImage(
            sprite.canvas,
            c * srcPieceW,
            r * srcPieceH,
            srcPieceW,
            srcPieceH,
            ox - dstPieceW * 0.5,
            oy - dstPieceH * 0.5,
            dstPieceW,
            dstPieceH
          );
          ctx.restore();
        }
      }
    } else {
      for (let i = 0; i < 5; i++) {
        const a = seed * Math.PI * 2 + (i * Math.PI * 2) / 5;
        ctx.fillStyle = '#24221C';
        ctx.fillRect(Math.cos(a) * progress * 24 - 4, Math.sin(a) * progress * 24 - 4, 8, 8);
      }
    }
    ctx.restore();
    return;
  }

  // Dead tank: turns charred black & turret blows off in a spinning ballistic separation arc
  if (u.isDead && u.kind === 'tank') {
    const maxKo = u.koMaxTimer || 1.65;
    const progress = Math.max(0, Math.min(1, 1 - u.koTimer / maxKo));
    const fade = progress > 0.72 ? Math.max(0, (1 - progress) / 0.28) : 1;
    const seed = hashUnitSeed(u.id);
    const hull = atlas.tank_hull;
    const turret = atlas.tank_turret;
    const turretAngle = u.turretAngle ?? u.angle;

    ctx.globalAlpha = fade;
    if (hull && turret) {
      const hullW = 68;
      const hullH = hullW * (hull.height / Math.max(1, hull.width));
      const ringLocalX = ((hull.pivotX ?? 0.55) - 0.5) * hullW;
      const ringLocalY = ((hull.pivotY ?? 0.5) - 0.5) * hullH;
      const turretScale = (hullW / Math.max(1, hull.width)) * 0.78;
      const turretW = turret.width * turretScale;
      const turretH = turret.height * turretScale;
      const tpX = (turret.pivotX ?? 0.3) * turretW;
      const tpY = (turret.pivotY ?? 0.5) * turretH;

      // Hull slides back slightly and chars pure black
      const hullSlide = Math.min(1, progress * 2.2) * 8;
      ctx.save();
      ctx.translate(-Math.cos(u.angle) * hullSlide, -Math.sin(u.angle) * hullSlide);
      ctx.rotate(u.angle + (seed - 0.5) * 0.16 * progress);

      ctx.fillStyle = '#0B0A08';
      ctx.beginPath();
      ctx.arc(ringLocalX, ringLocalY, hullW * 0.145, 0, Math.PI * 2);
      ctx.fill();

      ctx.drawImage(hull.charredCanvas ?? hull.canvas, -hullW * 0.5, -hullH * 0.5, hullW, hullH);
      ctx.restore();

      // World position of hull ring at blowoff
      const cosH = Math.cos(u.angle);
      const sinH = Math.sin(u.angle);
      const startRingX = cosH * ringLocalX - sinH * ringLocalY;
      const startRingY = sinH * ringLocalX + cosH * ringLocalY;

      // Turret pops upward and flies outward & spins while blackened
      const flyAngle = turretAngle + (seed - 0.5) * 2.1 + 0.55;
      const flyEase = 1 - Math.pow(1 - Math.min(1, progress * 1.15), 2);
      const sepDist = 54 * flyEase;
      const arcLift = Math.sin(Math.min(1, progress * 1.25) * Math.PI) * 30;
      const turretSpin = (seed > 0.5 ? 1 : -1) * flyEase * 3.1;
      const tx = startRingX + Math.cos(flyAngle) * sepDist;
      const ty = startRingY + Math.sin(flyAngle) * sepDist - arcLift;

      // Ground drop shadow under flying turret
      ctx.save();
      ctx.globalAlpha = fade * 0.35;
      ctx.fillStyle = '#09090B';
      ctx.beginPath();
      ctx.ellipse(startRingX + Math.cos(flyAngle) * sepDist, startRingY + Math.sin(flyAngle) * sepDist + 6, 16, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(turretAngle + turretSpin);
      ctx.scale(1 + arcLift * 0.006, 1 + arcLift * 0.006);
      ctx.drawImage(turret.charredCanvas ?? turret.canvas, -tpX, -tpY, turretW, turretH);
      ctx.restore();
    } else {
      ctx.fillStyle = '#111111';
      ctx.beginPath();
      ctx.arc(0, 0, u.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (isSelected && !u.isDead) {
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, u.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.strokeStyle = factionColor;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, u.radius + 1, 0, Math.PI * 2);
  ctx.stroke();

  if (u.windupTimer > 0 && !u.isDead && u.kind === 'tank') {
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, u.radius + 8, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (u.kind === 'tank') {
    const hull = atlas.tank_hull;
    const turret = atlas.tank_turret;
    const turretAngle = u.turretAngle ?? u.angle;
    const recoilShift = -u.recoil * 5;

    if (hull && turret) {
      const hullW = 68;
      const hullH = hullW * (hull.height / Math.max(1, hull.width));
      const ringLocalX = ((hull.pivotX ?? 0.55) - 0.5) * hullW;
      const ringLocalY = ((hull.pivotY ?? 0.5) - 0.5) * hullH;
      const turretScale = (hullW / Math.max(1, hull.width)) * 0.78;
      const turretW = turret.width * turretScale;
      const turretH = turret.height * turretScale;
      const tpX = (turret.pivotX ?? 0.3) * turretW;
      const tpY = (turret.pivotY ?? 0.5) * turretH;

      // Hull layer (tracks + armor chassis)
      ctx.save();
      ctx.rotate(u.angle);
      ctx.fillStyle = '#1E211A';
      ctx.beginPath();
      ctx.arc(ringLocalX, ringLocalY, hullW * 0.145, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(hull.canvas, -hullW * 0.5, -hullH * 0.5, hullW, hullH);
      ctx.restore();

      // Connected Turret anchored cleanly onto the hull turret ring
      const cosH = Math.cos(u.angle);
      const sinH = Math.sin(u.angle);
      const ringWorldX = cosH * ringLocalX - sinH * ringLocalY;
      const ringWorldY = sinH * ringLocalX + cosH * ringLocalY;

      ctx.save();
      ctx.translate(ringWorldX, ringWorldY);
      ctx.rotate(turretAngle);
      ctx.translate(recoilShift, 0);
      ctx.drawImage(turret.canvas, -tpX, -tpY, turretW, turretH);
      ctx.restore();
    } else {
      ctx.fillStyle = '#3F4D28';
      ctx.beginPath();
      ctx.arc(0, 0, u.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    if (u.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.beginPath();
      ctx.arc(0, 0, u.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.save();
    const recoilShift = -u.recoil * 4;
    ctx.rotate(u.angle + Math.PI * 0.5);
    ctx.translate(0, -recoilShift);
    const spriteSize = u.kind === 'bomber' ? 42 : 38;
    const drawn = drawCroppedSprite(ctx, atlas, u.kind, 0, 0, spriteSize, spriteSize * 1.15);
    if (!drawn) {
      ctx.fillStyle = '#24221C';
      ctx.beginPath();
      ctx.arc(0, 0, u.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    if (u.hitFlash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.beginPath();
      ctx.arc(0, 0, u.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if ((u.hp < u.maxHp || isSelected) && !u.isDead) {
    const bw = u.kind === 'tank' ? 36 : 24;
    ctx.fillStyle = 'rgba(36, 34, 28, 0.85)';
    ctx.fillRect(-bw * 0.5, -u.radius - 10, bw, 3.5);
    ctx.fillStyle = factionColor;
    ctx.fillRect(-bw * 0.5, -u.radius - 10, bw * Math.max(0, u.hp / u.maxHp), 3.5);
  }

  ctx.restore();
}

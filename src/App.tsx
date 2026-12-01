import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BattlefieldCanvas,
  HudSnapshot,
  buildHudSnapshot,
} from './components/BattlefieldCanvas';
import { DiplomacyMarketModal } from './components/DiplomacyMarketModal';
import { GameHud } from './components/GameHud';
import { GameOverModal, PauseModal } from './components/Modals';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TitleScreen } from './components/TitleScreen';
import { gameAudio } from './game/audio';
import { DEFAULT_CREST_ID } from './game/crests';
import {
  WORLD_HEIGHT,
  WORLD_WIDTH,
  breakDiplomacyPact,
  buildCastleFromBearer,
  clampEnemyCount,
  createInitialMatchState,
  demolishBuilding,
  getFactionLayout,
  plantFlagFromBearer,
  queueUnitTraining,
  removeAutoTradeRule,
  signDiplomacyPact,
  toggleAutoTradeRule,
  tradeWithSystemMarket,
  transferUnitsToAlliedBase,
  upsertAutoTradeRule,
} from './game/rtsEngine';
import { CrestAtlas, SpriteAtlas, loadCrestAtlas, loadSpriteAtlas } from './game/sprites';
import { generateRandomMapSeed } from './game/terrain';
import {
  BuildingKind,
  CrestId,
  DifficultyLevel,
  Faction,
  GamePhase,
  LanguageCode,
  MissileKind,
  PactKind,
  ResourceNodeKind,
  RtsMatchState,
  UnitKind,
} from './game/types';
import {
  DEFAULT_LANGUAGE,
  getLanguageDir,
  isValidLanguage,
} from './i18n/translations';

const LANG_STORAGE_KEY = 'randor_lang';

function getInitialLanguage(): LanguageCode {
  if (typeof window === 'undefined') return DEFAULT_LANGUAGE;
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (isValidLanguage(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LANGUAGE;
}

function hasAutostartParam(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export default function App() {
  const initialAutostart = hasAutostartParam();
  const initialPhase: GamePhase = initialAutostart ? 'playing' : 'title';

  const [lang, setLang] = useState<LanguageCode>(getInitialLanguage);

  const matchRef = useRef<RtsMatchState>(
    createInitialMatchState(initialPhase, 'demo', 'Commander', 3, {
      crestId: DEFAULT_CREST_ID,
      difficulty: 'hard',
    })
  );
  const spritesRef = useRef<SpriteAtlas>({});
  const crestsRef = useRef<CrestAtlas>({});
  const cameraRef = useRef<{ x: number; y: number; zoom: number }>({
    x: WORLD_WIDTH * 0.5,
    y: WORLD_HEIGHT * 0.5,
    zoom: -1,
  });

  const [demoName, setDemoName] = useState<string>('Commander');
  const [demoEnemyCount, setDemoEnemyCount] = useState<number>(3);
  const [selectedCrest, setSelectedCrest] = useState<CrestId>(DEFAULT_CREST_ID);
  const difficulty: DifficultyLevel = 'hard';
  const [touchTool, setTouchTool] = useState<'command' | 'pan'>('command');
  const [phase, setPhase] = useState<GamePhase>(initialPhase);
  const [hud, setHud] = useState<HudSnapshot>(() => buildHudSnapshot(matchRef.current));
  const [sprites, setSprites] = useState<SpriteAtlas>({});
  const [muted, setMuted] = useState<boolean>(false);
  const [diplomacyMarketTab, setDiplomacyMarketTab] = useState<'diplomacy' | 'market' | null>(null);

  const syncHudNow = useCallback(() => {
    setHud(buildHudSnapshot(matchRef.current));
  }, []);

  // Apply <html> lang and dir reactively
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = getLanguageDir(lang);
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  const handleChangeLanguage = useCallback((nextLang: LanguageCode) => {
    setLang(nextLang);
  }, []);

  useEffect(() => {
    document.body.dataset.state = phase;
    gameAudio.syncMenuMusic(phase);
  }, [phase]);

  useEffect(() => {
    const handleUnlock = () => {
      gameAudio.unlockFromGesture();
    };
    const events = ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown', 'wheel'] as const;
    for (const ev of events) {
      document.addEventListener(ev, handleUnlock, { capture: true, passive: true });
    }
    return () => {
      for (const ev of events) {
        document.removeEventListener(ev, handleUnlock, { capture: true });
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([loadSpriteAtlas(), loadCrestAtlas()]).then(([loadedSprites, loadedCrests]) => {
      if (!active) return;
      spritesRef.current = loadedSprites;
      crestsRef.current = loadedCrests;
      setSprites(loadedSprites);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectCrest = useCallback((crestId: CrestId) => {
    setSelectedCrest(crestId);
  }, []);

  const startSinglePlayerMatch = useCallback(
    (overrideDemoName?: string, overrideEnemyCount?: number) => {
      const activeEl = document.activeElement as HTMLElement | null;
      activeEl?.blur();
      const playerLabel = overrideDemoName ?? demoName;
      const enemies = clampEnemyCount(overrideEnemyCount ?? demoEnemyCount, 1, 12);
      const freshSeed = generateRandomMapSeed();
      const nextState = createInitialMatchState('playing', 'demo', playerLabel, enemies, {
        crestId: selectedCrest,
        mapSeed: freshSeed,
        difficulty,
      });
      matchRef.current = nextState;
      const pLayout = getFactionLayout(nextState, 'player');
      const isNarrow = typeof window !== 'undefined' && window.innerWidth < 640;
      cameraRef.current.zoom = isNarrow ? 0.66 : 0.88;
      cameraRef.current.x = pLayout.castleX + pLayout.dirX * 260;
      cameraRef.current.y = pLayout.castleY + pLayout.dirY * 140;
      document.body.dataset.state = 'playing';
      gameAudio.syncMenuMusic('playing');
      setPhase('playing');
      setDiplomacyMarketTab(null);
      syncHudNow();
    },
    [demoName, demoEnemyCount, selectedCrest, difficulty, syncHudNow]
  );

  const handleStartDemo = useCallback(
    (username: string, enemyCount: number) => {
      const clean = username.trim() || 'Commander';
      const clampedEnemies = clampEnemyCount(enemyCount, 1, 12);
      setDemoName(clean);
      setDemoEnemyCount(clampedEnemies);
      startSinglePlayerMatch(clean, clampedEnemies);
    },
    [startSinglePlayerMatch]
  );

  const handleRestart = useCallback(() => {
    startSinglePlayerMatch();
  }, [startSinglePlayerMatch]);

  const handleTogglePause = useCallback(() => {
    const state = matchRef.current;
    if (state.phase === 'playing') {
      state.phase = 'paused';
      document.body.dataset.state = 'paused';
      setPhase('paused');
    } else if (state.phase === 'paused') {
      state.phase = 'playing';
      document.body.dataset.state = 'playing';
      setPhase('playing');
    }
    syncHudNow();
  }, [syncHudNow]);

  const handleBackToTitle = useCallback(() => {
    matchRef.current = createInitialMatchState('title', 'demo', demoName, demoEnemyCount, {
      crestId: selectedCrest,
      mapSeed: generateRandomMapSeed(),
      difficulty,
    });
    cameraRef.current.zoom = -1;
    document.body.dataset.state = 'title';
    setPhase('title');
    setDiplomacyMarketTab(null);
    syncHudNow();
  }, [demoName, demoEnemyCount, selectedCrest, difficulty, syncHudNow]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = gameAudio.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleZoomDelta = useCallback((delta: number) => {
    cameraRef.current.zoom = Math.max(0.18, Math.min(1.65, cameraRef.current.zoom + delta));
  }, []);

  const handleCenterCamera = useCallback(() => {
    const s = matchRef.current;
    const pLayout = getFactionLayout(s, 'player');
    const castle = s.buildings.find((b) => b.faction === 'player' && b.kind === 'castle');
    cameraRef.current.x = (castle?.x ?? pLayout.castleX) + pLayout.dirX * 260;
    cameraRef.current.y = (castle?.y ?? pLayout.castleY) + pLayout.dirY * 140;
  }, []);



  const handleSelectBuildMode = useCallback(
    (kind: BuildingKind | null) => {
      matchRef.current.activeBuildMode = kind;
      if (kind) {
        matchRef.current.activeMissileKind = null;
        matchRef.current.selectedMissileId = null;
        setTouchTool('command');
      }
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleSelectMissileKind = useCallback(
    (kind: MissileKind | null) => {
      matchRef.current.activeMissileKind = kind;
      matchRef.current.selectedMissileId = null;
      if (kind) {
        matchRef.current.activeBuildMode = null;
        setTouchTool('command');
      }
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleDemolishSelectedBuilding = useCallback(() => {
    const state = matchRef.current;
    if (!state.selectedBuildingId) return;
    const res = demolishBuilding(state, state.selectedBuildingId, 'player');
    if (res.ok) {
      gameAudio.playBuild();
    } else if (res.reason) {
      state.lastEventMessage = res.reason;
      state.lastEventCounter += 1;
    }
    syncHudNow();
  }, [syncHudNow]);

  const handlePlantFlagFromBearer = useCallback(
    (unitId: string) => {
      const state = matchRef.current;
      const res = plantFlagFromBearer(state, unitId, 'player');
      if (res.ok) {
        gameAudio.playBuild();
      } else if (res.reason) {
        state.lastEventMessage = res.reason;
        state.lastEventCounter += 1;
      }
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleBuildCastleFromBearer = useCallback(
    (unitId: string) => {
      const state = matchRef.current;
      const res = buildCastleFromBearer(state, unitId, 'player');
      if (res.ok) {
        gameAudio.playBuild();
      } else if (res.reason) {
        state.lastEventMessage = res.reason;
        state.lastEventCounter += 1;
      }
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleTransferToAlliedBase = useCallback(
    (targetBuildingId: string) => {
      const state = matchRef.current;
      if (state.selectedUnitIds.length === 0) return;
      const res = transferUnitsToAlliedBase(
        state,
        state.selectedUnitIds,
        targetBuildingId,
        'player'
      );
      if (res.ok) {
        gameAudio.playBuild();
      } else if (res.reason) {
        state.lastEventMessage = res.reason;
        state.lastEventCounter += 1;
      }
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleSetBatchSize = useCallback(
    (size: 1 | 3 | 5) => {
      matchRef.current.deployBatchSize = size;
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleTrainUnit = useCallback(
    (kind: UnitKind) => {
      const state = matchRef.current;
      const selectedBarracks = state.selectedBuildingId
        ? state.buildings.find(
            (b) =>
              b.id === state.selectedBuildingId &&
              b.faction === 'player' &&
              b.kind === 'barracks' &&
              b.hp > 0
          )
        : undefined;
      const targetBarracksId = selectedBarracks?.id ?? null;

      const res = queueUnitTraining(state, kind, 'player', state.deployBatchSize, targetBarracksId);
      if (res.ok) {
        gameAudio.playBuild();
      } else if (res.reason) {
        state.lastEventMessage = res.reason;
        state.lastEventCounter += 1;
      }
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleCycleBarracks = useCallback(() => {
    const state = matchRef.current;
    const ownBarracks = state.buildings.filter(
      (b) => b.faction === 'player' && b.kind === 'barracks' && b.hp > 0
    );
    if (ownBarracks.length === 0) return;
    const curIdx = ownBarracks.findIndex((b) => b.id === state.selectedBuildingId);
    const nextIdx = (curIdx + 1) % ownBarracks.length;
    const nextBarracks = ownBarracks[nextIdx];
    state.selectedBuildingId = nextBarracks.id;
    state.selectedUnitIds = [];
    cameraRef.current.x = nextBarracks.x;
    cameraRef.current.y = nextBarracks.y;
    syncHudNow();
  }, [syncHudNow]);

  const handleSelectAllArmy = useCallback(() => {
    const state = matchRef.current;
    state.selectedUnitIds = state.units
      .filter((u) => u.faction === 'player' && !u.isDead)
      .map((u) => u.id);
    setTouchTool('command');
    syncHudNow();
  }, [syncHudNow]);

  const handleDeselectUnits = useCallback(() => {
    const state = matchRef.current;
    if (state.selectedUnitIds.length > 0) {
      state.selectedUnitIds = [];
      syncHudNow();
    }
  }, [syncHudNow]);

  // Diplomacy & Market Callbacks
  const handleSignPact = useCallback(
    (targetFaction: Faction, kind: PactKind, durationMinutes: number) => {
      const state = matchRef.current;
      const res = signDiplomacyPact(state, 'player', targetFaction, kind, durationMinutes);
      if (!res.ok && res.reason) {
        state.lastEventMessage = res.reason;
        state.lastEventCounter += 1;
      }
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleBreakPact = useCallback(
    (targetFaction: Faction) => {
      const state = matchRef.current;
      breakDiplomacyPact(state, 'player', targetFaction);
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleSystemTrade = useCallback(
    (resource: ResourceNodeKind, side: 'buy' | 'sell', quantity: number) => {
      const state = matchRef.current;
      const res = tradeWithSystemMarket(state, 'player', resource, side, quantity);
      if (res.ok) {
        gameAudio.playCoin();
      } else if (res.reason) {
        state.lastEventMessage = res.reason;
        state.lastEventCounter += 1;
      }
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleUpsertAutoTradeRule = useCallback(
    (input: {
      id?: string;
      resource: ResourceNodeKind;
      side: 'sell' | 'buy';
      threshold: number;
      quantity: number;
    }): { ok: boolean; reason?: string } => {
      const state = matchRef.current;
      const res = upsertAutoTradeRule(state, 'player', input);
      if (res.ok) {
        syncHudNow();
      }
      return { ok: res.ok, reason: res.reason };
    },
    [syncHudNow]
  );

  const handleToggleAutoTradeRule = useCallback(
    (ruleId: string) => {
      const state = matchRef.current;
      if (!toggleAutoTradeRule(state, 'player', ruleId)) return;
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleRemoveAutoTradeRule = useCallback(
    (ruleId: string) => {
      const state = matchRef.current;
      if (!removeAutoTradeRule(state, 'player', ruleId)) return;
      syncHudNow();
    },
    [syncHudNow]
  );

  const myResources = matchRef.current.factionResources.player ?? {
    water: hud.water,
    wheat: hud.wheat,
    wood: hud.wood,
    stone: hud.stone,
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden">
      <BattlefieldCanvas
        matchRef={matchRef}
        spritesRef={spritesRef}
        crestsRef={crestsRef}
        lang={lang}
        touchTool={touchTool}
        onHudSync={setHud}
        onPhaseChange={setPhase}
        onTogglePause={handleTogglePause}
        onToggleMute={handleToggleMute}
        onRestart={handleRestart}
        cameraRef={cameraRef}
      />

      {phase === 'title' && (
        <TitleScreen
          lang={lang}
          onChangeLanguage={handleChangeLanguage}
          selectedCrest={selectedCrest}
          muted={muted}
          onSelectCrest={handleSelectCrest}
          onToggleMute={handleToggleMute}
          onStartDemo={handleStartDemo}
        />
      )}

      {(phase === 'playing' || phase === 'paused') && (
        <GameHud
          lang={lang}
          hud={hud}
          resources={myResources}
          sprites={sprites}
          muted={muted}
          touchTool={touchTool}
          onSetTouchTool={setTouchTool}
          onZoomDelta={handleZoomDelta}
          onCenterCamera={handleCenterCamera}
          onSelectBuildMode={handleSelectBuildMode}
          onSelectMissileKind={handleSelectMissileKind}
          onDemolishSelectedBuilding={handleDemolishSelectedBuilding}
          onPlantFlagFromBearer={handlePlantFlagFromBearer}
          onBuildCastleFromBearer={handleBuildCastleFromBearer}
          onTransferToAlliedBase={handleTransferToAlliedBase}
          onSetBatchSize={handleSetBatchSize}
          onTrainUnit={handleTrainUnit}
          onCycleBarracks={handleCycleBarracks}
          onSelectAllArmy={handleSelectAllArmy}
          onDeselectUnits={handleDeselectUnits}
          onOpenDiplomacy={() => setDiplomacyMarketTab('diplomacy')}
          onOpenMarket={() => setDiplomacyMarketTab('market')}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onRestart={handleRestart}
        />
      )}

      {diplomacyMarketTab && (phase === 'playing' || phase === 'paused') && (
        <DiplomacyMarketModal
          lang={lang}
          initialTab={diplomacyMarketTab}
          hud={hud}
          resources={myResources}
          onSignPact={handleSignPact}
          onBreakPact={handleBreakPact}
          onSystemTrade={handleSystemTrade}
          onUpsertAutoTradeRule={handleUpsertAutoTradeRule}
          onToggleAutoTradeRule={handleToggleAutoTradeRule}
          onRemoveAutoTradeRule={handleRemoveAutoTradeRule}
          onTransferToAlliedBase={handleTransferToAlliedBase}
          onClose={() => setDiplomacyMarketTab(null)}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          lang={lang}
          onResume={handleTogglePause}
          onRestart={handleRestart}
          onBackToTitle={handleBackToTitle}
        />
      )}

      {phase === 'gameover' && (
        <GameOverModal
          lang={lang}
          hud={hud}
          onPlayAgain={handleRestart}
          onBackToTitle={handleBackToTitle}
        />
      )}

      <OfflineIndicator />
    </main>
  );
}

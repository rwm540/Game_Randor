import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BattlefieldCanvas,
  HudSnapshot,
  buildHudSnapshot,
} from './components/BattlefieldCanvas';
import { GameHud } from './components/GameHud';
import { GameOverModal, PauseModal, WalletModal } from './components/Modals';
import { OfflineIndicator } from './components/OfflineIndicator';
import { TitleScreen } from './components/TitleScreen';
import { gameAudio } from './game/audio';
import { DEFAULT_CREST_ID, isValidCrestId } from './game/crests';
import { COIN_SUPPLY_PACKS } from './game/economy';
import {
  WORLD_HEIGHT,
  WORLD_WIDTH,
  clampEnemyCount,
  createInitialMatchState,
  deployCoinSupplyDrop,
  getFactionLayout,
  queueUnitTraining,
  rollRandomLiveEnemyCount,
} from './game/rtsEngine';
import { CrestAtlas, SpriteAtlas, loadCrestAtlas, loadSpriteAtlas } from './game/sprites';
import { generateRandomMapSeed } from './game/terrain';
import {
  BuildingKind,
  CoinMarketState,
  CrestId,
  DifficultyLevel,
  GameMode,
  GamePhase,
  RtsMatchState,
  UnitKind,
  WalletProfile,
} from './game/types';
import { PolygonConfigInfo } from './utils/polygon';
import {
  connectAndRegisterWallet,
  createInitialMarketState,
  creditLiveBattleEarnings,
  fetchAuthenticatedWalletSession,
  fetchCoinMarket,
  fetchPolygonLiveConfig,
  logoutWalletSession,
  payPolygonLiveEntryWithWallet,
  purchaseWalletCoins,
  spendCoinsForSupply,
  syncPlayerResourcesToServer,
  updateWalletCrest,
  verifyPolygonLiveEntryTx,
} from './utils/wallet';

function hasAutostartParam(): boolean {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).get('autostart') === '1';
}

export default function App() {
  const initialAutostart = hasAutostartParam();
  const initialPhase: GamePhase = initialAutostart ? 'playing' : 'title';

  const matchRef = useRef<RtsMatchState>(
    createInitialMatchState(initialPhase, 'demo', 'فرمانده', 3, {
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

  const [gameMode, setGameMode] = useState<GameMode>('demo');
  const [demoName, setDemoName] = useState<string>('فرمانده دمو');
  const [demoEnemyCount, setDemoEnemyCount] = useState<number>(3);
  const [selectedCrest, setSelectedCrest] = useState<CrestId>(DEFAULT_CREST_ID);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('hard');
  const [touchTool, setTouchTool] = useState<'command' | 'pan'>('command');
  const [phase, setPhase] = useState<GamePhase>(initialPhase);
  const [hud, setHud] = useState<HudSnapshot>(() => buildHudSnapshot(matchRef.current));
  const [sprites, setSprites] = useState<SpriteAtlas>({});
  const [wallet, setWallet] = useState<WalletProfile | null>(null);
  const [market, setMarket] = useState<CoinMarketState>(() => createInitialMarketState(1));
  const [polygonConfig, setPolygonConfig] = useState<PolygonConfigInfo>({
    polygonChainId: 137,
    polygonChainHex: '0x89',
    networkName: 'Polygon Mainnet',
    treasuryAddress: '',
    usdcContract: '0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359',
    entryFeeUsd: 5.0,
  });
  const [muted, setMuted] = useState<boolean>(false);
  const [walletModalOpen, setWalletModalOpen] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    fetchPolygonLiveConfig().then((cfg) => {
      if (active) setPolygonConfig(cfg);
    });
    fetchAuthenticatedWalletSession().then((session) => {
      if (!active || !session) return;
      setWallet(session.profile);
      if (session.profile.selectedCrest && isValidCrestId(session.profile.selectedCrest)) {
        setSelectedCrest(session.profile.selectedCrest);
      }
      if (session.resources) {
        matchRef.current.factionResources.player = {
          water: session.resources.water,
          wheat: session.resources.wheat,
          wood: session.resources.wood,
          stone: session.resources.stone,
        };
        setHud(buildHudSnapshot(matchRef.current));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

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

  useEffect(() => {
    let tick = 1;
    let mounted = true;
    const refresh = async () => {
      tick += 1;
      const next = await fetchCoinMarket(market, tick);
      if (mounted) setMarket(next);
    };
    refresh();
    const timer = window.setInterval(refresh, 4500);
    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, []);

  const syncHudNow = useCallback(() => {
    setHud(buildHudSnapshot(matchRef.current));
  }, []);

  const handleSelectCrest = useCallback(
    (crestId: CrestId) => {
      setSelectedCrest(crestId);
      if (wallet) {
        void updateWalletCrest(crestId).then((updated) => {
          if (updated) setWallet(updated);
        });
      }
    },
    [wallet]
  );

  const startWithMode = useCallback(
    (mode: GameMode, overrideDemoName?: string, overrideEnemyCount?: number) => {
      const activeEl = document.activeElement as HTMLElement | null;
      activeEl?.blur();
      const playerLabel = overrideDemoName ?? demoName;
      const enemies =
        mode === 'live'
          ? rollRandomLiveEnemyCount()
          : clampEnemyCount(overrideEnemyCount ?? demoEnemyCount, 1, 12);
      setGameMode(mode);
      const freshSeed = generateRandomMapSeed();
      const nextState = createInitialMatchState('playing', mode, playerLabel, enemies, {
        crestId: selectedCrest,
        mapSeed: freshSeed,
        difficulty,
      });
      matchRef.current = nextState;
      const pLayout = getFactionLayout(nextState, 'player');
      const isNarrow = typeof window !== 'undefined' && window.innerWidth < 640;
      cameraRef.current.zoom = isNarrow ? 0.48 : 0.66;
      cameraRef.current.x = pLayout.castleX + pLayout.dirX * 260;
      cameraRef.current.y = pLayout.castleY + pLayout.dirY * 140;
      document.body.dataset.state = 'playing';
      setPhase('playing');
      syncHudNow();
    },
    [demoName, demoEnemyCount, selectedCrest, difficulty, syncHudNow]
  );

  const handleStartDemo = useCallback(
    (username: string, enemyCount: number) => {
      const clean = username.trim() || 'فرمانده دمو';
      const clampedEnemies = clampEnemyCount(enemyCount, 1, 12);
      setDemoName(clean);
      setDemoEnemyCount(clampedEnemies);
      startWithMode('demo', clean, clampedEnemies);
    },
    [startWithMode]
  );

  const handleStartLive = useCallback(() => {
    if (!wallet?.liveEntryPaid) return;
    startWithMode('live');
  }, [wallet, startWithMode]);

  const handleRestart = useCallback(() => {
    startWithMode(gameMode);
  }, [gameMode, startWithMode]);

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
    matchRef.current = createInitialMatchState('title', gameMode, demoName, demoEnemyCount, {
      crestId: selectedCrest,
      mapSeed: generateRandomMapSeed(),
      difficulty,
    });
    cameraRef.current.zoom = -1;
    document.body.dataset.state = 'title';
    setPhase('title');
    setWalletModalOpen(false);
    syncHudNow();
  }, [gameMode, demoName, demoEnemyCount, selectedCrest, difficulty, syncHudNow]);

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

  const flushLiveEarnings = useCallback(async () => {
    if (gameMode !== 'live' || !wallet?.liveEntryPaid) return;
    const pending = Math.floor(matchRef.current.pendingLiveCoinsToCredit);
    if (pending <= 0) return;
    matchRef.current.pendingLiveCoinsToCredit -= pending;
    const updated = await creditLiveBattleEarnings(pending);
    if (updated) {
      setWallet(updated);
      gameAudio.playCoin();
    } else {
      matchRef.current.pendingLiveCoinsToCredit += pending;
    }
  }, [gameMode, wallet?.liveEntryPaid]);

  useEffect(() => {
    if (gameMode !== 'live' || !wallet || (phase !== 'playing' && phase !== 'gameover')) return;

    if (phase === 'gameover') {
      void flushLiveEarnings();
      const s = matchRef.current;
      const pRes = s.factionResources.player;
      void syncPlayerResourcesToServer({
        water: Math.round(pRes.water),
        wheat: Math.round(pRes.wheat),
        wood: Math.round(pRes.wood),
        stone: Math.round(pRes.stone),
        popCap: s.factionPopCap.player,
        elapsedSeconds: Math.round(s.stats.elapsedSeconds),
        unitsTrained: s.stats.unitsTrained,
        enemyUnitsDefeated: s.stats.enemyUnitsDefeated,
        buildingsConstructed: s.stats.buildingsConstructed,
        outcome: s.outcome,
        mapSeed: s.terrainSeed,
        difficulty: s.difficulty,
        enemyCount: s.stats.enemyCount,
      });
      return;
    }

    const earnTimer = window.setInterval(() => {
      void flushLiveEarnings();
    }, 2200);

    const syncTimer = window.setInterval(() => {
      const s = matchRef.current;
      const pRes = s.factionResources.player;
      void syncPlayerResourcesToServer({
        water: Math.round(pRes.water),
        wheat: Math.round(pRes.wheat),
        wood: Math.round(pRes.wood),
        stone: Math.round(pRes.stone),
        popCap: s.factionPopCap.player,
        elapsedSeconds: Math.round(s.stats.elapsedSeconds),
        unitsTrained: s.stats.unitsTrained,
        enemyUnitsDefeated: s.stats.enemyUnitsDefeated,
        buildingsConstructed: s.stats.buildingsConstructed,
        outcome: s.outcome,
        mapSeed: s.terrainSeed,
        difficulty: s.difficulty,
        enemyCount: s.stats.enemyCount,
      });
    }, 6000);

    return () => {
      window.clearInterval(earnTimer);
      window.clearInterval(syncTimer);
    };
  }, [gameMode, wallet, phase, flushLiveEarnings]);

  const handleConnectWallet = useCallback(
    async (
      username: string,
      providerChoice: 'metamask' | 'trustwallet' = 'metamask',
      manualAddress?: string
    ) => {
      const connected = await connectAndRegisterWallet(
        username,
        providerChoice,
        manualAddress,
        selectedCrest
      );
      setWallet(connected.profile);
      if (connected.resources && matchRef.current.phase === 'title') {
        matchRef.current.factionResources.player = {
          water: connected.resources.water,
          wheat: connected.resources.wheat,
          wood: connected.resources.wood,
          stone: connected.resources.stone,
        };
        syncHudNow();
      }
      gameAudio.playCoin();
    },
    [selectedCrest, syncHudNow]
  );

  const handleDisconnectWallet = useCallback(async () => {
    await logoutWalletSession();
    setWallet(null);
  }, []);

  const handlePayPolygonWithExtension = useCallback(async () => {
    if (!wallet) throw new Error('ابتدا کیف پول را متصل کنید.');
    const res = await payPolygonLiveEntryWithWallet(wallet, polygonConfig);
    setWallet(res.profile);
    gameAudio.playCoin();
  }, [wallet, polygonConfig]);

  const handleVerifyPolygonTxHash = useCallback(async (txHash: string) => {
    const res = await verifyPolygonLiveEntryTx(txHash);
    setWallet(res.profile);
    gameAudio.playCoin();
  }, []);

  const handleBuyCoins = useCallback(
    async (amount: number) => {
      if (!wallet) return;
      const updated = await purchaseWalletCoins(amount, market.currentPriceUsd);
      setWallet(updated);
      gameAudio.playCoin();
    },
    [wallet, market.currentPriceUsd]
  );

  const handleSelectBuildMode = useCallback(
    (kind: BuildingKind | null) => {
      matchRef.current.activeBuildMode = kind;
      if (kind) setTouchTool('command');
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
      const res = queueUnitTraining(state, kind, 'player', state.deployBatchSize);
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

  const handleSelectAllArmy = useCallback(() => {
    const state = matchRef.current;
    state.selectedUnitIds = state.units
      .filter((u) => u.faction === 'player' && !u.isDead)
      .map((u) => u.id);
    setTouchTool('command');
    syncHudNow();
  }, [syncHudNow]);

  const handleSpendCoinPack = useCallback(
    async (packId: 'rations' | 'materials' | 'tank_squad') => {
      const pack = COIN_SUPPLY_PACKS.find((p) => p.id === packId);
      if (!pack) return;
      if (!wallet) {
        setWalletModalOpen(true);
        matchRef.current.lastEventMessage = 'ابتدا کیف پول خود را متصل کنید تا از کوین استفاده کنید.';
        syncHudNow();
        return;
      }
      const res = await spendCoinsForSupply(pack.coinCost);
      if (!res.ok || !res.profile) {
        setWalletModalOpen(true);
        matchRef.current.lastEventMessage = res.error || 'موجودی کوین کافی نیست! از فروشگاه کیف پول کوین بخرید.';
        syncHudNow();
        return;
      }
      setWallet(res.profile);
      deployCoinSupplyDrop(matchRef.current, packId, pack.coinCost);
      gameAudio.playCoin();
      syncHudNow();
    },
    [wallet, syncHudNow]
  );

  return (
    <main className="relative w-screen h-screen overflow-hidden">
      <BattlefieldCanvas
        matchRef={matchRef}
        spritesRef={spritesRef}
        crestsRef={crestsRef}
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
          wallet={wallet}
          market={market}
          polygonConfig={polygonConfig}
          selectedCrest={selectedCrest}
          difficulty={difficulty}
          onSelectCrest={handleSelectCrest}
          onSelectDifficulty={setDifficulty}
          onConnectWallet={handleConnectWallet}
          onDisconnectWallet={handleDisconnectWallet}
          onPayPolygonWithExtension={handlePayPolygonWithExtension}
          onVerifyPolygonTxHash={handleVerifyPolygonTxHash}
          onBuyCoins={handleBuyCoins}
          onStartDemo={handleStartDemo}
          onStartLive={handleStartLive}
        />
      )}

      {(phase === 'playing' || phase === 'paused') && (
        <GameHud
          hud={hud}
          resources={matchRef.current.factionResources.player}
          wallet={wallet}
          sprites={sprites}
          muted={muted}
          touchTool={touchTool}
          onSetTouchTool={setTouchTool}
          onZoomDelta={handleZoomDelta}
          onCenterCamera={handleCenterCamera}
          onSelectBuildMode={handleSelectBuildMode}
          onSetBatchSize={handleSetBatchSize}
          onTrainUnit={handleTrainUnit}
          onSelectAllArmy={handleSelectAllArmy}
          onSpendCoinPack={handleSpendCoinPack}
          onOpenWalletModal={() => setWalletModalOpen(true)}
          onToggleMute={handleToggleMute}
          onTogglePause={handleTogglePause}
          onRestart={handleRestart}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          onResume={handleTogglePause}
          onRestart={handleRestart}
          onBackToTitle={handleBackToTitle}
        />
      )}

      {phase === 'gameover' && (
        <GameOverModal
          hud={hud}
          onPlayAgain={handleRestart}
          onBackToTitle={handleBackToTitle}
        />
      )}

      {walletModalOpen && gameMode === 'live' && (
        <WalletModal
          wallet={wallet}
          market={market}
          onConnectWallet={handleConnectWallet}
          onBuyCoins={handleBuyCoins}
          onClose={() => setWalletModalOpen(false)}
        />
      )}

      <OfflineIndicator />
    </main>
  );
}

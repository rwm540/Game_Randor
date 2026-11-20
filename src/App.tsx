import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BattlefieldCanvas,
  HudSnapshot,
  buildHudSnapshot,
} from './components/BattlefieldCanvas';
import { DiplomacyMarketModal } from './components/DiplomacyMarketModal';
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
  breakDiplomacyPact,
  clampEnemyCount,
  createInitialMatchState,
  demolishBuilding,
  deployCoinSupplyDrop,
  getFactionLayout,
  queueUnitTraining,
  removeAutoTradeRule,
  rollRandomLiveEnemyCount,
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
  CoinMarketState,
  CrestId,
  DifficultyLevel,
  Faction,
  GameMode,
  GamePhase,
  LanguageCode,
  MarketListing,
  MissileKind,
  MultiplayerRoomSummary,
  PactKind,
  ResourceNodeKind,
  RtsMatchState,
  UnitKind,
  WalletProfile,
} from './game/types';
import {
  DEFAULT_LANGUAGE,
  getLanguageDir,
  isValidLanguage,
} from './i18n/translations';
import {
  RandorMultiplayerClient,
  applyServerSnapshotToState,
  buildMatchStateFromInit,
  buyP2PListing,
  cancelP2PListing,
  createP2PListing,
  fetchOpenMultiplayerRooms,
  fetchP2PListings,
} from './utils/multiplayer';
import { PolygonConfigInfo } from './utils/polygon';
import {
  connectAndRegisterWallet,
  createInitialMarketState,
  creditLiveBattleEarnings,
  fetchAuthenticatedWalletSession,
  fetchCoinMarket,
  fetchPolygonLiveConfig,
  logoutWalletSession,
  payPolygonLiveDepositWithWallet,
  purchaseWalletCoins,
  spendCoinsForSupply,
  syncPlayerResourcesToServer,
  updateWalletCrest,
  updateWalletLanguage,
  verifyPolygonLiveDepositTx,
} from './utils/wallet';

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

  const mpClientRef = useRef<RandorMultiplayerClient | null>(null);
  const mpClientIdRef = useRef<string | null>(null);

  const [gameMode, setGameMode] = useState<GameMode>('demo');
  const [demoName, setDemoName] = useState<string>('Commander');
  const [demoEnemyCount, setDemoEnemyCount] = useState<number>(3);
  const [selectedCrest, setSelectedCrest] = useState<CrestId>(DEFAULT_CREST_ID);
  const difficulty: DifficultyLevel = 'hard';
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
    minDepositUsd: 1,
    maxDepositUsd: 1000,
  });
  const [muted, setMuted] = useState<boolean>(false);
  const [walletModalOpen, setWalletModalOpen] = useState<boolean>(false);
  const [diplomacyMarketTab, setDiplomacyMarketTab] = useState<'diplomacy' | 'market' | null>(null);
  const [openRooms, setOpenRooms] = useState<MultiplayerRoomSummary[]>([]);
  const [currentRoom, setCurrentRoom] = useState<MultiplayerRoomSummary | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);
  const [p2pListings, setP2pListings] = useState<MarketListing[]>([]);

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

  const handleChangeLanguage = useCallback(
    (nextLang: LanguageCode) => {
      setLang(nextLang);
      if (wallet) {
        void updateWalletLanguage(nextLang).then((updated) => {
          if (updated) setWallet(updated);
        });
      }
    },
    [wallet]
  );

  useEffect(() => {
    let active = true;
    fetchPolygonLiveConfig().then((cfg) => {
      if (active) setPolygonConfig(cfg);
    });
    fetchOpenMultiplayerRooms().then((rms) => {
      if (active) setOpenRooms(rms);
    });
    fetchP2PListings().then((lst) => {
      if (active) setP2pListings(lst);
    });
    fetchAuthenticatedWalletSession().then((session) => {
      if (!active || !session) return;
      setWallet(session.profile);
      if (session.profile.preferredLanguage && isValidLanguage(session.profile.preferredLanguage)) {
        setLang(session.profile.preferredLanguage);
      }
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

  // WebSocket Multiplayer + Real-Time P2P Market Connection
  useEffect(() => {
    const client = new RandorMultiplayerClient();
    mpClientRef.current = client;
    client.connect();

    const unsub = client.subscribe((msg) => {
      if (msg.type === 'welcome') {
        mpClientIdRef.current = msg.clientId;
      } else if (msg.type === 'rooms:list') {
        setOpenRooms(msg.rooms);
      } else if (msg.type === 'room:joined') {
        mpClientIdRef.current = msg.clientId;
        setCurrentRoom(msg.room);
        setMpError(null);
      } else if (msg.type === 'room:updated') {
        setCurrentRoom(msg.room);
      } else if (msg.type === 'room:left') {
        setCurrentRoom(null);
      } else if (msg.type === 'market:listings') {
        setP2pListings(msg.listings);
      } else if (msg.type === 'error') {
        setMpError(msg.message);
      } else if (msg.type === 'room:started') {
        const localUser =
          msg.init.factionNames[msg.init.assignedFaction] ||
          demoName ||
          wallet?.username ||
          'Commander';
        const nextState = buildMatchStateFromInit(msg.init, msg.snapshot, localUser);
        matchRef.current = nextState;
        setGameMode(msg.init.mode);
        const pLayout = getFactionLayout(nextState, nextState.controlledFaction);
        const isNarrow = typeof window !== 'undefined' && window.innerWidth < 640;
        cameraRef.current.zoom = isNarrow ? 0.48 : 0.66;
        cameraRef.current.x = pLayout.castleX + pLayout.dirX * 260;
        cameraRef.current.y = pLayout.castleY + pLayout.dirY * 140;
        document.body.dataset.state = 'playing';
        gameAudio.syncMenuMusic('playing');
        setPhase('playing');
        setMpError(null);
        setHud(buildHudSnapshot(nextState));
      } else if (msg.type === 'room:state') {
        if (matchRef.current.roomCode === msg.snapshot.roomCode) {
          const updated = applyServerSnapshotToState(matchRef.current, msg.snapshot);
          matchRef.current = updated;
          if (updated.phase === 'gameover') {
            document.body.dataset.state = 'gameover';
            setPhase('gameover');
          }
          setHud(buildHudSnapshot(updated));
        }
      }
    });

    return () => {
      unsub();
      client.disconnect();
    };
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
        initialLiveDollars: mode === 'live' ? wallet?.gameDollars : undefined,
      });
      matchRef.current = nextState;
      const pLayout = getFactionLayout(nextState, nextState.controlledFaction);
      const isNarrow = typeof window !== 'undefined' && window.innerWidth < 640;
      cameraRef.current.zoom = isNarrow ? 0.48 : 0.66;
      cameraRef.current.x = pLayout.castleX + pLayout.dirX * 260;
      cameraRef.current.y = pLayout.castleY + pLayout.dirY * 140;
      document.body.dataset.state = 'playing';
      gameAudio.syncMenuMusic('playing');
      setPhase('playing');
      setDiplomacyMarketTab(null);
      syncHudNow();
    },
    [demoName, demoEnemyCount, selectedCrest, difficulty, wallet?.gameDollars, syncHudNow]
  );

  const handleStartDemo = useCallback(
    (username: string, enemyCount: number) => {
      const clean = username.trim() || 'Commander';
      const clampedEnemies = clampEnemyCount(enemyCount, 1, 12);
      setDemoName(clean);
      setDemoEnemyCount(clampedEnemies);
      startWithMode('demo', clean, clampedEnemies);
    },
    [startWithMode]
  );

  const handleStartLive = useCallback(() => {
    if (!wallet?.liveEntryPaid) return;
    startWithMode('live', wallet.username);
  }, [wallet, startWithMode]);

  const handleRestart = useCallback(() => {
    if (matchRef.current.roomCode) {
      mpClientRef.current?.send({ type: 'room:start' });
      return;
    }
    startWithMode(gameMode);
  }, [gameMode, startWithMode]);

  const handleTogglePause = useCallback(() => {
    const state = matchRef.current;
    if (state.roomCode) {
      // Multiplayer stays live on server; only open/close local menu overlay
      setPhase((prev) => (prev === 'paused' ? 'playing' : 'paused'));
      return;
    }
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
    if (matchRef.current.roomCode) {
      mpClientRef.current?.send({ type: 'room:leave' });
      setCurrentRoom(null);
    }
    matchRef.current = createInitialMatchState('title', gameMode, demoName, demoEnemyCount, {
      crestId: selectedCrest,
      mapSeed: generateRandomMapSeed(),
      difficulty,
    });
    cameraRef.current.zoom = -1;
    document.body.dataset.state = 'title';
    setPhase('title');
    setWalletModalOpen(false);
    setDiplomacyMarketTab(null);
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
    const myFaction = s.controlledFaction || 'player';
    const pLayout = getFactionLayout(s, myFaction);
    const castle = s.buildings.find((b) => b.faction === myFaction && b.kind === 'castle');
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
      const myFac = s.controlledFaction || 'player';
      const pRes = s.factionResources[myFac];
      void syncPlayerResourcesToServer({
        water: Math.round(pRes.water),
        wheat: Math.round(pRes.wheat),
        wood: Math.round(pRes.wood),
        stone: Math.round(pRes.stone),
        popCap: s.factionPopCap[myFac],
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
      const myFac = s.controlledFaction || 'player';
      const pRes = s.factionResources[myFac];
      void syncPlayerResourcesToServer({
        water: Math.round(pRes.water),
        wheat: Math.round(pRes.wheat),
        wood: Math.round(pRes.wood),
        stone: Math.round(pRes.stone),
        popCap: s.factionPopCap[myFac],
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
        selectedCrest,
        lang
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
    [selectedCrest, lang, syncHudNow]
  );

  const handleDisconnectWallet = useCallback(async () => {
    await logoutWalletSession();
    setWallet(null);
  }, []);

  const handlePayPolygonWithExtension = useCallback(
    async (depositUsd: number) => {
      if (!wallet) throw new Error('Connect wallet first.');
      const res = await payPolygonLiveDepositWithWallet(wallet, polygonConfig, depositUsd);
      setWallet(res.profile);
      gameAudio.playCoin();
    },
    [wallet, polygonConfig]
  );

  const handleVerifyPolygonTxHash = useCallback(async (txHash: string, depositUsd: number) => {
    const res = await verifyPolygonLiveDepositTx(txHash, depositUsd);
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
    if (state.roomCode) {
      mpClientRef.current?.send({
        type: 'cmd:demolish',
        buildingId: state.selectedBuildingId,
      });
      return;
    }
    const res = demolishBuilding(state, state.selectedBuildingId, state.controlledFaction);
    if (res.ok) {
      gameAudio.playBuild();
    } else if (res.reason) {
      state.lastEventMessage = res.reason;
      state.lastEventCounter += 1;
    }
    syncHudNow();
  }, [syncHudNow]);

  const handleTransferToAlliedBase = useCallback(
    (targetBuildingId: string) => {
      const state = matchRef.current;
      if (state.selectedUnitIds.length === 0) return;
      if (state.roomCode) {
        mpClientRef.current?.send({
          type: 'cmd:transfer',
          unitIds: [...state.selectedUnitIds],
          targetBuildingId,
        });
        return;
      }
      const res = transferUnitsToAlliedBase(
        state,
        state.selectedUnitIds,
        targetBuildingId,
        state.controlledFaction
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
      const myFac = state.controlledFaction || 'player';
      const selectedBarracks = state.selectedBuildingId
        ? state.buildings.find(
            (b) =>
              b.id === state.selectedBuildingId &&
              b.faction === myFac &&
              b.kind === 'barracks' &&
              b.hp > 0
          )
        : undefined;
      const targetBarracksId = selectedBarracks?.id ?? null;

      if (state.roomCode) {
        mpClientRef.current?.send({
          type: 'cmd:train',
          kind,
          count: state.deployBatchSize,
          barracksId: targetBarracksId,
        });
        gameAudio.playBuild();
        return;
      }
      const res = queueUnitTraining(state, kind, myFac, state.deployBatchSize, targetBarracksId);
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
    const myFac = state.controlledFaction || 'player';
    const ownBarracks = state.buildings.filter(
      (b) => b.faction === myFac && b.kind === 'barracks' && b.hp > 0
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
    const myFac = state.controlledFaction || 'player';
    state.selectedUnitIds = state.units
      .filter((u) => u.faction === myFac && !u.isDead)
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

  const handleSpendCoinPack = useCallback(
    async (packId: 'rations' | 'materials' | 'tank_squad') => {
      const pack = COIN_SUPPLY_PACKS.find((p) => p.id === packId);
      if (!pack) return;
      if (!wallet) {
        setWalletModalOpen(true);
        syncHudNow();
        return;
      }
      const res = await spendCoinsForSupply(pack.coinCost);
      if (!res.ok || !res.profile) {
        setWalletModalOpen(true);
        syncHudNow();
        return;
      }
      setWallet(res.profile);
      deployCoinSupplyDrop(matchRef.current, packId, pack.coinCost, matchRef.current.controlledFaction);
      gameAudio.playCoin();
      syncHudNow();
    },
    [wallet, syncHudNow]
  );

  // Multiplayer Lobby Callbacks
  const handleCreateMultiplayerRoom = useCallback(
    (username: string, mode: GameMode, enemyCount: number) => {
      setMpError(null);
      setDemoName(username);
      mpClientRef.current?.connect();
      mpClientRef.current?.send({
        type: 'room:create',
        username,
        crestId: selectedCrest,
        mode,
        difficulty,
        enemyCount,
        walletAddress: wallet?.walletAddress ?? null,
        initialLiveDollars: mode === 'live' ? wallet?.gameDollars : undefined,
      });
    },
    [selectedCrest, difficulty, wallet]
  );

  const handleJoinMultiplayerRoom = useCallback(
    (roomCode: string, username: string) => {
      setMpError(null);
      setDemoName(username);
      mpClientRef.current?.connect();
      mpClientRef.current?.send({
        type: 'room:join',
        roomCode,
        username,
        crestId: selectedCrest,
        walletAddress: wallet?.walletAddress ?? null,
        initialLiveDollars: wallet?.gameDollars,
      });
    },
    [selectedCrest, wallet]
  );

  const handleLeaveMultiplayerRoom = useCallback(() => {
    mpClientRef.current?.send({ type: 'room:leave' });
    setCurrentRoom(null);
  }, []);

  const handleStartMultiplayerRoom = useCallback(() => {
    mpClientRef.current?.send({ type: 'room:start' });
  }, []);

  // Diplomacy & Market Callbacks
  const handleSignPact = useCallback(
    (targetFaction: Faction, kind: PactKind, durationMinutes: number) => {
      const state = matchRef.current;
      if (state.roomCode) {
        mpClientRef.current?.send({
          type: 'cmd:diplomacy_sign',
          targetFaction,
          kind,
          durationMinutes,
        });
        return;
      }
      const res = signDiplomacyPact(state, state.controlledFaction, targetFaction, kind, durationMinutes);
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
      if (state.roomCode) {
        mpClientRef.current?.send({ type: 'cmd:diplomacy_break', targetFaction });
        return;
      }
      breakDiplomacyPact(state, state.controlledFaction, targetFaction);
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleSystemTrade = useCallback(
    (resource: ResourceNodeKind, side: 'buy' | 'sell', quantity: number) => {
      const state = matchRef.current;
      if (state.roomCode) {
        mpClientRef.current?.send({ type: 'cmd:system_trade', resource, side, quantity });
        return;
      }
      const res = tradeWithSystemMarket(state, state.controlledFaction, resource, side, quantity);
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
      const myFac = state.controlledFaction || 'player';
      const res = upsertAutoTradeRule(state, myFac, input);
      if (res.ok) {
        if (state.roomCode) {
          mpClientRef.current?.send({
            type: 'cmd:set_auto_trade',
            rules: state.factionAutoTradeRules?.[myFac] ?? [],
          });
        }
        syncHudNow();
      }
      return { ok: res.ok, reason: res.reason };
    },
    [syncHudNow]
  );

  const handleToggleAutoTradeRule = useCallback(
    (ruleId: string) => {
      const state = matchRef.current;
      const myFac = state.controlledFaction || 'player';
      if (!toggleAutoTradeRule(state, myFac, ruleId)) return;
      if (state.roomCode) {
        mpClientRef.current?.send({
          type: 'cmd:set_auto_trade',
          rules: state.factionAutoTradeRules?.[myFac] ?? [],
        });
      }
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleRemoveAutoTradeRule = useCallback(
    (ruleId: string) => {
      const state = matchRef.current;
      const myFac = state.controlledFaction || 'player';
      if (!removeAutoTradeRule(state, myFac, ruleId)) return;
      if (state.roomCode) {
        mpClientRef.current?.send({
          type: 'cmd:set_auto_trade',
          rules: state.factionAutoTradeRules?.[myFac] ?? [],
        });
      }
      syncHudNow();
    },
    [syncHudNow]
  );

  const handleCreateP2PListing = useCallback(
    async (resource: ResourceNodeKind, quantity: number, priceDollars: number) => {
      const state = matchRef.current;
      const myFac = state.controlledFaction || 'player';
      if (!state.roomCode) {
        if (state.factionResources[myFac][resource] < quantity) {
          return { ok: false, error: 'Not enough resources.' };
        }
      }
      const res = await createP2PListing({
        sellerName: hud.demoPlayerName || demoName,
        sellerFaction: myFac,
        roomCode: state.roomCode,
        resource,
        quantity,
        priceDollars,
        mode: state.mode,
        clientId: mpClientIdRef.current,
      });
      if (res.ok && !state.roomCode) {
        state.factionResources[myFac][resource] -= quantity;
        syncHudNow();
      }
      return res;
    },
    [hud.demoPlayerName, demoName, syncHudNow]
  );

  const handleBuyP2PListing = useCallback(
    async (listing: MarketListing) => {
      const state = matchRef.current;
      const myFac = state.controlledFaction || 'player';
      if (!state.roomCode) {
        if ((state.factionDollars[myFac] ?? 0) < listing.priceDollars) {
          return { ok: false, error: 'Insufficient Game $.' };
        }
      }
      const res = await buyP2PListing({
        listingId: listing.id,
        buyerName: hud.demoPlayerName || demoName,
        buyerFaction: myFac,
        roomCode: state.roomCode,
        clientId: mpClientIdRef.current,
      });
      if (res.ok && !state.roomCode) {
        state.factionDollars[myFac] =
          Math.round(((state.factionDollars[myFac] ?? 0) - listing.priceDollars) * 100) / 100;
        state.factionResources[myFac][listing.resource] += listing.quantity;
        gameAudio.playCoin();
        syncHudNow();
      }
      return res;
    },
    [hud.demoPlayerName, demoName, syncHudNow]
  );

  const handleCancelP2PListing = useCallback(
    async (listingId: string) => {
      const state = matchRef.current;
      const myFac = state.controlledFaction || 'player';
      const existing = p2pListings.find((l) => l.id === listingId);
      const ok = await cancelP2PListing(listingId);
      if (ok && existing && !state.roomCode) {
        state.factionResources[myFac][existing.resource] += existing.quantity;
        syncHudNow();
      }
    },
    [p2pListings, syncHudNow]
  );

  const myFaction = hud.controlledFaction || 'player';
  const myResources = matchRef.current.factionResources[myFaction] ?? {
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
        onPlaceBuildingCmd={(kind, x, y, angle, prevSegmentId) => {
          mpClientRef.current?.send({ type: 'cmd:build', kind, x, y, angle, prevSegmentId });
        }}
        onMoveUnitsCmd={(unitIds, x, y) => {
          mpClientRef.current?.send({ type: 'cmd:move', unitIds, x, y });
        }}
        onSetRallyCmd={(buildingId, x, y) => {
          mpClientRef.current?.send({ type: 'cmd:rally', buildingId, x, y });
        }}
        onDemolishBuildingCmd={(buildingId) => {
          mpClientRef.current?.send({ type: 'cmd:demolish', buildingId });
        }}
        onLaunchMissileCmd={(kind, x, y) => {
          mpClientRef.current?.send({ type: 'cmd:missile', kind, x, y });
        }}
        onPlaceMissileCmd={(kind, x, y) => {
          mpClientRef.current?.send({ type: 'cmd:place_missile', kind, x, y });
        }}
        onFireMissileCmd={(padId, x, y) => {
          mpClientRef.current?.send({ type: 'cmd:fire_missile', padId, x, y });
        }}
        onTransferUnitsCmd={(unitIds, targetBuildingId) => {
          mpClientRef.current?.send({ type: 'cmd:transfer', unitIds, targetBuildingId });
        }}
        cameraRef={cameraRef}
      />

      {phase === 'title' && (
        <TitleScreen
          lang={lang}
          onChangeLanguage={handleChangeLanguage}
          wallet={wallet}
          market={market}
          polygonConfig={polygonConfig}
          selectedCrest={selectedCrest}
          muted={muted}
          openRooms={openRooms}
          currentRoom={currentRoom}
          mpError={mpError}
          onSelectCrest={handleSelectCrest}
          onToggleMute={handleToggleMute}
          onConnectWallet={handleConnectWallet}
          onDisconnectWallet={handleDisconnectWallet}
          onPayPolygonWithExtension={handlePayPolygonWithExtension}
          onVerifyPolygonTxHash={handleVerifyPolygonTxHash}
          onBuyCoins={handleBuyCoins}
          onStartDemo={handleStartDemo}
          onStartLive={handleStartLive}
          onCreateMultiplayerRoom={handleCreateMultiplayerRoom}
          onJoinMultiplayerRoom={handleJoinMultiplayerRoom}
          onLeaveMultiplayerRoom={handleLeaveMultiplayerRoom}
          onStartMultiplayerRoom={handleStartMultiplayerRoom}
        />
      )}

      {(phase === 'playing' || phase === 'paused') && (
        <GameHud
          lang={lang}
          hud={hud}
          resources={myResources}
          wallet={wallet}
          sprites={sprites}
          muted={muted}
          touchTool={touchTool}
          onSetTouchTool={setTouchTool}
          onZoomDelta={handleZoomDelta}
          onCenterCamera={handleCenterCamera}
          onSelectBuildMode={handleSelectBuildMode}
          onSelectMissileKind={handleSelectMissileKind}
          onDemolishSelectedBuilding={handleDemolishSelectedBuilding}
          onTransferToAlliedBase={handleTransferToAlliedBase}
          onSetBatchSize={handleSetBatchSize}
          onTrainUnit={handleTrainUnit}
          onCycleBarracks={handleCycleBarracks}
          onSelectAllArmy={handleSelectAllArmy}
          onDeselectUnits={handleDeselectUnits}
          onSpendCoinPack={handleSpendCoinPack}
          onOpenWalletModal={() => setWalletModalOpen(true)}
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
          p2pListings={p2pListings}
          onSignPact={handleSignPact}
          onBreakPact={handleBreakPact}
          onSystemTrade={handleSystemTrade}
          onUpsertAutoTradeRule={handleUpsertAutoTradeRule}
          onToggleAutoTradeRule={handleToggleAutoTradeRule}
          onRemoveAutoTradeRule={handleRemoveAutoTradeRule}
          onCreateP2PListing={handleCreateP2PListing}
          onBuyP2PListing={handleBuyP2PListing}
          onCancelP2PListing={handleCancelP2PListing}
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

      {walletModalOpen && gameMode === 'live' && (
        <WalletModal
          lang={lang}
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

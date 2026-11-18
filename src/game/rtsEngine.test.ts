import test from 'node:test';
import assert from 'node:assert/strict';
import { CREST_OPTIONS } from './crests';
import {
  BREATHING_PHASE_SECONDS,
  MAX_ENEMIES,
  MIN_LIVE_ENEMIES,
  areFactionsHostile,
  breakDiplomacyPact,
  canSignDiplomacy,
  clearUnitSelection,
  createInitialMatchState,
  createUnit,
  findFriendlyUnitAt,
  getArenaDimensions,
  getFactionLayout,
  getLivingCastlesCount,
  issueMoveArcCommand,
  placeBuilding,
  queueUnitTraining,
  selectUnitsInWorldRect,
  signDiplomacyPact,
  stepSimulation,
  tradeWithSystemMarket,
} from './rtsEngine';
import { UNIT_BLUEPRINTS } from './economy';

test('giant arena dimensions scale across enemy counts with expanded resources and trees', () => {
  assert.deepEqual(getArenaDimensions(3), { width: 5200, height: 3200 });
  assert.deepEqual(getArenaDimensions(8), { width: 6400, height: 3900 });
  assert.deepEqual(getArenaDimensions(12), { width: 7600, height: 4600 });

  const state = createInitialMatchState('playing', 'demo', 'TestCommander', 12, {
    crestId: 'black_knight',
    mapSeed: 104729,
    difficulty: 'hard',
  });
  assert.equal(state.phase, 'playing');
  assert.equal(state.demoPlayerName, 'TestCommander');
  assert.equal(state.activeEnemyFactions.length, MAX_ENEMIES);
  assert.equal(state.stats.enemyCount, 12);
  assert.equal(state.stats.enemyCastlesAlive, 12);
  assert.ok(state.worldWidth >= 7600 && state.worldHeight >= 4600);
  assert.ok(state.resourceNodes.length >= 40, `Expected >=40 resource nodes, got ${state.resourceNodes.length}`);
  assert.ok(state.trees.length >= 90, `Expected >=90 trees, got ${state.trees.length}`);
  assert.ok(state.rivers.length >= 2 && state.rivers[0].bridges.length >= 2);

  assert.ok(state.buildings.some((b) => b.faction === 'player' && b.kind === 'castle'));
  for (const rival of state.activeEnemyFactions) {
    assert.ok(state.buildings.some((b) => b.faction === rival && b.kind === 'castle'));
    assert.ok(state.units.some((u) => u.faction === rival));
  }
});

test('different map seeds generate distinct terrain, biomes, trees, and castle placements', () => {
  const s1 = createInitialMatchState('playing', 'demo', 'Cmd1', 4, { mapSeed: 111111 });
  const s2 = createInitialMatchState('playing', 'demo', 'Cmd2', 4, { mapSeed: 222222 });

  assert.notEqual(s1.biome, s2.biome);
  assert.notEqual(s1.trees[0].x, s2.trees[0].x);
  assert.notEqual(s1.rivers[0].points[3].x, s2.rivers[0].points[3].x);

  const l1 = getFactionLayout(s1, 'enemy_1');
  const l2 = getFactionLayout(s2, 'enemy_1');
  assert.ok(l1.castleX !== l2.castleX || l1.castleY !== l2.castleY);
});

test('commander flag crest selection propagates cleanly to player and rival castles', () => {
  assert.equal(CREST_OPTIONS.length, 13);
  const state = createInitialMatchState('playing', 'demo', 'LionHeart', 6, {
    crestId: 'crest1',
    mapSeed: 55555,
  });
  assert.equal(state.playerCrestId, 'crest1');
  assert.equal(state.factionCrests.player, 'crest1');

  const rivalCrests = state.activeEnemyFactions.map((f) => state.factionCrests[f]);
  assert.ok(!rivalCrests.includes('crest1'), 'Player crest should stay unique among initial rivals');
  assert.equal(new Set(rivalCrests).size, 6);
});

test('difficulty is permanently locked to hard across demo and live with fair equal starting reserves', () => {
  const attemptNormal = createInitialMatchState('playing', 'demo', 'P1', 3, { difficulty: 'normal', mapSeed: 777 });
  const attemptBrutal = createInitialMatchState('playing', 'live', 'P2', 4, { difficulty: 'brutal', mapSeed: 777 });

  assert.equal(attemptNormal.difficulty, 'hard');
  assert.equal(attemptBrutal.difficulty, 'hard');
  assert.deepEqual(attemptNormal.factionResources.enemy_1, attemptNormal.factionResources.player);
  assert.deepEqual(attemptBrutal.factionResources.enemy_1, attemptBrutal.factionResources.player);
});

test('live mode spawns random enemy count between 3 and 12', () => {
  for (let i = 0; i < 6; i++) {
    const live = createInitialMatchState('playing', 'live');
    assert.ok(
      live.stats.enemyCount >= MIN_LIVE_ENEMIES && live.stats.enemyCount <= MAX_ENEMIES,
      `Expected 3..12 enemies, got ${live.stats.enemyCount}`
    );
    assert.equal(live.stats.enemyCastlesAlive, live.stats.enemyCount);
  }
});

test('placing a house near player base deducts wood & stone and increases pop cap', () => {
  const state = createInitialMatchState('playing', 'demo', 'Builder', 3, { mapSeed: 90210 });
  const pLayout = getFactionLayout(state, 'player');
  const startCap = state.factionPopCap.player;
  const startWood = state.factionResources.player.wood;
  const startStone = state.factionResources.player.stone;

  const targetX = pLayout.castleX + pLayout.dirX * 360;
  const targetY = pLayout.castleY + pLayout.dirY * 40;
  const res = placeBuilding(state, 'house', 'player', targetX, targetY);
  assert.equal(res.ok, true, res.reason || 'Expected house placement to succeed');
  assert.ok(state.factionResources.player.wood < startWood);
  assert.ok(state.factionResources.player.stone < startStone);

  for (let i = 0; i < 50; i++) {
    stepSimulation(state, 0.05);
  }
  assert.ok(state.factionPopCap.player > startCap);
});

test('barracks queues armed troops and deploys them into tactical curved arcs', () => {
  const state = createInitialMatchState('playing', 'demo', 'Captain', 3, { mapSeed: 424242 });
  const startUnits = state.units.filter((u) => u.faction === 'player').length;

  // Earn Game $ strictly by selling surplus wood on the Market
  const sale = tradeWithSystemMarket(state, 'player', 'wood', 'sell', 200);
  assert.equal(sale.ok, true);

  const q = queueUnitTraining(state, 'rifle_square', 'player', 2);
  assert.equal(q.ok, true);
  assert.equal(q.queued, 2);

  for (let i = 0; i < 120; i++) {
    stepSimulation(state, 0.05);
  }

  const playerUnits = state.units.filter((u) => u.faction === 'player' && !u.isDead);
  assert.ok(playerUnits.length >= startUnits + 2);

  const pLayout = getFactionLayout(state, 'player');
  issueMoveArcCommand(
    state,
    playerUnits.map((u) => u.id),
    pLayout.castleX + pLayout.dirX * 520,
    pLayout.castleY + pLayout.dirY * 420,
    'player'
  );
  const movedUnits = state.units.filter((u) => u.faction === 'player' && u.hasMoveOrder);
  assert.ok(movedUnits.length >= 2);
  assert.ok(state.tacticalArcs.some((a) => a.faction === 'player'));
});

test('no 42s breathing countdown: match starts in active skirmish governed strictly by economy and strategy', () => {
  assert.equal(BREATHING_PHASE_SECONDS, 0);
  const state = createInitialMatchState('playing', 'demo', 'Strategist', 3, { mapSeed: 123456 });
  assert.equal(state.stats.tensionPhase, 'skirmish');
  assert.equal(state.stats.breathingRemainingSec, 0);

  // Starve enemy_1 water/wheat so ration efficiency < 0.85 -> AI must respect economy & avoid suicidal recruitment/attacks
  state.factionResources.enemy_1 = { water: 0, wheat: 0, wood: 0, stone: 0 };
  state.factionDollars.enemy_1 = 0;
  for (let i = 0; i < 60; i++) {
    stepSimulation(state, 0.05);
  }
  assert.equal(state.stats.tensionPhase, 'skirmish');
  assert.equal(state.stats.breathingRemainingSec, 0);
  assert.equal(
    state.trainingQueue.filter((q) => q.faction === 'enemy_1').length,
    0,
    'Starved AI with zero resources/$ and low rations must not conjure units'
  );
});

test('AI factions actively expand bases with randomized varied strategies, build styles, and node-adjacent placement', () => {
  const state = createInitialMatchState('playing', 'demo', 'Observer', 6, { mapSeed: 987654 });
  const styles = new Set(state.activeEnemyFactions.map((ef) => state.aiBuildPlans?.[ef]?.style));
  const angles = new Set(state.activeEnemyFactions.map((ef) => state.aiBuildPlans?.[ef]?.expansionAngle));
  assert.ok(styles.size >= 2, 'Different enemy factions should receive varied randomized build styles');
  assert.ok(angles.size >= 4, 'Different enemy factions should expand along varied unique angles');

  const initialBuildingCounts = new Map<string, number>();
  for (const ef of state.activeEnemyFactions) {
    initialBuildingCounts.set(ef, state.buildings.filter((b) => b.faction === ef).length);
    assert.equal(initialBuildingCounts.get(ef), 5);
  }

  // Step 35 seconds of simulation so enemies construct farms, quarries, housing, and extra barracks
  for (let i = 0; i < 700; i++) {
    stepSimulation(state, 0.05);
  }

  let expandedEnemies = 0;
  let totalNewEnemyBuildings = 0;
  for (const ef of state.activeEnemyFactions) {
    const count = state.buildings.filter((b) => b.faction === ef && b.hp > 0).length;
    const delta = count - (initialBuildingCounts.get(ef) ?? 5);
    if (delta > 0) {
      expandedEnemies += 1;
      totalNewEnemyBuildings += delta;
    }
  }

  assert.ok(
    expandedEnemies >= 4,
    `Expected at least 4 of 6 active enemies to construct new buildings, got ${expandedEnemies}`
  );
  assert.ok(
    totalNewEnemyBuildings >= 10,
    `Expected significant total AI base expansion (>=10 new buildings), got ${totalNewEnemyBuildings}`
  );
});

test('victory requires destroying all active rival castles', () => {
  const state = createInitialMatchState('playing', 'demo', 'Conqueror', 4, { mapSeed: 88888 });
  const rivalCastles = state.buildings.filter(
    (b) => b.faction !== 'player' && b.kind === 'castle'
  );
  assert.equal(rivalCastles.length, 4);

  rivalCastles[0].hp = 0;
  stepSimulation(state, 0.03);
  assert.equal(state.phase, 'playing');
  assert.equal(state.stats.enemyCastlesAlive, 3);

  rivalCastles[1].hp = 0;
  rivalCastles[2].hp = 0;
  rivalCastles[3].hp = 0;
  stepSimulation(state, 0.03);
  assert.equal(state.phase, 'gameover');
  assert.equal(state.outcome, 'victory');
});

test('live mode credits earned coins ($0.50 each) when player projectiles defeat enemies', () => {
  const liveState = createInitialMatchState('playing', 'live', 'LiveCmd', 3, { mapSeed: 99999 });
  const enemyUnit = liveState.units.find((u) => u.faction === 'enemy_1' && !u.isDead);
  assert.ok(enemyUnit);

  enemyUnit.hp = 5;
  liveState.projectiles.push({
    id: 'test_proj_1',
    faction: 'player',
    kind: 'bullet',
    x: enemyUnit.x,
    y: enemyUnit.y,
    vx: 0,
    vy: 0,
    damage: 25,
    radius: 6,
    ttl: 1,
    targetX: enemyUnit.x,
    targetY: enemyUnit.y,
  });

  stepSimulation(liveState, 0.03);
  assert.equal(enemyUnit.isDead, true);
  assert.ok(liveState.stats.liveCoinsEarned >= 1);
  assert.ok(liveState.pendingLiveCoinsToCredit >= 1);
});

test('destroyed enemy castle and its remaining buildings vanish completely from the map', () => {
  const state = createInitialMatchState('playing', 'demo', 'VanishTest', 3, { mapSeed: 7331 });
  const enemy1BuildingsBefore = state.buildings.filter((b) => b.faction === 'enemy_1');
  assert.ok(enemy1BuildingsBefore.length >= 2);

  const enemy1Castle = enemy1BuildingsBefore.find((b) => b.kind === 'castle');
  assert.ok(enemy1Castle);
  enemy1Castle.hp = 0;

  // Give enemy_1 a pact to make sure fallen faction pacts also clean up
  state.factionResources.player = { water: 2000, wheat: 2000, wood: 2000, stone: 2000 };
  state.factionDollars.player = 50000;
  signDiplomacyPact(state, 'player', 'enemy_2', 'peace_timed', 2);
  state.pacts.push({
    id: 'test_pact_e1',
    factionA: 'player',
    factionB: 'enemy_1',
    kind: 'peace_timed',
    remainingSeconds: 120,
    totalSeconds: 120,
    signedAtElapsed: 0,
  });

  stepSimulation(state, 0.03);

  assert.equal(state.buildings.filter((b) => b.faction === 'enemy_1').length, 0);
  assert.equal(
    state.pacts.some((p) => p.factionA === 'enemy_1' || p.factionB === 'enemy_1'),
    false
  );
  assert.equal(
    state.pacts.some((p) => p.factionB === 'enemy_2'),
    true
  );
});

test('diplomacy signs timed peace / permanent alliance, halts hostility, and breaks pact anytime', () => {
  const state = createInitialMatchState('playing', 'demo', 'Diplomat', 3, { mapSeed: 5511 });
  state.factionResources.player = { water: 5000, wheat: 5000, wood: 5000, stone: 5000 };
  state.factionDollars.player = 200000;

  assert.equal(areFactionsHostile(state, 'player', 'enemy_1'), true);
  const signed = signDiplomacyPact(state, 'player', 'enemy_1', 'peace_timed', 3);
  assert.equal(signed.ok, true);
  assert.equal(signed.pact?.remainingSeconds, 180);
  assert.equal(areFactionsHostile(state, 'player', 'enemy_1'), false);

  const broken = breakDiplomacyPact(state, 'player', 'enemy_1');
  assert.equal(broken.ok, true);
  assert.equal(areFactionsHostile(state, 'player', 'enemy_1'), true);

  const allied = signDiplomacyPact(state, 'player', 'enemy_1', 'alliance_permanent');
  assert.equal(allied.ok, true);
  assert.equal(areFactionsHostile(state, 'player', 'enemy_1'), false);
});

test('system market sells surplus resources for game dollars and buys them back', () => {
  const state = createInitialMatchState('playing', 'demo', 'Trader', 3, { mapSeed: 9191 });
  state.factionResources.player.wood = 400;
  state.factionDollars.player = 1000;

  const sold = tradeWithSystemMarket(state, 'player', 'wood', 'sell', 100);
  assert.equal(sold.ok, true);
  assert.ok(sold.dollarsDelta > 0);
  assert.equal(state.factionResources.player.wood, 300);
  assert.equal(state.factionDollars.player, 1000 + sold.dollarsDelta);

  const bought = tradeWithSystemMarket(state, 'player', 'stone', 'buy', 50);
  assert.equal(bought.ok, true);
  assert.ok(bought.dollarsDelta < 0);
});

test('queueUnitTraining rejects training if game dollars are insufficient even with abundant resources', () => {
  const state = createInitialMatchState('playing', 'demo', 'CashShort', 3, { mapSeed: 3232 });
  state.factionResources.player = { water: 5000, wheat: 5000, wood: 5000, stone: 5000 };
  state.factionDollars.player = 500; // Not enough for even 1000$ scout

  const res = queueUnitTraining(state, 'rifle_scout', 'player', 1);
  assert.equal(res.ok, false);
  assert.equal(res.queued, 0);

  state.factionDollars.player = 25000;
  const tankRes = queueUnitTraining(state, 'tank', 'player', 1);
  assert.equal(tankRes.ok, true);
  assert.equal(state.factionDollars.player, 0);
});

test('AI factions fight other AI factions free-for-all when enemy_2 unit faces enemy_1', () => {
  const state = createInitialMatchState('playing', 'demo', 'Observer', 4, { mapSeed: 4444 });
  const e1Unit = state.units.find((u) => u.faction === 'enemy_1' && !u.isDead);
  const e2Unit = state.units.find((u) => u.faction === 'enemy_2' && !u.isDead);
  assert.ok(e1Unit && e2Unit);

  // Move e1Unit and e2Unit close to each other far from player
  const startHp = e2Unit.hp;
  e1Unit.x = 2600;
  e1Unit.y = 1600;
  e1Unit.hasMoveOrder = false;
  e1Unit.fireCooldown = 0;
  e2Unit.x = 2640;
  e2Unit.y = 1600;
  e2Unit.hasMoveOrder = false;
  e2Unit.fireCooldown = 0;

  for (let i = 0; i < 40; i++) {
    stepSimulation(state, 0.05);
  }
  assert.ok(e2Unit.hp < startHp || e2Unit.isDead, 'Expected enemy_1 to attack enemy_2 in free-for-all');
});

test('each barracks trains and spawns only the exact unit queued at that specific barracks', () => {
  const state = createInitialMatchState('playing', 'demo', 'MultiBarracks', 3, { mapSeed: 1212 });
  state.factionResources.player = { water: 5000, wheat: 5000, wood: 5000, stone: 5000 };
  state.factionDollars.player = 200000;

  const b1 = state.buildings.find((b) => b.faction === 'player' && b.kind === 'barracks');
  assert.ok(b1);

  const pLayout = getFactionLayout(state, 'player');
  const b2Res = placeBuilding(
    state,
    'barracks',
    'player',
    pLayout.castleX + pLayout.dirX * 140,
    pLayout.castleY - 340
  );
  assert.equal(b2Res.ok, true, b2Res.reason);
  const b2 = b2Res.building!;
  assert.equal(state.selectedBuildingId, b2.id, 'Newly placed barracks should be auto-selected');

  // Complete construction of B2
  for (let i = 0; i < 40; i++) {
    stepSimulation(state, 0.05);
  }
  assert.equal(b2.buildProgress, 1);

  const existingIds = new Set(state.units.map((u) => u.id));

  // Queue a Tank specifically at B1 and a Rifleman specifically at B2
  const q1 = queueUnitTraining(state, 'tank', 'player', 1, b1.id);
  const q2 = queueUnitTraining(state, 'rifle_square', 'player', 1, b2.id);
  assert.equal(q1.ok, true);
  assert.equal(q1.barracksId, b1.id);
  assert.equal(q2.ok, true);
  assert.equal(q2.barracksId, b2.id);

  // Also test selectedBuildingId fallback: select B2 and queue rifle_scout without explicit arg
  state.selectedBuildingId = b2.id;
  const q3 = queueUnitTraining(state, 'rifle_scout', 'player', 1);
  assert.equal(q3.ok, true);
  assert.equal(q3.barracksId, b2.id);

  // Record unit positions right on completion tick before walking far away
  const spawnedRecords: Array<{ kind: string; x: number; y: number }> = [];
  for (let i = 0; i < 160; i++) {
    stepSimulation(state, 0.05);
    for (const u of state.units) {
      if (u.faction === 'player' && !existingIds.has(u.id)) {
        existingIds.add(u.id);
        spawnedRecords.push({ kind: u.kind, x: u.x, y: u.y });
      }
    }
  }

  const tankSpawn = spawnedRecords.find((r) => r.kind === 'tank');
  const rifleSpawn = spawnedRecords.find((r) => r.kind === 'rifle_square');
  const scoutSpawn = spawnedRecords.find((r) => r.kind === 'rifle_scout');
  assert.ok(tankSpawn && rifleSpawn && scoutSpawn, 'Expected all three queued units to spawn');

  assert.ok(
    Math.hypot(tankSpawn.x - b1.x, tankSpawn.y - b1.y) < Math.hypot(tankSpawn.x - b2.x, tankSpawn.y - b2.y),
    'Tank queued in B1 must spawn at B1, not B2'
  );
  assert.ok(
    Math.hypot(rifleSpawn.x - b2.x, rifleSpawn.y - b2.y) < Math.hypot(rifleSpawn.x - b1.x, rifleSpawn.y - b1.y),
    'Rifleman queued in B2 must spawn at B2, not B1'
  );
  assert.ok(
    Math.hypot(scoutSpawn.x - b2.x, scoutSpawn.y - b2.y) < Math.hypot(scoutSpawn.x - b1.x, scoutSpawn.y - b1.y),
    'Scout queued while B2 selected must spawn at B2, not B1'
  );
});

test('game dollars never increase passively or from kills — strictly from market resource sales', () => {
  const demoState = createInitialMatchState('playing', 'demo', 'StrictCash', 3, { mapSeed: 6060 });
  assert.equal(demoState.factionDollars.player, 0);
  assert.equal(demoState.factionDollars.enemy_1, 0);

  // Step 10 seconds with active buildings — player dollars must stay strictly $0
  for (let i = 0; i < 200; i++) {
    stepSimulation(demoState, 0.05);
  }
  assert.equal(demoState.factionDollars.player, 0, 'Player must not gain passive dollars');

  // Destroying an enemy unit and building must NOT create game dollars
  const targetUnit = demoState.units.find((u) => u.faction === 'enemy_1' && !u.isDead)!;
  targetUnit.hp = 5;
  demoState.projectiles.push({
    id: 'kill_unit_proj',
    faction: 'player',
    kind: 'bullet',
    x: targetUnit.x,
    y: targetUnit.y,
    vx: 0,
    vy: 0,
    damage: 40,
    radius: 8,
    ttl: 1,
    targetX: targetUnit.x,
    targetY: targetUnit.y,
  });

  const targetHouse = demoState.buildings.find((b) => b.faction === 'enemy_1' && b.kind === 'house')!;
  targetHouse.hp = 5;
  demoState.projectiles.push({
    id: 'kill_bld_proj',
    faction: 'player',
    kind: 'shell',
    x: targetHouse.x,
    y: targetHouse.y,
    vx: 0,
    vy: 0,
    damage: 50,
    radius: 8,
    ttl: 1,
    targetX: targetHouse.x,
    targetY: targetHouse.y,
  });

  stepSimulation(demoState, 0.03);
  assert.equal(targetUnit.isDead, true);
  assert.equal(demoState.factionDollars.player, 0, 'Kills must not conjure game dollars');

  // Selling resources on Market IS the only way to create game dollars
  const sale = tradeWithSystemMarket(demoState, 'player', 'wood', 'sell', 100);
  assert.equal(sale.ok, true);
  assert.ok(demoState.factionDollars.player > 0 && demoState.factionDollars.player === sale.dollarsDelta);

  // Also verify Live mode starts player ONLY with deposited amount and gains zero passive dollars
  const liveState = createInitialMatchState('playing', 'live', 'LiveStrict', 3, {
    mapSeed: 6061,
    initialLiveDollars: 40,
  });
  assert.equal(liveState.factionDollars.player, 40);
  assert.equal(liveState.factionDollars.enemy_1, 0);
  for (let i = 0; i < 100; i++) {
    stepSimulation(liveState, 0.05);
  }
  assert.equal(liveState.factionDollars.player, 40, 'Live player must not gain passive dollars');
});

test('AI factions fund armies by selling surplus resources on the system market', () => {
  const state = createInitialMatchState('playing', 'demo', 'AiMarket', 3, { mapSeed: 7070 });
  state.factionDollars.enemy_1 = 0;
  state.factionResources.enemy_1 = { water: 400, wheat: 400, wood: 500, stone: 450 };
  const startStone = state.factionResources.enemy_1.stone;
  const startWood = state.factionResources.enemy_1.wood;

  for (let i = 0; i < 140; i++) {
    stepSimulation(state, 0.05);
  }

  assert.ok(
    state.factionDollars.enemy_1 > 0 || state.trainingQueue.some((q) => q.faction === 'enemy_1'),
    'AI should sell surplus resources on Market to earn dollars and train units'
  );
  assert.ok(
    state.factionResources.enemy_1.stone < startStone + 60 || state.factionResources.enemy_1.wood < startWood + 60,
    'AI resource reserves should reflect market sales / construction'
  );
});

test('AI squads start without omniscience of player and run search patrols rather than all marching straight to player', () => {
  const state = createInitialMatchState('playing', 'demo', 'ReconTest', 6, { mapSeed: 81818 });
  for (const ef of state.activeEnemyFactions) {
    assert.deepEqual(
      state.aiDiscoveredFactions?.[ef] ?? [],
      [],
      `AI ${ef} should start without omniscient knowledge of player`
    );
  }

  // Step 22 seconds so AI builds economy, sells surplus, trains scouts, and launches varied recon patrols
  for (let i = 0; i < 440; i++) {
    stepSimulation(state, 0.05);
  }

  const pLayout = getFactionLayout(state, 'player');
  let squadsAimedStraightAtPlayer = 0;
  let totalMovingEnemyUnits = 0;

  for (const u of state.units) {
    if (u.faction === 'player' || u.isDead || !u.hasMoveOrder) continue;
    totalMovingEnemyUnits += 1;
    if (Math.hypot(u.targetX - pLayout.castleX, u.targetY - pLayout.castleY) < 260) {
      squadsAimedStraightAtPlayer += 1;
    }
  }

  assert.ok(totalMovingEnemyUnits >= 4, `Expected enemy units actively patrolling/searching, got ${totalMovingEnemyUnits}`);
  assert.ok(
    squadsAimedStraightAtPlayer <= totalMovingEnemyUnits * 0.5,
    `Too many enemy units aimed straight at player (${squadsAimedStraightAtPlayer}/${totalMovingEnemyUnits})`
  );
});

test('unit selection helpers select only clicked/boxed units, ignore empty ground, and move only selected units', () => {
  const state = createInitialMatchState('playing', 'demo', 'SelTester', 3, { mapSeed: 31337 });
  const playerUnits = state.units.filter((u) => u.faction === 'player' && !u.isDead);
  assert.ok(playerUnits.length >= 2, 'Need at least 2 starting player units');

  playerUnits.forEach((u, idx) => {
    u.x = 500 + idx * 140;
    u.y = 600;
    u.hasMoveOrder = false;
  });

  // 1. Clicking empty ground selects nothing
  assert.equal(findFriendlyUnitAt(state, 50, 50, 'player'), null);
  assert.deepEqual(state.selectedUnitIds, []);

  // 2. Clicking an enemy unit does NOT select friendly or enemy unit
  const enemyUnit = state.units.find((u) => u.faction === 'enemy_1' && !u.isDead);
  assert.ok(enemyUnit);
  assert.equal(findFriendlyUnitAt(state, enemyUnit.x, enemyUnit.y, 'player'), null);

  // 3. Clicking specifically on unit 0 selects ONLY unit 0
  const hitFirst = findFriendlyUnitAt(state, playerUnits[0].x + 3, playerUnits[0].y - 2, 'player');
  assert.ok(hitFirst);
  assert.equal(hitFirst.id, playerUnits[0].id);
  state.selectedUnitIds = [hitFirst.id];

  // 4. Issuing move command moves ONLY selected unit 0; unit 1 stays stationary
  issueMoveArcCommand(state, state.selectedUnitIds, 950, 820, 'player');
  assert.equal(playerUnits[0].hasMoveOrder, true);
  assert.equal(playerUnits[1].hasMoveOrder, false);

  // 5. Box selecting only unit 1 selects ONLY unit 1
  const boxed = selectUnitsInWorldRect(
    state,
    playerUnits[1].x - 25,
    playerUnits[1].y - 25,
    playerUnits[1].x + 25,
    playerUnits[1].y + 25,
    'player'
  );
  assert.deepEqual(boxed, [playerUnits[1].id]);
  state.selectedUnitIds = boxed;

  // 6. Right-click / cancel clears selection without modifying move orders
  assert.equal(clearUnitSelection(state), true);
  assert.deepEqual(state.selectedUnitIds, []);
  assert.equal(clearUnitSelection(state), false);

  // 7. Issuing move command with empty selection is a no-op
  issueMoveArcCommand(state, state.selectedUnitIds, 1200, 1200, 'player');
  assert.equal(playerUnits[1].hasMoveOrder, false);
});

test('last 2 surviving allies automatically dissolve all treaties, lock new contracts, and only 1 survivor wins', () => {
  const state = createInitialMatchState('playing', 'demo', 'LastStand', 3, { mapSeed: 61616 });
  state.factionResources.player = { water: 5000, wheat: 5000, wood: 5000, stone: 5000 };
  state.factionDollars.player = 200000;

  assert.equal(getLivingCastlesCount(state), 4);
  assert.equal(canSignDiplomacy(state).allowed, true);

  // Sign permanent alliance with enemy_1 while 4 castles remain alive
  const allied = signDiplomacyPact(state, 'player', 'enemy_1', 'alliance_permanent');
  assert.equal(allied.ok, true);
  assert.equal(areFactionsHostile(state, 'player', 'enemy_1'), false);

  // Eliminate enemy_2 and enemy_3 so ONLY 2 survivors remain (player + allied enemy_1)
  const e2Castle = state.buildings.find((b) => b.faction === 'enemy_2' && b.kind === 'castle');
  const e3Castle = state.buildings.find((b) => b.faction === 'enemy_3' && b.kind === 'castle');
  assert.ok(e2Castle && e3Castle);
  e2Castle.hp = 0;
  e3Castle.hp = 0;

  stepSimulation(state, 0.03);

  // Game MUST keep playing because 2 castles still survive!
  assert.equal(getLivingCastlesCount(state), 2);
  assert.equal(state.phase, 'playing');
  assert.equal(state.outcome, 'none');

  // Pact between the final 2 MUST be completely dissolved!
  assert.equal(state.pacts.length, 0);
  assert.equal(areFactionsHostile(state, 'player', 'enemy_1'), true);

  // Signing ANY new treaty when only 2 remain MUST be rejected
  assert.equal(canSignDiplomacy(state).allowed, false);
  const retryPeace = signDiplomacyPact(state, 'player', 'enemy_1', 'peace_timed', 3);
  const retryAlly = signDiplomacyPact(state, 'player', 'enemy_1', 'alliance_permanent');
  assert.equal(retryPeace.ok, false);
  assert.equal(retryAlly.ok, false);
  assert.equal(state.pacts.length, 0);

  // Destroy enemy_1 castle -> ONLY 1 survivor remains -> Victory!
  const e1Castle = state.buildings.find((b) => b.faction === 'enemy_1' && b.kind === 'castle');
  assert.ok(e1Castle);
  e1Castle.hp = 0;
  stepSimulation(state, 0.03);

  assert.equal(getLivingCastlesCount(state), 1);
  assert.equal(state.phase, 'gameover');
  assert.equal(state.outcome, 'victory');
});

test('match ends immediately in defeat when my castle is destroyed even if rivals remain', () => {
  const state = createInitialMatchState('playing', 'demo', 'FallenCmd', 3, { mapSeed: 51515 });
  const myCastle = state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle');
  assert.ok(myCastle);
  myCastle.hp = 0;

  stepSimulation(state, 0.03);
  assert.equal(state.phase, 'gameover');
  assert.equal(state.outcome, 'defeat');
});

test('infantry vs infantry kills in 3 bullets and enters shatter KO timer', () => {
  const state = createInitialMatchState('playing', 'demo', 'RifleDuel', 3, { mapSeed: 40401 });
  const target = createUnit(state, 'rifle_square', 'enemy_1', 2500, 1600);
  state.units.push(target);

  const bulletDmg = UNIT_BLUEPRINTS.rifle_square.damage;
  assert.equal(target.hp, 85);
  assert.equal(bulletDmg, 31);

  for (let shot = 1; shot <= 2; shot++) {
    state.projectiles.push({
      id: `b_${shot}`,
      faction: 'player',
      kind: 'bullet',
      x: target.x,
      y: target.y,
      vx: 0,
      vy: 0,
      damage: bulletDmg,
      radius: 4,
      ttl: 1,
      targetX: target.x,
      targetY: target.y,
    });
    stepSimulation(state, 0.03);
    assert.equal(target.isDead, false, `Infantry must survive bullet #${shot}`);
  }

  state.projectiles.push({
    id: 'b_3',
    faction: 'player',
    kind: 'bullet',
    x: target.x,
    y: target.y,
    vx: 0,
    vy: 0,
    damage: bulletDmg,
    radius: 4,
    ttl: 1,
    targetX: target.x,
    targetY: target.y,
  });
  stepSimulation(state, 0.03);
  assert.equal(target.isDead, true, 'Infantry must die on 3rd rifle bullet');
  assert.equal(target.hp, 0);
  assert.ok((target.koMaxTimer ?? 0) >= 0.8, 'Infantry should trigger shatter KO duration');
});

test('tank shell destroys infantry in 1 explosive hit with splash, while tank vs tank requires multiple shells', () => {
  const state = createInitialMatchState('playing', 'demo', 'TankShellTest', 3, { mapSeed: 40402 });
  const infantryTarget = createUnit(state, 'rifle_elite', 'enemy_1', 2600, 1500);
  const clusteredInfantry = createUnit(state, 'rifle_square', 'enemy_1', 2618, 1510);
  const enemyTank = createUnit(state, 'tank', 'enemy_1', 2900, 1500);
  state.units.push(infantryTarget, clusteredInfantry, enemyTank);

  // 1 tank shell vs full-HP elite infantry => instant 1-shot kill + splash blast + explosion event
  state.projectiles.push({
    id: 'shell_vs_inf',
    faction: 'player',
    kind: 'shell',
    x: infantryTarget.x,
    y: infantryTarget.y,
    vx: 0,
    vy: 0,
    damage: UNIT_BLUEPRINTS.tank.damage,
    radius: 7,
    ttl: 1,
    targetX: infantryTarget.x,
    targetY: infantryTarget.y,
  });
  const { events } = stepSimulation(state, 0.03);
  assert.equal(infantryTarget.isDead, true, '1 tank shell must destroy infantry immediately');
  assert.equal(infantryTarget.hp, 0);
  assert.equal(clusteredInfantry.isDead, true, 'Explosive splash should destroy tightly clustered infantry');
  assert.ok(events.some((e) => e.type === 'explosion'), 'Tank shell impact on infantry must trigger explosion event');

  // Bullet vs tank should be armor-deflected and NOT 3-shot the tank
  state.projectiles.push({
    id: 'bullet_vs_tank',
    faction: 'player',
    kind: 'bullet',
    x: enemyTank.x,
    y: enemyTank.y,
    vx: 0,
    vy: 0,
    damage: UNIT_BLUEPRINTS.rifle_elite.damage,
    radius: 4,
    ttl: 1,
    targetX: enemyTank.x,
    targetY: enemyTank.y,
  });
  stepSimulation(state, 0.03);
  assert.ok(enemyTank.hp > 315, `Tank armor should deflect small-arms fire (hp=${enemyTank.hp})`);
  enemyTank.hp = UNIT_BLUEPRINTS.tank.maxHp;

  // Tank vs tank: survives 1..4 shells, destroyed on 5th shell with blackened separation timer
  for (let s = 1; s <= 4; s++) {
    state.projectiles.push({
      id: `tank_shell_${s}`,
      faction: 'player',
      kind: 'shell',
      x: enemyTank.x,
      y: enemyTank.y,
      vx: 0,
      vy: 0,
      damage: UNIT_BLUEPRINTS.tank.damage,
      radius: 7,
      ttl: 1,
      targetX: enemyTank.x,
      targetY: enemyTank.y,
    });
    stepSimulation(state, 0.03);
    assert.equal(enemyTank.isDead, false, `Enemy tank must survive shell #${s}`);
  }

  state.projectiles.push({
    id: 'tank_shell_5',
    faction: 'player',
    kind: 'shell',
    x: enemyTank.x,
    y: enemyTank.y,
    vx: 0,
    vy: 0,
    damage: UNIT_BLUEPRINTS.tank.damage,
    radius: 7,
    ttl: 1,
    targetX: enemyTank.x,
    targetY: enemyTank.y,
  });
  stepSimulation(state, 0.03);
  assert.equal(enemyTank.isDead, true, 'Enemy tank should be destroyed after 5 shells');
  assert.ok((enemyTank.koMaxTimer ?? 0) >= 1.5, 'Tank should enter extended blackened turret-separation KO animation');
});

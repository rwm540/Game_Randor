import test from 'node:test';
import assert from 'node:assert/strict';
import { CREST_OPTIONS } from './crests';
import {
  BREATHING_PHASE_SECONDS,
  CASTLE_TERRITORY_RADIUS,
  MAX_ENEMIES,
  areFactionsHostile,
  breakDiplomacyPact,
  buildCastleFromBearer,
  canExpandFrontierBarracksAt,
  canSignDiplomacy,
  clearUnitSelection,
  computeFactionTerritoryArea,
  computeFactionWorkforceStats,
  computeFlagBearerRadius,
  createInitialMatchState,
  createUnit,
  demolishBuilding,
  findFriendlyPlacedMissileAt,
  findFriendlyUnitAt,
  firePlacedMissile,
  getArenaDimensions,
  getFactionLayout,
  getHubOrganicRadius,
  getLivingCastlesCount,
  isPointInAnyEnemyTerritory,
  isPointInFactionTerritory,
  isValidBuildLocation,
  issueMoveArcCommand,
  launchMissile,
  placeBuilding,
  placeMissilePad,
  plantFlagFromBearer,
  processAutoTradeContracts,
  queueUnitTraining,
  removeAutoTradeRule,
  selectUnitsInWorldRect,
  signDiplomacyPact,
  stepSimulation,
  toggleAutoTradeRule,
  tradeWithSystemMarket,
  transferUnitsToAlliedBase,
  upsertAutoTradeRule,
} from './rtsEngine';
import {
  FLAG_CASTLE_DOLLAR_COST,
  FLAG_CASTLE_STONE_COST,
  FLAG_CASTLE_WOOD_COST,
  MISSILE_BLUEPRINTS,
  UNIT_BLUEPRINTS,
} from './economy';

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
  assert.equal(state.rivers.length, 0);
  assert.equal(state.roads.length, 0);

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
  assert.ok(s1.resourceNodes[0].x !== s2.resourceNodes[0].x || s1.hills[0]?.x !== s2.hills[0]?.x);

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

test('difficulty is permanently locked to hard with fair equal starting reserves', () => {
  const attemptNormal = createInitialMatchState('playing', 'demo', 'P1', 3, { difficulty: 'normal', mapSeed: 777 });
  const attemptBrutal = createInitialMatchState('playing', 'demo', 'P2', 4, { difficulty: 'brutal', mapSeed: 777 });

  assert.equal(attemptNormal.difficulty, 'hard');
  assert.equal(attemptBrutal.difficulty, 'hard');
  assert.deepEqual(attemptNormal.factionResources.enemy_1, attemptNormal.factionResources.player);
  assert.deepEqual(attemptBrutal.factionResources.enemy_1, attemptBrutal.factionResources.player);
});

test('farm deducts wood & stone ($0 dollars) while house deducts dollars (0 wood/stone) and increases pop cap', () => {
  const state = createInitialMatchState('playing', 'demo', 'Builder', 3, { mapSeed: 90210 });
  const pLayout = getFactionLayout(state, 'player');
  const startCap = state.factionPopCap.player;
  const startWood = state.factionResources.player.wood;
  const startStone = state.factionResources.player.stone;

  // Farm requires $0 dollars and deducts wood & stone
  state.factionDollars.player = 0;
  const farmX = pLayout.castleX + pLayout.dirX * 300;
  const farmY = pLayout.castleY + pLayout.dirY * 40;
  const farmRes = placeBuilding(state, 'farm', 'player', farmX, farmY);
  assert.equal(farmRes.ok, true, farmRes.reason || 'Expected $0 farm placement with resources to succeed');
  assert.ok(state.factionResources.player.wood < startWood);
  assert.ok(state.factionResources.player.stone < startStone);

  // House requires dollars only and 0 wood/stone
  state.factionDollars.player = 10000;
  const woodBeforeHouse = state.factionResources.player.wood;
  const stoneBeforeHouse = state.factionResources.player.stone;
  const targetX = pLayout.castleX + pLayout.dirX * 420;
  const targetY = pLayout.castleY + pLayout.dirY * 40;
  const res = placeBuilding(state, 'house', 'player', targetX, targetY);
  assert.equal(res.ok, true, res.reason || 'Expected house placement to succeed');
  assert.equal(state.factionDollars.player, 7500);
  assert.equal(state.factionResources.player.wood, woodBeforeHouse);
  assert.equal(state.factionResources.player.stone, stoneBeforeHouse);

  for (let i = 0; i < 50; i++) {
    stepSimulation(state, 0.05);
  }
  assert.ok(state.factionPopCap.player > startCap);
});

test('barracks queues armed troops and deploys them into tactical curved arcs', () => {
  const state = createInitialMatchState('playing', 'demo', 'Captain', 3, { mapSeed: 424242 });
  const startUnits = state.units.filter((u) => u.faction === 'player').length;

  // Earn Game $ strictly by selling surplus wood on the Market
  state.factionResources.player.wood = 600;
  const sale = tradeWithSystemMarket(state, 'player', 'wood', 'sell', 500);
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

  state.factionDollars.player = 50000;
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
  state.factionDollars.player = 1_500_000;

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
  demoState.hitstopTimer = 0;
  const targetUnit = demoState.units.find((u) => u.faction === 'enemy_1' && !u.isDead)!;
  targetUnit.hp = 5;
  targetUnit.vx = 0;
  targetUnit.vy = 0;
  targetUnit.hasMoveOrder = false;
  demoState.projectiles.push({
    id: 'kill_unit_proj',
    faction: 'player',
    kind: 'bullet',
    x: targetUnit.x,
    y: targetUnit.y,
    vx: 0,
    vy: 0,
    damage: 40,
    radius: 16,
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

test('3D walls resist rifle bullets completely and break segment-by-segment only under tank shells', () => {
  const state = createInitialMatchState('playing', 'demo', 'WallTest', 3, { mapSeed: 71717 });
  state.factionResources.player = { water: 5000, wheat: 5000, wood: 5000, stone: 5000 };
  state.factionDollars.player = 100000;
  const pLayout = getFactionLayout(state, 'player');

  const w1Res = placeBuilding(state, 'wall', 'player', pLayout.castleX + pLayout.dirX * 300, pLayout.castleY, true);
  const w2Res = placeBuilding(state, 'wall', 'player', pLayout.castleX + pLayout.dirX * 300, pLayout.castleY + 60, true);
  assert.equal(w1Res.ok, true, w1Res.reason);
  assert.equal(w2Res.ok, true, w2Res.reason);
  const w1 = w1Res.building!;
  const w2 = w2Res.building!;
  const initialW1Hp = w1.hp;

  // Rifle bullets deal ZERO damage to 3D walls
  for (let i = 0; i < 5; i++) {
    state.projectiles.push({
      id: `wall_bullet_${i}`,
      faction: 'enemy_1',
      kind: 'bullet',
      x: w1.x,
      y: w1.y,
      vx: 0,
      vy: 0,
      damage: 45,
      radius: 5,
      ttl: 1,
      targetX: w1.x,
      targetY: w1.y,
    });
  }
  stepSimulation(state, 0.03);
  assert.equal(w1.hp, initialW1Hp, 'Rifle bullets must deal 0 damage to 3D brown walls');

  // Tank shells damage and destroy ONLY the hit wall segment, leaving w2 untouched
  w1.hp = 60;
  state.projectiles.push({
    id: 'wall_tank_shell',
    faction: 'enemy_1',
    kind: 'shell',
    x: w1.x,
    y: w1.y,
    vx: 0,
    vy: 0,
    damage: UNIT_BLUEPRINTS.tank.damage,
    radius: 7,
    ttl: 1,
    targetX: w1.x,
    targetY: w1.y,
  });
  stepSimulation(state, 0.03);
  assert.equal(state.buildings.some((b) => b.id === w1.id), false, 'Tank shell must destroy hit wall segment');
  assert.equal(state.buildings.some((b) => b.id === w2.id && b.hp === w2.maxHp), true, 'Adjacent wall segment must remain intact');
});

test('burlap trenches grant -35% damage mitigation to non-hostile units inside cover', () => {
  const state = createInitialMatchState('playing', 'demo', 'TrenchCover', 3, { mapSeed: 72727 });
  state.factionResources.player = { water: 5000, wheat: 5000, wood: 5000, stone: 5000 };
  state.factionDollars.player = 100000;
  const pLayout = getFactionLayout(state, 'player');

  let tx = pLayout.castleX + pLayout.dirX * 320;
  let ty = pLayout.castleY + 120;
  for (let angle = 0; angle < Math.PI * 2; angle += 0.35) {
    const cx = pLayout.castleX + Math.cos(angle) * 340;
    const cy = pLayout.castleY + Math.sin(angle) * 340;
    if (isValidBuildLocation(state, 'trench', 'player', cx, cy)) {
      tx = cx;
      ty = cy;
      break;
    }
  }

  const trRes = placeBuilding(state, 'trench', 'player', tx, ty);
  assert.equal(trRes.ok, true, trRes.reason);
  const trench = trRes.building!;
  trench.buildProgress = 1;

  const sheltered = createUnit(state, 'rifle_square', 'player', trench.x + 10, trench.y + 8);
  const exposed = createUnit(state, 'rifle_square', 'player', 2600, 1520);
  state.units.push(sheltered, exposed);

  state.projectiles.push(
    {
      id: 'p_sheltered',
      faction: 'enemy_1',
      kind: 'bullet',
      x: sheltered.x,
      y: sheltered.y,
      vx: 0,
      vy: 0,
      damage: 40,
      radius: 4,
      ttl: 1,
      targetX: sheltered.x,
      targetY: sheltered.y,
    },
    {
      id: 'p_exposed',
      faction: 'enemy_1',
      kind: 'bullet',
      x: exposed.x,
      y: exposed.y,
      vx: 0,
      vy: 0,
      damage: 40,
      radius: 4,
      ttl: 1,
      targetX: exposed.x,
      targetY: exposed.y,
    }
  );
  stepSimulation(state, 0.03);

  const shelteredDmg = sheltered.maxHp - sheltered.hp;
  const exposedDmg = exposed.maxHp - exposed.hp;
  assert.equal(exposedDmg, 40);
  assert.equal(shelteredDmg, Math.round(40 * 0.65), 'Trench must mitigate incoming damage by 35%');
});

test('demolishBuilding removes non-castle friendly buildings with partial refund and blocks castle/enemy', () => {
  const state = createInitialMatchState('playing', 'demo', 'DemolishTest', 3, { mapSeed: 73737 });
  const castle = state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle')!;
  const enemyHouse = state.buildings.find((b) => b.faction === 'enemy_1' && b.kind === 'house')!;
  const ownHouse = state.buildings.find((b) => b.faction === 'player' && b.kind === 'house')!;

  assert.equal(demolishBuilding(state, castle.id, 'player').ok, false);
  assert.equal(demolishBuilding(state, enemyHouse.id, 'player').ok, false);

  const dollarsBefore = state.factionDollars.player;
  const okRes = demolishBuilding(state, ownHouse.id, 'player');
  assert.equal(okRes.ok, true);
  assert.equal(state.buildings.some((b) => b.id === ownHouse.id), false);
  assert.ok(state.factionDollars.player > dollarsBefore);

  const ownFarm = state.buildings.find((b) => b.faction === 'player' && b.kind === 'farm')!;
  const woodBefore = state.factionResources.player.wood;
  const farmRes = demolishBuilding(state, ownFarm.id, 'player');
  assert.equal(farmRes.ok, true);
  assert.ok(state.factionResources.player.wood > woodBefore);
});

test('named barracks cost $1,000,000 in Demo and carry Persian base names', () => {
  const state = createInitialMatchState('playing', 'demo', 'BaseNamer', 3, { mapSeed: 74747 });
  const starterBarracks = state.buildings.find((b) => b.faction === 'player' && b.kind === 'barracks')!;
  assert.ok(starterBarracks.name && starterBarracks.name.length > 0, 'Starter barracks should have a name');

  state.factionResources.player = { water: 5000, wheat: 5000, wood: 5000, stone: 5000 };
  const pLayout = getFactionLayout(state, 'player');

  let bx = pLayout.castleX + pLayout.dirX * 260;
  let by = pLayout.castleY - 260;
  for (let rad = 260; rad <= 520; rad += 65) {
    let found = false;
    for (let angle = 0; angle < Math.PI * 2; angle += 0.35) {
      const cx = pLayout.castleX + Math.cos(angle) * rad;
      const cy = pLayout.castleY + Math.sin(angle) * rad;
      if (isValidBuildLocation(state, 'barracks', 'player', cx, cy)) {
        bx = cx;
        by = cy;
        found = true;
        break;
      }
    }
    if (found) break;
  }

  state.factionDollars.player = 500_000;
  const failRes = placeBuilding(state, 'barracks', 'player', bx, by);
  assert.equal(failRes.ok, false, 'Should reject new barracks below $1,000,000');

  state.factionDollars.player = 1_250_000;
  const okRes = placeBuilding(state, 'barracks', 'player', bx, by);
  assert.equal(okRes.ok, true, okRes.reason);
  assert.equal(state.factionDollars.player, 250_000);
  assert.ok(okRes.building?.name && okRes.building.name.length > 0);
});

test('3 missile tiers support 2-step pad placement in own territory, selection, firing from pad, and blast detonation', () => {
  const state = createInitialMatchState('playing', 'demo', 'MissileCmd', 3, { mapSeed: 75757 });
  const pCastle = state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle')!;
  const eCastle = state.buildings.find((b) => b.faction === 'enemy_1' && b.kind === 'castle')!;
  state.factionDollars.player = 500_000;

  // Find valid pad coordinates inside player's organic territory
  let padX = pCastle.x + 150;
  let padY = pCastle.y;
  for (let rad = 140; rad <= 420; rad += 45) {
    let found = false;
    for (let ang = 0; ang < Math.PI * 2; ang += 0.4) {
      const cx = pCastle.x + Math.cos(ang) * rad;
      const cy = pCastle.y + Math.sin(ang) * rad;
      if (isValidBuildLocation(state, 'house', 'player', cx, cy)) {
        padX = cx;
        padY = cy;
        found = true;
        break;
      }
    }
    if (found) break;
  }

  // Out of $ check
  const failCash = placeMissilePad(state, 'missile_1', 'player', padX, padY);
  assert.equal(failCash.ok, false);

  // Outside territory pad placement rejected
  state.factionDollars.player = 12_000_000;
  const failOutside = placeMissilePad(state, 'missile_1', 'player', eCastle.x, eCastle.y);
  assert.equal(failOutside.ok, false, 'Cannot place missile pad outside own territory');

  // Step 1: Place physical missile_1 pad ($1M)
  const placed = placeMissilePad(state, 'missile_1', 'player', padX, padY);
  assert.equal(placed.ok, true, placed.reason);
  assert.equal(state.factionDollars.player, 11_000_000);
  assert.equal(state.placedMissiles.length, 1);
  assert.equal(state.selectedMissileId, placed.pad!.id);
  assert.equal(findFriendlyPlacedMissileAt(state, padX, padY, 'player')?.id, placed.pad!.id);

  // Out of 2000km range from pad
  const failRange = firePlacedMissile(state, placed.pad!.id, 'player', padX + 2500, padY);
  assert.equal(failRange.ok, false);
  assert.equal(state.placedMissiles.length, 1, 'Pad should remain when fire fails range check');

  // Step 2: Fire from pad onto enemy tank 1200px away
  const targetX = padX + 1200;
  const targetY = padY;
  const targetUnit = createUnit(state, 'tank', 'enemy_1', targetX, targetY);
  state.units.push(targetUnit);

  const fired = firePlacedMissile(state, placed.pad!.id, 'player', targetX, targetY);
  assert.equal(fired.ok, true, fired.reason);
  assert.equal(state.placedMissiles.length, 0, 'Pad clears once missile launches');
  assert.equal(state.selectedMissileId, null);
  assert.equal(state.missiles.length, 1);
  assert.equal(state.missiles[0].startX, Math.round(padX));

  for (let i = 0; i < 60; i++) {
    stepSimulation(state, 0.05);
  }
  assert.equal(state.missiles.length, 0, 'Missile should detonate on reaching target');
  assert.equal(targetUnit.isDead, true, 'Missile AoE blast must destroy target unit');

  // Direct helper still works for missile_2 ($5M, 5000km range)
  const fired2 = launchMissile(state, 'missile_2', 'player', Math.min(state.worldWidth - 60, pCastle.x + 3200), pCastle.y);
  assert.equal(fired2.ok, true, fired2.reason);
  assert.equal(state.factionDollars.player, 6_000_000);
  assert.equal(MISSILE_BLUEPRINTS.missile_2.costDollars, 5_000_000);
});

test('allied base unit transfer requires non-hostile pact, removes sender unit and spawns at ally barracks in 0s', () => {
  const state = createInitialMatchState('playing', 'demo', 'AllyTransfer', 3, { mapSeed: 76767 });
  const allyBarracks = state.buildings.find((b) => b.faction === 'enemy_1' && b.kind === 'barracks')!;
  const myUnit = state.units.find((u) => u.faction === 'player' && !u.isDead)!;
  const myUnitId = myUnit.id;
  const myUnitKind = myUnit.kind;

  // Hostile ally rejects transfer
  const blocked = transferUnitsToAlliedBase(state, [myUnitId], allyBarracks.id, 'player');
  assert.equal(blocked.ok, false);

  // Sign alliance -> transfer succeeds in 0 seconds: removes original unit & spawns at ally barracks immediately
  state.factionResources.player = { water: 5000, wheat: 5000, wood: 5000, stone: 5000 };
  state.factionDollars.player = 200000;
  const signed = signDiplomacyPact(state, 'player', 'enemy_1', 'alliance_permanent');
  assert.equal(signed.ok, true);

  state.selectedUnitIds = [myUnitId];
  const enemyUnitsBefore = state.units.filter((u) => u.faction === 'enemy_1').length;
  const sent = transferUnitsToAlliedBase(state, [myUnitId], allyBarracks.id, 'player');
  assert.equal(sent.ok, true);
  assert.equal(sent.count, 1);

  // Zero-second instant transfer check (NO stepSimulation needed!)
  assert.equal(state.units.some((u) => u.id === myUnitId), false, 'Original sender unit must be removed immediately');
  assert.equal(state.selectedUnitIds.includes(myUnitId), false, 'Transferred unit must be cleared from selection');
  const enemyUnitsAfter = state.units.filter((u) => u.faction === 'enemy_1');
  assert.equal(enemyUnitsAfter.length, enemyUnitsBefore + 1, 'Ally army must receive spawned unit immediately in 0s');
  const spawnedAtAlly = enemyUnitsAfter[enemyUnitsAfter.length - 1];
  assert.equal(spawnedAtAlly.kind, myUnitKind);
  assert.ok(Math.hypot(spawnedAtAlly.x - allyBarracks.x, spawnedAtAlly.y - allyBarracks.y) < 150);
});

test('no default asphalt roads on start; gravel paths form only when building house, apartment, or quarry', () => {
  const state = createInitialMatchState('playing', 'demo', 'RoadCmd', 4, { mapSeed: 919293 });
  assert.equal(state.roads.length, 0, 'Matches must start with zero pre-generated roads');

  state.factionResources.player = { water: 5000, wheat: 5000, wood: 5000, stone: 5000 };
  state.factionDollars.player = 500_000;
  const pLayout = getFactionLayout(state, 'player');

  const findSpot = (kind: 'farm' | 'house' | 'quarry') => {
    for (let rad = 160; rad <= 460; rad += 35) {
      for (let ang = 0; ang < Math.PI * 2; ang += 0.3) {
        const cx = pLayout.castleX + Math.cos(ang) * rad;
        const cy = pLayout.castleY + Math.sin(ang) * rad;
        if (isValidBuildLocation(state, kind, 'player', cx, cy)) return { cx, cy };
      }
    }
    return null;
  };

  // Building a farm must NOT create any road
  const farmSpot = findSpot('farm');
  assert.ok(farmSpot);
  const fRes = placeBuilding(state, 'farm', 'player', farmSpot.cx, farmSpot.cy);
  assert.equal(fRes.ok, true);
  assert.equal(state.roads.length, 0, 'Farms should not spawn roads');

  // Building a house or quarry connects gravel paths to nearby friendly buildings
  const houseSpot = findSpot('house');
  assert.ok(houseSpot);
  const hRes = placeBuilding(state, 'house', 'player', houseSpot.cx, houseSpot.cy);
  assert.equal(hRes.ok, true);
  assert.ok(state.roads.length >= 1, 'House construction should generate connector path(s)');
  assert.equal(state.roads[0].width, 22);

  const roadsAfterHouse = state.roads.length;
  const quarrySpot = findSpot('quarry');
  assert.ok(quarrySpot);
  const qRes = placeBuilding(state, 'quarry', 'player', quarrySpot.cx, quarrySpot.cy);
  assert.equal(qRes.ok, true);
  assert.ok(state.roads.length > roadsAfterHouse, 'Quarry construction should generate connector path(s)');
});

test('bomber destroys tank in 2 shots, and tank destroys bomber in 1 shot', () => {
  const state = createInitialMatchState('playing', 'demo', 'BomberDuel', 3, { mapSeed: 81819 });
  const enemyTank = createUnit(state, 'tank', 'enemy_1', 2600, 1500);
  const enemyBomber = createUnit(state, 'bomber', 'enemy_1', 2900, 1500);
  state.units.push(enemyTank, enemyBomber);

  // Bomber shot #1 -> Tank survives with half HP
  state.projectiles.push({
    id: 'bomb_1',
    faction: 'player',
    kind: 'bomb',
    x: enemyTank.x,
    y: enemyTank.y,
    vx: 0,
    vy: 0,
    damage: UNIT_BLUEPRINTS.bomber.damage,
    radius: 6.5,
    ttl: 1,
    targetX: enemyTank.x,
    targetY: enemyTank.y,
  });
  stepSimulation(state, 0.03);
  assert.equal(enemyTank.isDead, false, 'Tank must survive 1st bomber shot');

  // Bomber shot #2 -> Tank destroyed
  state.projectiles.push({
    id: 'bomb_2',
    faction: 'player',
    kind: 'bomb',
    x: enemyTank.x,
    y: enemyTank.y,
    vx: 0,
    vy: 0,
    damage: UNIT_BLUEPRINTS.bomber.damage,
    radius: 6.5,
    ttl: 1,
    targetX: enemyTank.x,
    targetY: enemyTank.y,
  });
  stepSimulation(state, 0.03);
  assert.equal(enemyTank.isDead, true, 'Bomber must destroy Tank on 2nd shot');
  assert.equal(enemyTank.hp, 0);

  // Tank shell #1 -> Bomber destroyed in 1 shot explosively
  state.hitstopTimer = 0;
  state.projectiles.push({
    id: 'shell_vs_bomber',
    faction: 'player',
    kind: 'shell',
    x: enemyBomber.x,
    y: enemyBomber.y,
    vx: 0,
    vy: 0,
    damage: UNIT_BLUEPRINTS.tank.damage,
    radius: 7,
    ttl: 1,
    targetX: enemyBomber.x,
    targetY: enemyBomber.y,
  });
  stepSimulation(state, 0.03);
  assert.equal(enemyBomber.isDead, true, 'Tank must destroy Bomber in 1 shot');
  assert.equal(enemyBomber.hp, 0);
});

test('tank shells destroy farm & house in 1 shot, barracks in 4 shots, and castle in 10 shots', () => {
  const state = createInitialMatchState('playing', 'demo', 'SiegeTank', 3, { mapSeed: 82829 });
  const enemyFarm = state.buildings.find((b) => b.faction === 'enemy_1' && b.kind === 'farm')!;
  const enemyHouse = state.buildings.find((b) => b.faction === 'enemy_1' && b.kind === 'house')!;
  const enemyBarracks = state.buildings.find((b) => b.faction === 'enemy_1' && b.kind === 'barracks')!;
  const enemyCastle = state.buildings.find((b) => b.faction === 'enemy_1' && b.kind === 'castle')!;
  assert.ok(enemyFarm && enemyHouse && enemyBarracks && enemyCastle);

  const fireShellAt = (bx: number, by: number, tag: string) => {
    state.hitstopTimer = 0;
    state.projectiles.push({
      id: tag,
      faction: 'player',
      kind: 'shell',
      x: bx,
      y: by,
      vx: 0,
      vy: 0,
      damage: UNIT_BLUEPRINTS.tank.damage,
      radius: 7,
      ttl: 1,
      targetX: bx,
      targetY: by,
    });
    stepSimulation(state, 0.03);
  };

  // 1 shot -> Farm destroyed
  fireShellAt(enemyFarm.x, enemyFarm.y, 'sh_farm');
  assert.equal(state.buildings.some((b) => b.id === enemyFarm.id), false, 'Tank shell must destroy Farm in 1 shot');

  // 1 shot -> House destroyed
  fireShellAt(enemyHouse.x, enemyHouse.y, 'sh_house');
  assert.equal(state.buildings.some((b) => b.id === enemyHouse.id), false, 'Tank shell must destroy House in 1 shot');

  // 4 shots -> Barracks destroyed (survives 1..3, gone on 4th)
  for (let s = 1; s <= 3; s++) {
    fireShellAt(enemyBarracks.x, enemyBarracks.y, `sh_bar_${s}`);
    assert.equal(
      state.buildings.some((b) => b.id === enemyBarracks.id && b.hp > 0),
      true,
      `Barracks must survive tank shot #${s}`
    );
  }
  fireShellAt(enemyBarracks.x, enemyBarracks.y, 'sh_bar_4');
  assert.equal(state.buildings.some((b) => b.id === enemyBarracks.id), false, 'Tank shell must destroy Barracks on 4th shot');

  // 10 shots -> Castle destroyed (survives 1..9, gone on 10th)
  for (let s = 1; s <= 9; s++) {
    fireShellAt(enemyCastle.x, enemyCastle.y, `sh_cas_${s}`);
    assert.equal(
      state.buildings.some((b) => b.id === enemyCastle.id && b.hp > 0),
      true,
      `Castle must survive tank shot #${s}`
    );
  }
  fireShellAt(enemyCastle.x, enemyCastle.y, 'sh_cas_10');
  assert.equal(state.buildings.some((b) => b.id === enemyCastle.id), false, 'Tank shell must destroy Castle on 10th shot');
});

test('Guard (rifle_elite), Commando (rifle_diamond), and Scout (rifle_scout) fire 3-round bursts while rifle_square stays single-shot', () => {
  const burstKinds = ['rifle_elite', 'rifle_diamond', 'rifle_scout'] as const;

  for (const kind of burstKinds) {
    const state = createInitialMatchState('playing', 'demo', `Burst-${kind}`, 3, { mapSeed: 90101 });
    state.units = [];
    state.projectiles = [];
    const shooter = createUnit(state, kind, 'player', 2000, 1500);
    shooter.fireCooldown = 0;
    const target = createUnit(state, 'tank', 'enemy_1', 2140, 1500);
    state.units.push(shooter, target);

    const spawnedBullets = new Set<string>();
    let audioTriggers = 0;
    for (let step = 0; step < 15; step++) {
      const { events } = stepSimulation(state, 0.04);
      audioTriggers += events.filter((e) => e.type === 'rifle' && e.unitKind === kind).length;
      for (const prj of state.projectiles) {
        if (prj.faction === 'player' && prj.kind === 'bullet') {
          spawnedBullets.add(prj.id);
        }
      }
    }
    assert.equal(spawnedBullets.size, 3, `${kind} should fire 3 bullets per rapid burst volley`);
    assert.equal(audioTriggers, 1, `${kind} should trigger burst SFX cleanly once at volley start`);
  }

  // Regular rifle_square stays single-shot
  const sqState = createInitialMatchState('playing', 'demo', 'SingleSq', 3, { mapSeed: 90102 });
  sqState.units = [];
  sqState.projectiles = [];
  const sqShooter = createUnit(sqState, 'rifle_square', 'player', 2000, 1500);
  const sqTarget = createUnit(sqState, 'tank', 'enemy_1', 2140, 1500);
  sqState.units.push(sqShooter, sqTarget);

  const sqBullets = new Set<string>();
  for (let step = 0; step < 12; step++) {
    stepSimulation(sqState, 0.04);
    for (const prj of sqState.projectiles) {
      if (prj.faction === 'player' && prj.kind === 'bullet') {
        sqBullets.add(prj.id);
      }
    }
  }
  assert.equal(sqBullets.size, 1, 'rifle_square should fire single shot per volley');
});

test('wall and trench segments chain continuously along angled road-like paths with prevSegmentId and angle', () => {
  const state = createInitialMatchState('playing', 'demo', 'RoadFort', 3, { mapSeed: 90202 });
  state.factionResources.player = { water: 9999, wheat: 9999, wood: 9999, stone: 9999 };
  state.factionDollars.player = 500_000;
  const pLayout = getFactionLayout(state, 'player');

  const findOpenChainStart = (kind: 'wall' | 'trench', angle: number, stepLen: number) => {
    for (let rad = 280; rad <= 540; rad += 40) {
      for (let theta = -Math.PI; theta < Math.PI; theta += 0.25) {
        const sx = pLayout.castleX + Math.cos(theta) * rad;
        const sy = pLayout.castleY + Math.sin(theta) * rad;
        let allValid = true;
        for (let k = 0; k < 4; k++) {
          const cx = sx + Math.cos(angle) * (k * stepLen);
          const cy = sy + Math.sin(angle) * (k * stepLen);
          if (!isValidBuildLocation(state, kind, 'player', cx, cy)) {
            allValid = false;
            break;
          }
        }
        if (allValid) return { sx, sy };
      }
    }
    return null;
  };

  // Place chained diagonal 3D brown wall segments (34px spacing)
  const diagAngle = Math.PI / 4;
  const wallStart = findOpenChainStart('wall', diagAngle, 34);
  assert.ok(wallStart, 'Expected open territory spot for diagonal wall line');
  let prevWallId: string | null = null;
  for (let i = 0; i < 4; i++) {
    const wx = wallStart.sx + Math.cos(diagAngle) * (i * 34);
    const wy = wallStart.sy + Math.sin(diagAngle) * (i * 34);
    const res = placeBuilding(state, 'wall', 'player', wx, wy, true, {
      angle: diagAngle,
      prevSegmentId: prevWallId,
    });
    assert.equal(res.ok, true, `Wall segment ${i} failed: ${res.reason}`);
    assert.equal(res.building?.prevSegmentId, prevWallId);
    assert.ok(Math.abs((res.building?.angle ?? 0) - diagAngle) < 0.001);
    prevWallId = res.building!.id;
  }

  // Place chained curved/angled trenches (38px spacing)
  const tAngle = -Math.PI / 6;
  const trenchStart = findOpenChainStart('trench', tAngle, 38);
  assert.ok(trenchStart, 'Expected open territory spot for angled trench line');
  let prevTrenchId: string | null = null;
  for (let i = 0; i < 4; i++) {
    const tx = trenchStart.sx + Math.cos(tAngle) * (i * 38);
    const ty = trenchStart.sy + Math.sin(tAngle) * (i * 38);
    const res = placeBuilding(state, 'trench', 'player', tx, ty, true, {
      angle: tAngle,
      prevSegmentId: prevTrenchId,
    });
    assert.equal(res.ok, true, `Trench segment ${i} failed: ${res.reason}`);
    assert.equal(res.building?.prevSegmentId, prevTrenchId);
    assert.ok(Math.abs((res.building?.angle ?? 0) - tAngle) < 0.001);
    prevTrenchId = res.building!.id;
  }
});

test('organic wavy territory never overlaps rivals, restricts non-barracks inside borders, and lets barracks pioneer', () => {
  const state = createInitialMatchState('playing', 'demo', 'BorderCmd', 3, { mapSeed: 90303 });
  state.factionResources.player = { water: 9999, wheat: 9999, wood: 9999, stone: 9999 };
  state.factionDollars.player = 5_000_000;

  const pCastle = state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle')!;
  const eCastle = state.buildings.find((b) => b.faction === 'enemy_1' && b.kind === 'castle')!;

  // Organic wave check across polar angles
  const radii: number[] = [];
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
    radii.push(getHubOrganicRadius(CASTLE_TERRITORY_RADIUS, state.terrainSeed, pCastle.x, pCastle.y, a));
  }
  const minR = Math.min(...radii);
  const maxR = Math.max(...radii);
  assert.ok(maxR - minR > 60, `Territory contour must be organic & wavy, got range ${minR}..${maxR}`);

  // No point is inside two factions' territories simultaneously
  assert.equal(isPointInFactionTerritory(state, 'player', eCastle.x, eCastle.y), false);
  assert.equal(isPointInFactionTerritory(state, 'enemy_1', eCastle.x, eCastle.y), true);

  // Neutral spot ~920px from player castle: farm blocked, frontier barracks allowed!
  const midX = Math.max(200, Math.min(state.worldWidth - 200, pCastle.x + 880));
  const midY = pCastle.y;
  assert.equal(isPointInFactionTerritory(state, 'player', midX, midY), false);
  assert.equal(isValidBuildLocation(state, 'farm', 'player', midX, midY), false);

  let frontierSpot: { x: number; y: number } | null = null;
  for (let r = 740; r <= 960 && !frontierSpot; r += 30) {
    for (let a = -1.2; a <= 0.4; a += 0.2) {
      const fx = pCastle.x + Math.cos(a) * r;
      const fy = pCastle.y + Math.sin(a) * r;
      if (
        !isPointInFactionTerritory(state, 'player', fx, fy) &&
        canExpandFrontierBarracksAt(state, 'player', fx, fy) &&
        isValidBuildLocation(state, 'barracks', 'player', fx, fy)
      ) {
        frontierSpot = { x: fx, y: fy };
        break;
      }
    }
  }
  assert.ok(frontierSpot, 'Expected a valid neutral frontier spot for pioneer barracks');
  const bRes = placeBuilding(state, 'barracks', 'player', frontierSpot.x, frontierSpot.y);
  assert.equal(bRes.ok, true, bRes.reason);
  assert.equal(
    isPointInFactionTerritory(state, 'player', frontierSpot.x + 120, frontierSpot.y),
    true,
    'Frontier barracks must extend organic player territory outward'
  );
});

test('population gates farm/quarry workers and scales economy when understaffed', () => {
  const state = createInitialMatchState('playing', 'demo', 'PopWork', 3, { mapSeed: 90404 });
  state.factionResources.player = { water: 5000, wheat: 5000, wood: 5000, stone: 5000 };
  state.factionDollars.player = 500_000;
  const pCastle = state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle')!;

  const wf0 = computeFactionWorkforceStats(state.buildings, state.units, state.trainingQueue, 'player');
  assert.equal(wf0.workerPop, 3, 'Starter base has 1 farm = 3 workers');
  assert.equal(wf0.militaryPop, 5, 'Starter base has 5 combat units');
  assert.equal(wf0.usedPop, 8);
  assert.equal(wf0.workforceEfficiency, 1);

  // Fill remaining pop cap with units so freePop drops below WORKERS_PER_QUARRY (4)
  while (computeFactionWorkforceStats(state.buildings, state.units, state.trainingQueue, 'player').freePop >= 4) {
    state.units.push(createUnit(state, 'rifle_square', 'player', pCastle.x + 90, pCastle.y));
  }

  // Find valid spot inside territory; quarry should be rejected due to insufficient free population!
  let qSpot: { x: number; y: number } | null = null;
  for (let ang = 0; ang < Math.PI * 2; ang += 0.35) {
    const cx = pCastle.x + Math.cos(ang) * 280;
    const cy = pCastle.y + Math.sin(ang) * 280;
    if (isValidBuildLocation(state, 'quarry', 'player', cx, cy)) {
      qSpot = { x: cx, y: cy };
      break;
    }
  }
  assert.ok(qSpot);
  const blockedQuarry = placeBuilding(state, 'quarry', 'player', qSpot.x, qSpot.y);
  assert.equal(blockedQuarry.ok, false, 'Quarry must require 4 free population workers');

  // Building a house adds +6 popCap -> quarry now succeeds!
  let hSpot: { x: number; y: number } | null = null;
  for (let ang = 0.5; ang < Math.PI * 2; ang += 0.35) {
    const cx = pCastle.x + Math.cos(ang) * 320;
    const cy = pCastle.y + Math.sin(ang) * 320;
    if (isValidBuildLocation(state, 'house', 'player', cx, cy)) {
      hSpot = { x: cx, y: cy };
      break;
    }
  }
  assert.ok(hSpot);
  const houseOk = placeBuilding(state, 'house', 'player', hSpot.x, hSpot.y);
  assert.equal(houseOk.ok, true, houseOk.reason);
  houseOk.building!.buildProgress = 1;
  state.factionPopCap.player = computeFactionWorkforceStats(
    state.buildings,
    state.units,
    state.trainingQueue,
    'player'
  ).popCap;

  const okQuarry = placeBuilding(state, 'quarry', 'player', qSpot.x, qSpot.y);
  assert.equal(okQuarry.ok, true, okQuarry.reason);
});

test('auto-trade contracts execute sell when stock reaches threshold (e.g. 1000 -> sell 800), buy on low stock, and respect toggle/remove', () => {
  const state = createInitialMatchState('playing', 'demo', 'AutoTrader', 3, { mapSeed: 90505 });
  state.factionResources.player = { water: 500, wheat: 950, wood: 500, stone: 500 };
  state.factionDollars.player = 0;

  // Player registers: when wheat >= 1000, automatically sell 800
  const addedSell = upsertAutoTradeRule(state, 'player', {
    resource: 'wheat',
    side: 'sell',
    threshold: 1000,
    quantity: 800,
  });
  assert.equal(addedSell.ok, true);
  assert.ok(addedSell.rule);
  const sellRuleId = addedSell.rule!.id;

  // Below threshold (950 < 1000): should not fire yet
  processAutoTradeContracts(state);
  assert.equal(state.factionResources.player.wheat, 950);
  assert.equal(state.factionDollars.player, 0);

  // Reach threshold (1000 >= 1000): auto-sells 800 wheat -> leaves 200 and earns dollars
  state.factionResources.player.wheat = 1000;
  stepSimulation(state, 0.05);
  assert.ok(
    state.factionResources.player.wheat < 300,
    `Expected ~200 wheat after selling 800, got ${state.factionResources.player.wheat}`
  );
  assert.ok(state.factionDollars.player > 0, 'Expected dollars credited from auto-sell contract');
  assert.equal(addedSell.rule!.executionsCount, 1);

  // Pause toggle blocks further execution even when threshold is exceeded again
  assert.equal(toggleAutoTradeRule(state, 'player', sellRuleId), true);
  state.stats.elapsedSeconds += 5;
  state.factionResources.player.wheat = 1200;
  const dollarsAfterPause = state.factionDollars.player;
  processAutoTradeContracts(state);
  assert.equal(state.factionResources.player.wheat, 1200);
  assert.equal(state.factionDollars.player, dollarsAfterPause);

  // Auto-buy rule: when wood <= 100, buy 150 wood
  const addedBuy = upsertAutoTradeRule(state, 'player', {
    resource: 'wood',
    side: 'buy',
    threshold: 100,
    quantity: 150,
  });
  assert.equal(addedBuy.ok, true);
  state.factionDollars.player = 50000;
  state.factionResources.player.wood = 80;
  processAutoTradeContracts(state);
  assert.equal(state.factionResources.player.wood, 230);
  assert.ok(state.factionDollars.player < 50000);
  assert.equal(addedBuy.rule!.executionsCount, 1);

  // Delete rule cleans up list
  assert.equal(removeAutoTradeRule(state, 'player', sellRuleId), true);
  assert.equal(
    (state.factionAutoTradeRules?.player ?? []).some((r) => r.id === sellRuleId),
    false
  );
});

test('enemy AI factions have active auto-trade contracts and execute surplus sales & shortage buys automatically', () => {
  const state = createInitialMatchState('playing', 'demo', 'AiAutoTrade', 3, { mapSeed: 90606 });
  const e1Rules = state.factionAutoTradeRules?.enemy_1 ?? [];
  assert.ok(e1Rules.length >= 4, 'Enemy AI should spawn with automated market contracts');
  assert.ok(e1Rules.some((r) => r.side === 'sell' && r.enabled));
  assert.ok(e1Rules.some((r) => r.side === 'buy' && r.enabled));

  // Push enemy_1 wheat well above its sell threshold & wood below its buy threshold
  state.factionResources.enemy_1 = { water: 200, wheat: 1200, wood: 20, stone: 200 };
  state.factionDollars.enemy_1 = 5000;

  stepSimulation(state, 0.05);

  const wheatSellRule = e1Rules.find((r) => r.resource === 'wheat' && r.side === 'sell')!;
  const woodBuyRule = e1Rules.find((r) => r.resource === 'wood' && r.side === 'buy')!;
  assert.ok((wheatSellRule.executionsCount ?? 0) >= 1, 'Enemy AI auto-sell rule should execute');
  assert.ok((woodBuyRule.executionsCount ?? 0) >= 1, 'Enemy AI auto-buy rule should execute');
  assert.ok(state.factionResources.enemy_1.wheat < 1200);
  assert.ok(state.factionResources.enemy_1.wood > 20);
});

test('trenches can be placed anywhere on the map (neutral ground and enemy fronts) while respecting node/building collisions', () => {
  const state = createInitialMatchState('playing', 'demo', 'TrenchAnywhere', 3, { mapSeed: 90701 });
  state.factionDollars.player = 500_000;

  // Find a neutral point far outside own territory & not on any enemy territory, clear of nodes/buildings
  let neutralSpot: { x: number; y: number } | null = null;
  for (let y = 200; y < state.worldHeight - 200 && !neutralSpot; y += 90) {
    for (let x = 200; x < state.worldWidth - 200 && !neutralSpot; x += 90) {
      if (
        !isPointInFactionTerritory(state, 'player', x, y) &&
        !isPointInAnyEnemyTerritory(state, 'player', x, y) &&
        state.resourceNodes.every((n) => Math.hypot(n.x - x, n.y - y) > n.radius + 45) &&
        state.buildings.every((b) => Math.hypot(b.x - x, b.y - y) > 120)
      ) {
        neutralSpot = { x, y };
      }
    }
  }
  assert.ok(neutralSpot, 'Expected neutral spot outside own territory');
  assert.equal(isValidBuildLocation(state, 'house', 'player', neutralSpot!.x, neutralSpot!.y), false);
  assert.equal(isValidBuildLocation(state, 'trench', 'player', neutralSpot!.x, neutralSpot!.y), true);

  const neutralTrench = placeBuilding(state, 'trench', 'player', neutralSpot!.x, neutralSpot!.y, true);
  assert.equal(neutralTrench.ok, true, `Neutral trench failed: ${neutralTrench.reason}`);

  // Also test placing a trench inside enemy outer territory (away from enemy buildings/nodes)
  const eLayout = getFactionLayout(state, 'enemy_1');
  let enemyFrontSpot: { x: number; y: number } | null = null;
  for (let angle = 0; angle < Math.PI * 2 && !enemyFrontSpot; angle += 0.35) {
    const cx = eLayout.castleX + Math.cos(angle) * 420;
    const cy = eLayout.castleY + Math.sin(angle) * 420;
    if (
      cx >= 80 &&
      cx <= state.worldWidth - 80 &&
      cy >= 80 &&
      cy <= state.worldHeight - 80 &&
      isPointInAnyEnemyTerritory(state, 'player', cx, cy) &&
      state.resourceNodes.every((n) => Math.hypot(n.x - cx, n.y - cy) > n.radius + 45) &&
      state.buildings.every((b) => Math.hypot(b.x - cx, b.y - cy) > 110)
    ) {
      enemyFrontSpot = { x: cx, y: cy };
    }
  }
  assert.ok(enemyFrontSpot, 'Expected valid spot inside enemy outer territory');
  assert.equal(isValidBuildLocation(state, 'wall', 'player', enemyFrontSpot!.x, enemyFrontSpot!.y), false);
  assert.equal(isValidBuildLocation(state, 'trench', 'player', enemyFrontSpot!.x, enemyFrontSpot!.y), true);
  const frontTrench = placeBuilding(state, 'trench', 'player', enemyFrontSpot!.x, enemyFrontSpot!.y, true);
  assert.equal(frontTrench.ok, true, `Enemy-front trench failed: ${frontTrench.reason}`);

  // Still respects map margin & overlap with existing trench <24px
  assert.equal(isValidBuildLocation(state, 'trench', 'player', 20, 20), false);
  assert.equal(isValidBuildLocation(state, 'trench', 'player', neutralSpot!.x + 8, neutralSpot!.y + 8), false);
});

test('flag_bearer dynamically increases territory area when moving forward and shrinks it when retreating or killed', () => {
  const state = createInitialMatchState('playing', 'demo', 'FlagBearerTerr', 3, { mapSeed: 90702 });
  state.units = [];
  const pLayout = getFactionLayout(state, 'player');
  const pCastle = state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle')!;

  const baseArea = computeFactionTerritoryArea(state, 'player', 96);

  // Spawn Flag-Bearer near home castle
  const fb = createUnit(state, 'flag_bearer', 'player', pCastle.x + pLayout.dirX * 120, pCastle.y + pLayout.dirY * 120);
  state.units.push(fb);
  const radiusAtHome = computeFlagBearerRadius(state, fb);

  // Move Flag-Bearer forward past the home castle border (aiming toward map center, away from enemies)
  const towardCenterAngle = Math.atan2(state.worldHeight * 0.5 - pCastle.y, state.worldWidth * 0.5 - pCastle.x);
  fb.x = Math.max(200, Math.min(state.worldWidth - 200, pCastle.x + Math.cos(towardCenterAngle) * 780));
  fb.y = Math.max(200, Math.min(state.worldHeight - 200, pCastle.y + Math.sin(towardCenterAngle) * 780));

  const radiusForward = computeFlagBearerRadius(state, fb);
  assert.ok(radiusForward > radiusAtHome, 'Flag-Bearer radius must grow when advancing forward');
  assert.equal(isPointInFactionTerritory(state, 'player', fb.x, fb.y), true, 'Flag-Bearer forward position becomes own territory');

  const forwardArea = computeFactionTerritoryArea(state, 'player', 96);
  assert.ok(forwardArea > baseArea, `Expected forward territory (${forwardArea}) > baseline (${baseArea})`);

  // Advance even deeper forward -> territory expands even more
  fb.x = Math.max(200, Math.min(state.worldWidth - 200, pCastle.x + Math.cos(towardCenterAngle) * 1150));
  fb.y = Math.max(200, Math.min(state.worldHeight - 200, pCastle.y + Math.sin(towardCenterAngle) * 1150));
  const deepForwardArea = computeFactionTerritoryArea(state, 'player', 96);
  assert.ok(
    deepForwardArea > forwardArea,
    `Expected deeper forward area (${deepForwardArea}) > mid-forward area (${forwardArea})`
  );

  // Retreat Flag-Bearer backward toward home castle -> radius and territory area shrink back down
  fb.x = pCastle.x + Math.cos(towardCenterAngle) * 280;
  fb.y = pCastle.y + Math.sin(towardCenterAngle) * 280;
  const radiusRetreated = computeFlagBearerRadius(state, fb);
  const retreatedArea = computeFactionTerritoryArea(state, 'player', 96);
  assert.ok(radiusRetreated < radiusForward, 'Flag-Bearer radius must shrink when retreating backward');
  assert.ok(
    retreatedArea < deepForwardArea,
    `Expected retreated territory (${retreatedArea}) < forward territory (${deepForwardArea})`
  );

  // Kill Flag-Bearer while far forward -> territory reverts immediately to baseline
  fb.x = Math.max(200, Math.min(state.worldWidth - 200, pCastle.x + Math.cos(towardCenterAngle) * 950));
  fb.y = Math.max(200, Math.min(state.worldHeight - 200, pCastle.y + Math.sin(towardCenterAngle) * 950));
  fb.isDead = true;
  fb.hp = 0;
  const deadArea = computeFactionTerritoryArea(state, 'player', 96);
  assert.equal(deadArea, baseArea, 'Killed Flag-Bearer must stop projecting territory immediately');
});

test('flag_bearer can plant a permanent flag that locks expanded territory until destroyed by enemies', () => {
  const state = createInitialMatchState('playing', 'demo', 'PlantedBannerTest', 3, { mapSeed: 90703 });
  state.units = [];
  const pCastle = state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle')!;
  const baseArea = computeFactionTerritoryArea(state, 'player', 96);

  const towardCenterAngle = Math.atan2(
    state.worldHeight * 0.5 - pCastle.y,
    state.worldWidth * 0.5 - pCastle.x
  );
  // Find an open forward point free of resource nodes/buildings
  let fx = pCastle.x + Math.cos(towardCenterAngle) * 960;
  let fy = pCastle.y + Math.sin(towardCenterAngle) * 960;
  for (let dist = 900; dist <= 1200; dist += 40) {
    const cx = Math.max(200, Math.min(state.worldWidth - 200, pCastle.x + Math.cos(towardCenterAngle) * dist));
    const cy = Math.max(200, Math.min(state.worldHeight - 200, pCastle.y + Math.sin(towardCenterAngle) * dist));
    if (
      state.resourceNodes.every((n) => Math.hypot(n.x - cx, n.y - cy) > n.radius + 30) &&
      state.buildings.every((b) => Math.hypot(b.x - cx, b.y - cy) > 100)
    ) {
      fx = cx;
      fy = cy;
      break;
    }
  }

  const fb = createUnit(state, 'flag_bearer', 'player', fx, fy);
  state.units.push(fb);

  // Clicking on the banner or soldier selects the Flag-Bearer
  const hit = findFriendlyUnitAt(state, fb.x + 12, fb.y - 14, 'player', 10);
  assert.equal(hit?.id, fb.id, 'Clicking flag banner should select the flag_bearer unit');

  const areaBeforePlant = computeFactionTerritoryArea(state, 'player', 96);
  assert.ok(areaBeforePlant > baseArea);

  const plantRes = plantFlagFromBearer(state, fb.id, 'player');
  assert.equal(plantRes.ok, true, plantRes.reason);
  assert.ok(plantRes.building);
  assert.equal(plantRes.building!.kind, 'planted_flag');
  assert.equal(state.units.some((u) => u.id === fb.id), false, 'Flag-Bearer should convert into planted flag');

  // Territory area remains locked at the exact expanded size across simulation steps
  const areaAfterPlant = computeFactionTerritoryArea(state, 'player', 96);
  assert.equal(areaAfterPlant, areaBeforePlant, 'Planted flag must preserve exact expanded territory area');

  for (let i = 0; i < 10; i++) {
    stepSimulation(state, 0.05);
  }
  const areaAfterSim = computeFactionTerritoryArea(state, 'player', 96);
  assert.equal(areaAfterSim, areaAfterPlant, 'Planted flag territory must stay fixed over time');

  // Enemy tank shell destroys the planted flag -> territory shrinks back to baseline!
  const flagBld = plantRes.building!;
  state.projectiles.push({
    id: 'enemy_shell_flag',
    faction: 'enemy_1',
    kind: 'shell',
    x: flagBld.x,
    y: flagBld.y,
    vx: 0,
    vy: 0,
    damage: UNIT_BLUEPRINTS.tank.damage,
    radius: 7,
    ttl: 1,
    targetX: flagBld.x,
    targetY: flagBld.y,
  });
  stepSimulation(state, 0.03);

  assert.equal(
    state.buildings.some((b) => b.id === flagBld.id),
    false,
    'Destroyed planted_flag must be removed from buildings'
  );
  const areaAfterDestruction = computeFactionTerritoryArea(state, 'player', 96);
  assert.ok(
    areaAfterDestruction < areaAfterPlant,
    `Territory must shrink after enemy destroys planted_flag (${areaAfterDestruction} < ${areaAfterPlant})`
  );
  assert.equal(areaAfterDestruction, baseArea);
});

test('flag_bearer can build a secondary castle that stays valid even if destroyed while main castle stands', () => {
  const state = createInitialMatchState('playing', 'demo', 'FlagCastleTest', 3, { mapSeed: 90704 });
  state.units = [];
  const pCastle = state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle')!;
  const towardCenterAngle = Math.atan2(
    state.worldHeight * 0.5 - pCastle.y,
    state.worldWidth * 0.5 - pCastle.x
  );

  let cx = pCastle.x + Math.cos(towardCenterAngle) * 1050;
  let cy = pCastle.y + Math.sin(towardCenterAngle) * 1050;
  for (let dist = 950; dist <= 1350; dist += 50) {
    const tx = Math.max(200, Math.min(state.worldWidth - 200, pCastle.x + Math.cos(towardCenterAngle) * dist));
    const ty = Math.max(200, Math.min(state.worldHeight - 200, pCastle.y + Math.sin(towardCenterAngle) * dist));
    if (
      !isPointInAnyEnemyTerritory(state, 'player', tx, ty) &&
      state.resourceNodes.every((n) => Math.hypot(n.x - tx, n.y - ty) > n.radius + 50) &&
      state.buildings.every((b) => Math.hypot(b.x - tx, b.y - ty) > 220)
    ) {
      cx = tx;
      cy = ty;
      break;
    }
  }

  const fb = createUnit(state, 'flag_bearer', 'player', cx, cy);
  state.units.push(fb);

  // Insufficient funds fails clearly
  state.factionDollars.player = 0;
  const failRes = buildCastleFromBearer(state, fb.id, 'player');
  assert.equal(failRes.ok, false);
  assert.equal(state.units.some((u) => u.id === fb.id), true);

  // Provide exact required dollars & materials
  state.factionDollars.player = FLAG_CASTLE_DOLLAR_COST;
  state.factionResources.player.wood = FLAG_CASTLE_WOOD_COST;
  state.factionResources.player.stone = FLAG_CASTLE_STONE_COST;

  const okRes = buildCastleFromBearer(state, fb.id, 'player');
  assert.equal(okRes.ok, true, okRes.reason);
  assert.ok(okRes.building);
  assert.equal(okRes.building!.kind, 'castle');
  assert.equal(state.factionDollars.player, 0);
  assert.equal(isPointInFactionTerritory(state, 'player', cx + 300, cy), true);
  assert.equal(getLivingCastlesCount(state), 4, 'Living castle factions should still count 4 commanders');

  // If the new forward castle is destroyed while the main castle is still alive, player is NOT defeated!
  okRes.building!.hp = 0;
  stepSimulation(state, 0.03);
  assert.equal(state.phase, 'playing');
  assert.equal(state.outcome, 'none');
  assert.ok(state.buildings.some((b) => b.id === pCastle.id && b.hp > 0));
});

test('12-enemy full simulation steps 120 ticks swiftly without frame stalls', () => {
  const state = createInitialMatchState('playing', 'demo', 'PerfCmd', 12, { mapSeed: 991199 });
  const t0 = performance.now();
  for (let i = 0; i < 120; i++) {
    stepSimulation(state, 0.05);
  }
  const elapsedMs = performance.now() - t0;
  assert.ok(elapsedMs < 1500, `Expected 120 simulation ticks with 12 enemies under 1500ms, got ${elapsedMs.toFixed(1)}ms`);
});







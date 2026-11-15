import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BREATHING_PHASE_SECONDS,
  MAX_ENEMIES,
  MIN_LIVE_ENEMIES,
  createInitialMatchState,
  issueMoveArcCommand,
  placeBuilding,
  queueUnitTraining,
  stepSimulation,
} from './rtsEngine';

test('demo mode supports custom enemy count up to 12 with dynamic arena sizing', () => {
  const state = createInitialMatchState('playing', 'demo', 'TestCommander', 12);
  assert.equal(state.phase, 'playing');
  assert.equal(state.demoPlayerName, 'TestCommander');
  assert.equal(state.activeEnemyFactions.length, MAX_ENEMIES);
  assert.equal(state.stats.enemyCount, 12);
  assert.equal(state.stats.enemyCastlesAlive, 12);
  assert.ok(state.worldWidth >= 4600 && state.worldHeight >= 2800);

  assert.ok(state.buildings.some((b) => b.faction === 'player' && b.kind === 'castle'));
  for (const rival of state.activeEnemyFactions) {
    assert.ok(state.buildings.some((b) => b.faction === rival && b.kind === 'castle'));
    assert.ok(state.units.some((u) => u.faction === rival));
  }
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

test('placing a house deducts wood & stone and increases player pop cap once built', () => {
  const state = createInitialMatchState('playing', 'demo', 'Builder', 3);
  const startCap = state.factionPopCap.player;
  const startWood = state.factionResources.player.wood;
  const startStone = state.factionResources.player.stone;

  const res = placeBuilding(state, 'house', 'player', 660, state.worldHeight - 460);
  assert.equal(res.ok, true);
  assert.ok(state.factionResources.player.wood < startWood);
  assert.ok(state.factionResources.player.stone < startStone);

  for (let i = 0; i < 50; i++) {
    stepSimulation(state, 0.05);
  }
  assert.ok(state.factionPopCap.player > startCap);
});

test('barracks queues armed troops and deploys them into tactical curved arcs', () => {
  const state = createInitialMatchState('playing', 'demo', 'Captain', 3);
  const startUnits = state.units.filter((u) => u.faction === 'player').length;

  const q = queueUnitTraining(state, 'rifle_square', 'player', 2);
  assert.equal(q.ok, true);
  assert.equal(q.queued, 2);

  for (let i = 0; i < 120; i++) {
    stepSimulation(state, 0.05);
  }

  const playerUnits = state.units.filter((u) => u.faction === 'player' && !u.isDead);
  assert.ok(playerUnits.length >= startUnits + 2);

  issueMoveArcCommand(
    state,
    playerUnits.map((u) => u.id),
    1150,
    920,
    'player'
  );
  const movedUnits = state.units.filter((u) => u.faction === 'player' && u.hasMoveOrder);
  assert.ok(movedUnits.length >= 2);
  assert.ok(state.tacticalArcs.some((a) => a.faction === 'player'));
});

test('breathing phase gives calm buildup before rapid hard AI escalation', () => {
  const state = createInitialMatchState('playing', 'demo', 'Strategist', 3);
  // Step 15 seconds inside breathing phase -> AI builds/trains, 0 attack waves yet
  for (let i = 0; i < 300; i++) {
    stepSimulation(state, 0.05);
  }
  assert.equal(state.stats.tensionPhase, 'breathing');
  assert.ok(state.stats.breathingRemainingSec > 0);
  for (const rival of state.activeEnemyFactions) {
    assert.equal(state.aiWaveCounts[rival], 0, 'AI must not launch waves during breathing phase');
  }

  // Advance past breathing phase (42s+) into skirmish/intense escalation
  state.stats.elapsedSeconds = BREATHING_PHASE_SECONDS + 1;
  for (let i = 0; i < 160; i++) {
    stepSimulation(state, 0.05);
  }
  assert.notEqual(state.stats.tensionPhase, 'breathing');
  for (const rival of state.activeEnemyFactions) {
    assert.ok(state.aiWaveCounts[rival] >= 1, `Expected rival ${rival} to launch waves after breathing phase`);
  }
});

test('victory requires destroying all active rival castles', () => {
  const state = createInitialMatchState('playing', 'demo', 'Conqueror', 4);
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
  const liveState = createInitialMatchState('playing', 'live', 'LiveCmd', 3);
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

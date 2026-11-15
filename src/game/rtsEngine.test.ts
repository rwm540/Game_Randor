import test from 'node:test';
import assert from 'node:assert/strict';
import { CREST_OPTIONS } from './crests';
import {
  BREATHING_PHASE_SECONDS,
  MAX_ENEMIES,
  MIN_LIVE_ENEMIES,
  createInitialMatchState,
  getArenaDimensions,
  getFactionLayout,
  issueMoveArcCommand,
  placeBuilding,
  queueUnitTraining,
  stepSimulation,
} from './rtsEngine';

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

test('difficulty presets scale rival starting reserves', () => {
  const normal = createInitialMatchState('playing', 'demo', 'P1', 3, { difficulty: 'normal', mapSeed: 777 });
  const brutal = createInitialMatchState('playing', 'demo', 'P1', 3, { difficulty: 'brutal', mapSeed: 777 });

  assert.equal(normal.difficulty, 'normal');
  assert.equal(brutal.difficulty, 'brutal');
  assert.ok(brutal.factionResources.enemy_1.wood > normal.factionResources.enemy_1.wood);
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

test('breathing phase gives calm buildup before rapid hard AI escalation', () => {
  const state = createInitialMatchState('playing', 'demo', 'Strategist', 3, { mapSeed: 123456 });
  for (let i = 0; i < 300; i++) {
    stepSimulation(state, 0.05);
  }
  assert.equal(state.stats.tensionPhase, 'breathing');
  assert.ok(state.stats.breathingRemainingSec > 0);
  for (const rival of state.activeEnemyFactions) {
    assert.equal(state.aiWaveCounts[rival], 0, 'AI must not launch waves during breathing phase');
  }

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

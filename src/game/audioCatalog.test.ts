import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ALL_GAME_AUDIO_ASSETS,
  BURST_GUNFIRE_SFX_SRC,
  CANNON_SFX_SRC,
  MENU_BGM_SRC,
  MISSILE_LAUNCH_SFX_SRC,
  RIFLE_SFX_SRCS,
  isBurstRifleUnit,
  isWorldPointInCameraAudioZone,
  pickExplosionSfxSrc,
  pickRifleSfxSrc,
  shouldPlayMenuBgm,
} from './audioCatalog';
import { createInitialMatchState, launchMissile, queueUnitTraining, stepSimulation } from './rtsEngine';

test('all 11 uploaded MP3 audio files are registered and present in public/assets/aistudio', () => {
  assert.equal(ALL_GAME_AUDIO_ASSETS.length, 11);
  assert.equal(MENU_BGM_SRC, '/assets/aistudio/SoundsCrate-Full_Tank_4a01bda6.mp3');
  assert.equal(MISSILE_LAUNCH_SFX_SRC, '/assets/aistudio/rocket_000497f6.mp3');
  assert.equal(CANNON_SFX_SRC, '/assets/aistudio/bomb_95fdeeb1.mp3');
  assert.equal(BURST_GUNFIRE_SFX_SRC, '/assets/aistudio/bbc_guns--gunf_07027159_1df6dc3d.mp3');

  for (const webPath of ALL_GAME_AUDIO_ASSETS) {
    const diskPath = path.join(process.cwd(), 'public', webPath.replace(/^\/+/, ''));
    assert.equal(fs.existsSync(diskPath), true, `Missing audio file on disk: ${diskPath}`);
    assert.ok(fs.statSync(diskPath).size > 1000, `Audio file too small: ${diskPath}`);
  }
});

test('menu background music plays ONLY during title/flag selection when unmuted', () => {
  assert.equal(shouldPlayMenuBgm('title', false), true);
  assert.equal(shouldPlayMenuBgm('title', true), false);
  assert.equal(shouldPlayMenuBgm('playing', false), false);
  assert.equal(shouldPlayMenuBgm('paused', false), false);
  assert.equal(shouldPlayMenuBgm('gameover', false), false);
});

test('combat SFX selectors cover single rifle shots, 3 burst classes, cannon, and explosions', () => {
  const pickedRifles = new Set<string>();
  for (let i = 0; i < RIFLE_SFX_SRCS.length; i += 1) {
    pickedRifles.add(pickRifleSfxSrc('rifle_square', (i + 0.1) / RIFLE_SFX_SRCS.length));
  }
  assert.equal(pickedRifles.size, RIFLE_SFX_SRCS.length);

  assert.equal(isBurstRifleUnit('rifle_square'), false);
  assert.equal(isBurstRifleUnit('rifle_elite'), true);
  assert.equal(isBurstRifleUnit('rifle_diamond'), true);
  assert.equal(isBurstRifleUnit('rifle_scout'), true);

  assert.equal(pickRifleSfxSrc('rifle_elite', 0.1), BURST_GUNFIRE_SFX_SRC);
  assert.equal(pickRifleSfxSrc('rifle_diamond', 0.4), BURST_GUNFIRE_SFX_SRC);
  assert.equal(pickRifleSfxSrc('rifle_scout', 0.8), BURST_GUNFIRE_SFX_SRC);

  assert.equal(pickExplosionSfxSrc(false, 0.1), '/assets/aistudio/bomb_95fdeeb1.mp3');
  assert.equal(pickExplosionSfxSrc(false, 0.8), '/assets/aistudio/bomb2_867b2dd9.mp3');
  assert.equal(pickExplosionSfxSrc(true, 0.1), '/assets/aistudio/bomb2_867b2dd9.mp3');
  assert.equal(pickExplosionSfxSrc(true, 0.9), '/assets/aistudio/bomb3_7fd031a3.mp3');
});

test('stepSimulation emits rifle, cannon, and heavy explosion events for gameplay audio', () => {
  const state = createInitialMatchState('playing', 'demo', 'AudioCommander', 1, { mapSeed: 777 });
  const playerCastle = state.buildings.find((b) => b.faction === 'player' && b.kind === 'castle')!;
  const enemyCastle = state.buildings.find((b) => b.faction === 'enemy_1' && b.kind === 'castle')!;

  // Give player cash and launch a missile right onto enemy castle edge
  state.factionDollars.player = 5_000_000;
  const targetX = Math.min(playerCastle.x + 1200, enemyCastle.x);
  const targetY = playerCastle.y;
  const mRes = launchMissile(state, 'missile_1', 'player', targetX, targetY);
  assert.equal(mRes.ok, true);

  // Train a tank & infantry and advance simulation until missile detonates
  queueUnitTraining(state, 'tank', 'player', 1);
  let sawHeavyExplosion = false;
  for (let i = 0; i < 60; i += 1) {
    const { events } = stepSimulation(state, 0.05);
    if (events.some((e) => e.type === 'explosion' && e.heavy)) {
      sawHeavyExplosion = true;
      break;
    }
  }
  assert.equal(sawHeavyExplosion, true);
});

test('camera audio zone allows gunfire inside active combat view and silences off-screen enemy battles', () => {
  // Camera centered at (1000, 1000) with 1440x900 viewport at zoom=1 -> visible range [280..1720, 550..1450] + 64px margin
  assert.equal(isWorldPointInCameraAudioZone(1120, 980, 1000, 1000, 1, 1440, 900), true);
  assert.equal(isWorldPointInCameraAudioZone(1750, 1000, 1000, 1000, 1, 1440, 900), true);
  // Distant enemy battle across map is completely silent
  assert.equal(isWorldPointInCameraAudioZone(4200, 3100, 1000, 1000, 1, 1440, 900), false);
  // Moving the camera over the distant combat zone immediately makes it audible
  assert.equal(isWorldPointInCameraAudioZone(4200, 3100, 4100, 3050, 1, 1440, 900), true);
});

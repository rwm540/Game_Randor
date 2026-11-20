import type { GamePhase, UnitKind } from './types';

export const MENU_BGM_SRC = '/assets/aistudio/SoundsCrate-Full_Tank_4a01bda6.mp3';

export const RIFLE_SFX_SRCS = [
  '/assets/aistudio/SoundsCrate-Gun_Shot_19_ff37541d.mp3',
  '/assets/aistudio/SoundsCrate-8-Bit_Gun_Shot_1_7e9ffa90.mp3',
  '/assets/aistudio/SoundsCrate-8-Bit_Gun_Shot_2_ffad7d31.mp3',
  '/assets/aistudio/SoundsCrate-Gun_Shot_10_0d522ad4.mp3',
  '/assets/aistudio/SoundsCrate-Gun_Shot_18_c23d0d03.mp3',
] as const;

export const BURST_GUNFIRE_SFX_SRC =
  '/assets/aistudio/bbc_guns--gunf_07027159_1df6dc3d.mp3';

export const MISSILE_LAUNCH_SFX_SRC = '/assets/aistudio/rocket_000497f6.mp3';

export const CANNON_SFX_SRC = '/assets/aistudio/bomb_95fdeeb1.mp3';

export const EXPLOSION_LIGHT_SFX_SRCS = [
  '/assets/aistudio/bomb_95fdeeb1.mp3',
  '/assets/aistudio/bomb2_867b2dd9.mp3',
] as const;

export const EXPLOSION_HEAVY_SFX_SRCS = [
  '/assets/aistudio/bomb2_867b2dd9.mp3',
  '/assets/aistudio/bomb3_7fd031a3.mp3',
] as const;

export const GAMEPLAY_SFX_SRCS = [
  ...RIFLE_SFX_SRCS,
  BURST_GUNFIRE_SFX_SRC,
  MISSILE_LAUNCH_SFX_SRC,
  CANNON_SFX_SRC,
  '/assets/aistudio/bomb2_867b2dd9.mp3',
  '/assets/aistudio/bomb3_7fd031a3.mp3',
] as const;

export const ALL_GAME_AUDIO_ASSETS = Array.from(
  new Set([MENU_BGM_SRC, ...GAMEPLAY_SFX_SRCS])
);

export function shouldPlayMenuBgm(phase: GamePhase, muted: boolean): boolean {
  return phase === 'title' && !muted;
}

export function isBurstRifleUnit(unitKind?: UnitKind): boolean {
  return (
    unitKind === 'rifle_elite' ||
    unitKind === 'rifle_diamond' ||
    unitKind === 'rifle_scout'
  );
}

export function pickRifleSfxSrc(
  unitKind?: UnitKind,
  randomValue = Math.random()
): string {
  const clamped = Math.max(0, Math.min(0.999999, randomValue));
  if (isBurstRifleUnit(unitKind)) {
    return BURST_GUNFIRE_SFX_SRC;
  }
  const idx = Math.floor(clamped * RIFLE_SFX_SRCS.length);
  return RIFLE_SFX_SRCS[idx] ?? RIFLE_SFX_SRCS[0];
}

export function pickExplosionSfxSrc(
  heavy = false,
  randomValue = Math.random()
): string {
  const clamped = Math.max(0, Math.min(0.999999, randomValue));
  const pool = heavy ? EXPLOSION_HEAVY_SFX_SRCS : EXPLOSION_LIGHT_SFX_SRCS;
  const idx = Math.floor(clamped * pool.length);
  return pool[idx] ?? pool[0];
}

export function isWorldPointInCameraAudioZone(
  x: number,
  y: number,
  camX: number,
  camY: number,
  zoom: number,
  viewW: number,
  viewH: number,
  margin = 64
): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  if (!Number.isFinite(viewW) || !Number.isFinite(viewH) || viewW <= 0 || viewH <= 0) {
    return false;
  }
  const safeZoom = Math.max(0.2, zoom);
  const halfW = viewW / (2 * safeZoom) + margin;
  const halfH = viewH / (2 * safeZoom) + margin;
  return Math.abs(x - camX) <= halfW && Math.abs(y - camY) <= halfH;
}

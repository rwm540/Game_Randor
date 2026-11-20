import {
  CANNON_SFX_SRC,
  GAMEPLAY_SFX_SRCS,
  MENU_BGM_SRC,
  MISSILE_LAUNCH_SFX_SRC,
  pickExplosionSfxSrc,
  pickRifleSfxSrc,
  shouldPlayMenuBgm,
} from './audioCatalog';
import type { GamePhase, UnitKind } from './types';

type SfxCategory = 'rifle' | 'cannon' | 'missile_launch' | 'explosion';

class GameAudio {
  private ctx: AudioContext | null = null;
  private combatGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private muted = false;
  private currentPhase: GamePhase = 'title';

  private menuAudio: HTMLAudioElement | null = null;
  private pendingMenuPlay = false;

  private sfxBuffers = new Map<string, AudioBuffer>();
  private loadingBuffers = new Set<string>();
  private sfxPreloadStarted = false;
  private lastPlayedAt: Record<SfxCategory, number> = {
    rifle: 0,
    cannon: 0,
    missile_launch: 0,
    explosion: 0,
  };
  private activeSfxVoices = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public getCurrentPhase(): GamePhase {
    return this.currentPhase;
  }

  public isMenuMusicPlaying(): boolean {
    return Boolean(this.menuAudio && !this.menuAudio.paused && !this.muted && this.currentPhase === 'title');
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (this.uiGain && this.ctx) {
      this.uiGain.gain.setValueAtTime(this.muted ? 0 : 1, this.ctx.currentTime);
    }
    if (this.combatGain && this.ctx) {
      this.combatGain.gain.setValueAtTime(
        !this.muted && this.currentPhase === 'playing' ? 1 : 0,
        this.ctx.currentTime
      );
    }
    this.syncMenuMusic(this.currentPhase);
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ensureContext(allowWhenPausedOrTitle = false): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!allowWhenPausedOrTitle && this.currentPhase !== 'playing') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.combatGain = this.ctx.createGain();
      this.combatGain.gain.value = !this.muted && this.currentPhase === 'playing' ? 1 : 0;
      this.combatGain.connect(this.ctx.destination);

      this.uiGain = this.ctx.createGain();
      this.uiGain.gain.value = this.muted ? 0 : 1;
      this.uiGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureMenuAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
    if (!this.menuAudio) {
      const audio = new Audio(MENU_BGM_SRC);
      audio.loop = true;
      audio.volume = 0.35;
      audio.preload = 'auto';
      const retryPendingPlay = () => {
        if (this.pendingMenuPlay && shouldPlayMenuBgm(this.currentPhase, this.muted) && audio.paused) {
          audio
            .play()
            .then(() => {
              this.pendingMenuPlay = false;
            })
            .catch(() => {
              this.pendingMenuPlay = true;
            });
        }
      };
      audio.addEventListener('canplay', retryPendingPlay);
      audio.addEventListener('canplaythrough', retryPendingPlay);
      this.menuAudio = audio;
    }
    return this.menuAudio;
  }

  public syncMenuMusic(phase: GamePhase): void {
    this.currentPhase = phase;

    if (this.combatGain && this.ctx) {
      this.combatGain.gain.setValueAtTime(
        !this.muted && phase === 'playing' ? 1 : 0,
        this.ctx.currentTime
      );
    }

    const menuAudio = this.ensureMenuAudio();
    if (!menuAudio) return;

    if (shouldPlayMenuBgm(phase, this.muted)) {
      if (menuAudio.paused) {
        this.pendingMenuPlay = true;
        const playPromise = menuAudio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              this.pendingMenuPlay = false;
            })
            .catch(() => {
              // Browser blocked autoplay before first gesture; unlocked immediately on user interaction or canplay
              this.pendingMenuPlay = true;
            });
        }
      } else {
        this.pendingMenuPlay = false;
      }
    } else {
      this.pendingMenuPlay = false;
      if (!menuAudio.paused) {
        menuAudio.pause();
      }
      if (phase !== 'title') {
        try {
          menuAudio.currentTime = 0;
        } catch {
          // ignore media seek errors before metadata is ready
        }
      }
    }
  }

  public unlockFromGesture(): void {
    if (typeof window === 'undefined') return;
    if (!this.muted) {
      const ctx = this.ensureContext(true);
      if (ctx) {
        this.preloadGameplaySfx(ctx);
      }
    }
    if (shouldPlayMenuBgm(this.currentPhase, this.muted)) {
      const menuAudio = this.ensureMenuAudio();
      if (menuAudio && menuAudio.paused) {
        this.pendingMenuPlay = true;
        const playPromise = menuAudio.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => {
              this.pendingMenuPlay = false;
            })
            .catch(() => {
              this.pendingMenuPlay = true;
            });
        }
      }
    }
  }

  public preloadGameplaySfx(existingCtx?: AudioContext | null): void {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
    const ctx = existingCtx ?? this.ensureContext(true);
    if (!ctx) return;
    if (this.sfxPreloadStarted && this.sfxBuffers.size === GAMEPLAY_SFX_SRCS.length) return;
    this.sfxPreloadStarted = true;

    for (const src of GAMEPLAY_SFX_SRCS) {
      if (this.sfxBuffers.has(src) || this.loadingBuffers.has(src)) continue;
      this.loadingBuffers.add(src);
      fetch(src)
        .then((res) => {
          if (!res.ok) throw new Error(`Audio fetch failed: ${res.status}`);
          return res.arrayBuffer();
        })
        .then((buf) => ctx.decodeAudioData(buf))
        .then((decoded) => {
          this.sfxBuffers.set(src, decoded);
        })
        .catch(() => {
          // ignore transient decode errors; HTMLAudio fallback remains available
        })
        .finally(() => {
          this.loadingBuffers.delete(src);
        });
    }
  }

  private playCombatSample(
    category: SfxCategory,
    src: string,
    volume: number,
    cooldownMs: number,
    rateMin = 0.95,
    rateMax = 1.05
  ): void {
    if (this.muted || this.currentPhase !== 'playing' || typeof window === 'undefined') return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastPlayedAt[category] < cooldownMs) return;
    if (this.activeSfxVoices >= 12) return;
    this.lastPlayedAt[category] = nowMs;

    const ctx = this.ensureContext(false);
    if (!ctx || !this.combatGain) return;
    this.preloadGameplaySfx(ctx);

    const decoded = this.sfxBuffers.get(src);
    if (decoded) {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = decoded;
      const rateSpan = rateMax - rateMin;
      source.playbackRate.value = rateMin + Math.random() * rateSpan;
      gain.gain.value = volume;
      source.connect(gain);
      gain.connect(this.combatGain);
      this.activeSfxVoices += 1;
      source.onended = () => {
        this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      };
      source.start(ctx.currentTime);
      return;
    }

    // Immediate fallback if MP3 buffer is still decoding on the first shot
    if (typeof Audio !== 'undefined') {
      const fallback = new Audio(src);
      fallback.volume = Math.min(1, volume);
      this.activeSfxVoices += 1;
      const clearVoice = () => {
        this.activeSfxVoices = Math.max(0, this.activeSfxVoices - 1);
      };
      fallback.addEventListener('ended', clearVoice, { once: true });
      fallback.addEventListener('error', clearVoice, { once: true });
      fallback.play().catch(clearVoice);
    }
  }

  public playRifle(unitKind?: UnitKind): void {
    const src = pickRifleSfxSrc(unitKind);
    const isBurst = src.includes('bbc_guns');
    this.playCombatSample('rifle', src, isBurst ? 0.28 : 0.24, 58, 0.94, 1.07);
  }

  public playCannon(): void {
    this.playCombatSample('cannon', CANNON_SFX_SRC, 0.36, 90, 0.94, 1.05);
  }

  public playMissileLaunch(): void {
    this.playCombatSample('missile_launch', MISSILE_LAUNCH_SFX_SRC, 0.48, 120, 0.96, 1.04);
  }

  public playExplosion(heavy = false): void {
    const src = pickExplosionSfxSrc(heavy);
    this.playCombatSample(
      'explosion',
      src,
      heavy ? 0.56 : 0.4,
      95,
      0.94,
      1.04
    );
  }

  public playBuild(): void {
    const ctx = this.ensureContext(true);
    if (!ctx || !this.uiGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.setValueAtTime(560, now + 0.06);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(this.uiGain);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playCoin(): void {
    const ctx = this.ensureContext(true);
    if (!ctx || !this.uiGain) return;
    const now = ctx.currentTime;
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.07, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.14);
      osc.connect(gain);
      gain.connect(this.uiGain!);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.15);
    });
  }

  public playFanfare(victory: boolean): void {
    const ctx = this.ensureContext(true);
    if (!ctx || !this.uiGain) return;
    const now = ctx.currentTime;
    const notes = victory ? [392, 493.88, 587.33, 783.99] : [330, 293.66, 246.94, 196];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.085, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.28);
      osc.connect(gain);
      gain.connect(this.uiGain!);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.3);
    });
  }
}

export const gameAudio = new GameAudio();

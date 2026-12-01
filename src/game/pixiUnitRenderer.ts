import 'pixi.js/unsafe-eval';
import {
  Application,
  CanvasSource,
  Container,
  Graphics,
  ImageSource,
  Rectangle,
  Sprite,
  Texture,
} from 'pixi.js';
import { getFactionColor } from './rtsEngine';
import { CrestAtlas, SpriteAtlas, SpriteKey } from './sprites';
import { ActiveMissile, CrestId, Particle, Projectile, RtsMatchState, Unit } from './types';

export interface ExplosionWave {
  active: boolean;
  x: number;
  y: number;
  life: number;
  maxLife: number;
  maxRadius: number;
}

const COLOR_CACHE = new Map<string, number>();

function colorToInt(hex: string): number {
  let val = COLOR_CACHE.get(hex);
  if (val !== undefined) return val;
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const parsed = Number.parseInt(clean, 16);
  val = Number.isFinite(parsed) ? parsed : 0x24221c;
  COLOR_CACHE.set(hex, val);
  return val;
}

function hashUnitSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function drawDashedCircle(
  g: Graphics,
  cx: number,
  cy: number,
  radius: number,
  dashLen: number,
  gapLen: number
): void {
  const circ = Math.PI * 2 * Math.max(1, radius);
  const step = Math.max(2, dashLen + gapLen);
  const count = Math.max(6, Math.round(circ / step));
  const stepAng = (Math.PI * 2) / count;
  const dashFrac = dashLen / step;
  const dashAng = stepAng * dashFrac;
  for (let i = 0; i < count; i++) {
    const a0 = i * stepAng;
    const a1 = a0 + dashAng;
    g.moveTo(cx + Math.cos(a0) * radius, cy + Math.sin(a0) * radius);
    g.arc(cx, cy, radius, a0, a1);
  }
}

function createCircleTexture(radiusPx = 32): Texture {
  const size = radiusPx * 2;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(radiusPx, radiusPx, radiusPx - 1, 0, Math.PI * 2);
    ctx.fill();
  }
  return new Texture({ source: new CanvasSource({ resource: c }) });
}

function createHollowRingTexture(radiusPx = 48, strokePx = 4): Texture {
  const size = (radiusPx + strokePx) * 2;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = strokePx;
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.5, radiusPx, 0, Math.PI * 2);
    ctx.stroke();
  }
  return new Texture({ source: new CanvasSource({ resource: c }) });
}

class PixiTextureCache {
  private spriteTextures = new Map<string, { canvas: HTMLCanvasElement; texture: Texture }>();
  private charredTextures = new Map<string, { canvas: HTMLCanvasElement; texture: Texture }>();
  private shatterTextures = new Map<string, { canvas: HTMLCanvasElement; pieces: Texture[] }>();
  private crestTextures = new Map<string, { img: HTMLImageElement; texture: Texture }>();
  readonly circleTex: Texture;
  readonly ringTex: Texture;

  constructor() {
    this.circleTex = createCircleTexture(32);
    this.ringTex = createHollowRingTexture(46, 5);
  }

  getSpriteTexture(atlas: SpriteAtlas, key: SpriteKey): Texture | null {
    const sprite = atlas[key];
    if (!sprite || !sprite.canvas) return null;
    const cached = this.spriteTextures.get(key);
    if (cached && cached.canvas === sprite.canvas) return cached.texture;
    if (cached) cached.texture.destroy(true);
    const texture = new Texture({ source: new CanvasSource({ resource: sprite.canvas }) });
    this.spriteTextures.set(key, { canvas: sprite.canvas, texture });
    return texture;
  }

  getCharredTexture(atlas: SpriteAtlas, key: 'tank_hull' | 'tank_turret'): Texture | null {
    const sprite = atlas[key];
    if (!sprite) return null;
    const srcCanvas = sprite.charredCanvas ?? sprite.canvas;
    if (!srcCanvas) return null;
    const cached = this.charredTextures.get(key);
    if (cached && cached.canvas === srcCanvas) return cached.texture;
    if (cached) cached.texture.destroy(true);
    const texture = new Texture({ source: new CanvasSource({ resource: srcCanvas }) });
    this.charredTextures.set(key, { canvas: srcCanvas, texture });
    return texture;
  }

  getShatterPieces(atlas: SpriteAtlas, key: SpriteKey): Texture[] | null {
    const sprite = atlas[key];
    if (!sprite || !sprite.canvas) return null;
    const baseTex = this.getSpriteTexture(atlas, key);
    if (!baseTex) return null;
    const cached = this.shatterTextures.get(key);
    if (cached && cached.canvas === sprite.canvas) return cached.pieces;
    if (cached) {
      for (const p of cached.pieces) p.destroy(false);
    }
    const cols = 2;
    const rows = 3;
    const pw = sprite.canvas.width / cols;
    const ph = sprite.canvas.height / rows;
    const pieces: Texture[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        pieces.push(
          new Texture({
            source: baseTex.source,
            frame: new Rectangle(c * pw, r * ph, pw, ph),
          })
        );
      }
    }
    this.shatterTextures.set(key, { canvas: sprite.canvas, pieces });
    return pieces;
  }

  getCrestTexture(crests: CrestAtlas, crestId: CrestId): Texture | null {
    const img = crests[crestId];
    if (!img || !img.complete || img.naturalWidth <= 0) return null;
    const cached = this.crestTextures.get(crestId);
    if (cached && cached.img === img) return cached.texture;
    if (cached) cached.texture.destroy(true);
    const texture = new Texture({ source: new ImageSource({ resource: img }) });
    this.crestTextures.set(crestId, { img, texture });
    return texture;
  }

  destroy(): void {
    for (const entry of this.spriteTextures.values()) entry.texture.destroy(true);
    this.spriteTextures.clear();
    for (const entry of this.charredTextures.values()) entry.texture.destroy(true);
    this.charredTextures.clear();
    for (const entry of this.shatterTextures.values()) {
      for (const p of entry.pieces) p.destroy(false);
    }
    this.shatterTextures.clear();
    for (const entry of this.crestTextures.values()) entry.texture.destroy(true);
    this.crestTextures.clear();
    this.circleTex.destroy(true);
    this.ringTex.destroy(true);
  }
}

class UnitView {
  readonly root = new Container();
  private readonly ringGfx = new Graphics();
  private readonly haloGfx = new Graphics();
  private readonly hullGroup = new Container();
  private readonly hullRingDot: Sprite;
  private readonly hullSprite = new Sprite();
  private readonly turretShadowSprite: Sprite;
  private readonly turretGroup = new Container();
  private readonly turretSprite = new Sprite();
  private readonly infantryGroup = new Container();
  private readonly infantrySprite = new Sprite();
  private readonly fallbackSprite: Sprite;
  private readonly hitFlashSprite: Sprite;
  private readonly flagGroup = new Container();
  private readonly flagPoleGfx = new Graphics();
  private readonly flagBannerGroup = new Container();
  private readonly flagBannerBg = new Sprite(Texture.WHITE);
  private readonly flagBannerCrest = new Sprite();
  private readonly flagBannerBorder = new Graphics();
  private readonly hpBg = new Sprite(Texture.WHITE);
  private readonly hpFill = new Sprite(Texture.WHITE);
  private readonly koGroup = new Container();
  private readonly koBloodSprite: Sprite;
  private readonly koPieces: Sprite[] = [];
  private readonly koFallbackSquares: Sprite[] = [];

  private cachedRingRadius = -1;
  private cachedColorInt = -1;
  private cachedSelected = false;
  private cachedWindup = false;

  private cachedHaloRadius = -1;
  private cachedHaloColor = -1;
  private cachedHaloSelected = false;

  private cachedFlagColor = -1;
  private cachedHullKind: 'alive' | 'dead' | 'none' = 'none';

  constructor(texCache: PixiTextureCache) {
    this.hullRingDot = new Sprite(texCache.circleTex);
    this.hullRingDot.anchor.set(0.5);
    this.hullSprite.anchor.set(0.5);
    this.hullGroup.addChild(this.hullRingDot, this.hullSprite);

    this.turretShadowSprite = new Sprite(texCache.circleTex);
    this.turretShadowSprite.anchor.set(0.5);
    this.turretShadowSprite.tint = 0x09090b;

    this.turretGroup.addChild(this.turretSprite);

    this.infantrySprite.anchor.set(0.5);
    this.infantryGroup.addChild(this.infantrySprite);

    this.fallbackSprite = new Sprite(texCache.circleTex);
    this.fallbackSprite.anchor.set(0.5);

    this.hitFlashSprite = new Sprite(texCache.circleTex);
    this.hitFlashSprite.anchor.set(0.5);
    this.hitFlashSprite.tint = 0xffffff;

    this.flagBannerBg.anchor.set(0, 0);
    this.flagBannerCrest.anchor.set(0, 0);
    this.flagBannerGroup.addChild(
      this.flagBannerBg,
      this.flagBannerCrest,
      this.flagBannerBorder
    );
    this.flagGroup.addChild(this.flagPoleGfx, this.flagBannerGroup);

    this.hpBg.tint = 0x24221c;
    this.hpBg.alpha = 0.85;
    this.hpFill.alpha = 1;

    this.koBloodSprite = new Sprite(texCache.circleTex);
    this.koBloodSprite.anchor.set(0.5);
    this.koBloodSprite.tint = 0xb91c1c;
    this.koGroup.addChild(this.koBloodSprite);

    for (let i = 0; i < 6; i++) {
      const sp = new Sprite();
      sp.anchor.set(0.5);
      this.koPieces.push(sp);
      this.koGroup.addChild(sp);
    }
    for (let i = 0; i < 5; i++) {
      const sq = new Sprite(Texture.WHITE);
      sq.anchor.set(0.5);
      sq.tint = 0x24221c;
      sq.width = 10;
      sq.height = 10;
      this.koFallbackSquares.push(sq);
      this.koGroup.addChild(sq);
    }

    this.root.addChild(
      this.haloGfx,
      this.ringGfx,
      this.hullGroup,
      this.turretShadowSprite,
      this.turretGroup,
      this.infantryGroup,
      this.fallbackSprite,
      this.hitFlashSprite,
      this.flagGroup,
      this.koGroup,
      this.hpBg,
      this.hpFill
    );
  }

  reset(): void {
    this.root.visible = false;
    this.root.alpha = 1;
    this.haloGfx.visible = false;
    this.ringGfx.visible = false;
    this.hullGroup.visible = false;
    this.turretShadowSprite.visible = false;
    this.turretGroup.visible = false;
    this.infantryGroup.visible = false;
    this.fallbackSprite.visible = false;
    this.hitFlashSprite.visible = false;
    this.flagGroup.visible = false;
    this.koGroup.visible = false;
    this.hpBg.visible = false;
    this.hpFill.visible = false;
  }

  sync(
    u: Unit,
    atlas: SpriteAtlas,
    crests: CrestAtlas,
    crestId: CrestId,
    isSelected: boolean,
    now: number,
    texCache: PixiTextureCache
  ): void {
    const factionHex = getFactionColor(u.faction);
    const factionColor = colorToInt(factionHex);

    this.root.visible = true;
    this.root.position.set(u.x, u.y);
    this.root.zIndex = u.y;

    // 1) Dead Infantry Shatter KO
    if (u.isDead && u.kind !== 'tank') {
      const maxKo = u.koMaxTimer || 0.85;
      const progress = Math.max(0, Math.min(1, 1 - u.koTimer / maxKo));
      const fade = Math.max(0, 1 - Math.pow(progress, 1.55));
      const seed = hashUnitSeed(u.id);

      this.root.alpha = fade;
      this.haloGfx.visible = false;
      this.ringGfx.visible = false;
      this.hullGroup.visible = false;
      this.turretShadowSprite.visible = false;
      this.turretGroup.visible = false;
      this.infantryGroup.visible = false;
      this.fallbackSprite.visible = false;
      this.hitFlashSprite.visible = false;
      this.flagGroup.visible = false;
      this.hpBg.visible = false;
      this.hpFill.visible = false;
      this.koGroup.visible = true;

      this.koBloodSprite.visible = true;
      this.koBloodSprite.alpha = 0.35;
      this.koBloodSprite.position.set(0, 4);
      this.koBloodSprite.width = u.radius * (0.9 + progress * 0.5) * 2;
      this.koBloodSprite.height = u.radius * 0.48 * 2;

      const pieces = texCache.getShatterPieces(atlas, u.kind);
      if (pieces) {
        const spriteSize = u.kind === 'bomber' ? 76 : u.kind === 'flag_bearer' ? 74 : 72;
        const drawW = spriteSize;
        const drawH = spriteSize * 1.15;
        const cols = 2;
        const rows = 3;
        const dstPieceW = drawW / cols;
        const dstPieceH = drawH / rows;
        const lift = Math.sin(progress * Math.PI) * 12;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            const sp = this.koPieces[idx];
            sp.visible = true;
            sp.texture = pieces[idx];
            sp.width = dstPieceW;
            sp.height = dstPieceH;
            const pieceAngle =
              u.angle + (c === 0 ? -1 : 1) * 0.9 + (r - 1) * 0.85 + seed * 2.4 + idx * 0.45;
            const speedDist = 24 + ((idx * 17 + Math.round(seed * 29)) % 28);
            const dist = speedDist * progress;
            const spin = (idx % 2 === 0 ? 1 : -1) * progress * (2.6 + (idx % 3) * 0.9);
            const ox = (c - 0.5) * dstPieceW;
            const oy = (r - 1) * dstPieceH;
            const rot = u.angle + Math.PI * 0.5 + spin;
            const cosR = Math.cos(rot);
            const sinR = Math.sin(rot);
            sp.position.set(
              Math.cos(pieceAngle) * dist + ox * cosR - oy * sinR,
              Math.sin(pieceAngle) * dist - lift + ox * sinR + oy * cosR
            );
            sp.rotation = rot;
          }
        }
        for (let i = 0; i < 5; i++) this.koFallbackSquares[i].visible = false;
      } else {
        for (let i = 0; i < 6; i++) this.koPieces[i].visible = false;
        for (let i = 0; i < 5; i++) {
          const sq = this.koFallbackSquares[i];
          sq.visible = true;
          const a = seed * Math.PI * 2 + (i * Math.PI * 2) / 5;
          sq.position.set(Math.cos(a) * progress * 28, Math.sin(a) * progress * 28);
        }
      }
      return;
    }

    // 2) Dead Tank Charred Blowoff KO
    if (u.isDead && u.kind === 'tank') {
      const maxKo = u.koMaxTimer || 1.65;
      const progress = Math.max(0, Math.min(1, 1 - u.koTimer / maxKo));
      const fade = progress > 0.72 ? Math.max(0, (1 - progress) / 0.28) : 1;
      const seed = hashUnitSeed(u.id);
      const hull = atlas.tank_hull;
      const turret = atlas.tank_turret;
      const hullTex = texCache.getCharredTexture(atlas, 'tank_hull');
      const turretTex = texCache.getCharredTexture(atlas, 'tank_turret');
      const turretAngle = u.turretAngle ?? u.angle;

      this.root.alpha = fade;
      this.haloGfx.visible = false;
      this.ringGfx.visible = false;
      this.infantryGroup.visible = false;
      this.hitFlashSprite.visible = false;
      this.flagGroup.visible = false;
      this.koGroup.visible = false;
      this.hpBg.visible = false;
      this.hpFill.visible = false;

      if (hull && turret && hullTex && turretTex) {
        this.fallbackSprite.visible = false;
        this.hullGroup.visible = true;
        this.turretShadowSprite.visible = true;
        this.turretGroup.visible = true;

        const hullW = 98;
        const hullH = hullW * (hull.height / Math.max(1, hull.width));
        const ringLocalX = ((hull.pivotX ?? 0.55) - 0.5) * hullW;
        const ringLocalY = ((hull.pivotY ?? 0.5) - 0.5) * hullH;
        const turretScale = (hullW / Math.max(1, hull.width)) * 0.78;
        const turretW = turret.width * turretScale;
        const turretH = turret.height * turretScale;

        const hullSlide = Math.min(1, progress * 2.2) * 11;
        this.hullGroup.position.set(-Math.cos(u.angle) * hullSlide, -Math.sin(u.angle) * hullSlide);
        this.hullGroup.rotation = u.angle + (seed - 0.5) * 0.16 * progress;

        this.hullRingDot.tint = 0x0b0a08;
        this.hullRingDot.position.set(ringLocalX, ringLocalY);
        this.hullRingDot.width = hullW * 0.29;
        this.hullRingDot.height = hullW * 0.29;

        if (this.hullSprite.texture !== hullTex || this.cachedHullKind !== 'dead') {
          this.hullSprite.texture = hullTex;
          this.cachedHullKind = 'dead';
        }
        this.hullSprite.width = hullW;
        this.hullSprite.height = hullH;

        const cosH = Math.cos(u.angle);
        const sinH = Math.sin(u.angle);
        const startRingX = cosH * ringLocalX - sinH * ringLocalY;
        const startRingY = sinH * ringLocalX + cosH * ringLocalY;

        const flyAngle = turretAngle + (seed - 0.5) * 2.1 + 0.55;
        const flyEase = 1 - Math.pow(1 - Math.min(1, progress * 1.15), 2);
        const sepDist = 72 * flyEase;
        const arcLift = Math.sin(Math.min(1, progress * 1.25) * Math.PI) * 38;
        const turretSpin = (seed > 0.5 ? 1 : -1) * flyEase * 3.1;
        const tx = startRingX + Math.cos(flyAngle) * sepDist;
        const ty = startRingY + Math.sin(flyAngle) * sepDist - arcLift;

        this.turretShadowSprite.alpha = 0.35;
        this.turretShadowSprite.position.set(
          startRingX + Math.cos(flyAngle) * sepDist,
          startRingY + Math.sin(flyAngle) * sepDist + 8
        );
        this.turretShadowSprite.width = 44;
        this.turretShadowSprite.height = 28;

        this.turretGroup.position.set(tx, ty);
        this.turretGroup.rotation = turretAngle + turretSpin;
        const liftScale = 1 + arcLift * 0.006;
        this.turretGroup.scale.set(liftScale);

        if (this.turretSprite.texture !== turretTex) {
          this.turretSprite.texture = turretTex;
        }
        this.turretSprite.anchor.set(turret.pivotX ?? 0.3, turret.pivotY ?? 0.5);
        this.turretSprite.position.set(0, 0);
        this.turretSprite.width = turretW;
        this.turretSprite.height = turretH;
      } else {
        this.hullGroup.visible = false;
        this.turretShadowSprite.visible = false;
        this.turretGroup.visible = false;
        this.fallbackSprite.visible = true;
        this.fallbackSprite.tint = 0x111111;
        this.fallbackSprite.width = u.radius * 2.5;
        this.fallbackSprite.height = u.radius * 2.5;
      }
      return;
    }

    // 3) Living Unit (Tank / Infantry / Flag-Bearer)
    this.root.alpha = 1;
    this.koGroup.visible = false;
    this.turretShadowSprite.visible = false;

    const ringRadius = u.kind === 'tank' ? u.radius + 5 : Math.max(u.radius + 4, 28);
    const hasWindup = u.windupTimer > 0 && u.kind === 'tank';
    this.ringGfx.visible = true;
    if (
      this.cachedRingRadius !== ringRadius ||
      this.cachedColorInt !== factionColor ||
      this.cachedSelected !== isSelected ||
      this.cachedWindup !== hasWindup
    ) {
      this.ringGfx.clear();
      if (isSelected) {
        this.ringGfx.circle(0, 0, ringRadius + 6);
        this.ringGfx.stroke({ color: 0x1d4ed8, width: 2.4 });
      }
      this.ringGfx.circle(0, 0, ringRadius);
      this.ringGfx.stroke({ color: factionColor, width: 2.4 });
      if (hasWindup) {
        this.ringGfx.circle(0, 0, ringRadius + 8);
        this.ringGfx.stroke({ color: 0xf59e0b, alpha: 0.85, width: 2.6 });
      }
      this.cachedRingRadius = ringRadius;
      this.cachedColorInt = factionColor;
      this.cachedSelected = isSelected;
      this.cachedWindup = hasWindup;
    }

    if (u.kind === 'tank') {
      this.infantryGroup.visible = false;
      this.haloGfx.visible = false;
      this.flagGroup.visible = false;

      const hull = atlas.tank_hull;
      const turret = atlas.tank_turret;
      const hullTex = texCache.getSpriteTexture(atlas, 'tank_hull');
      const turretTex = texCache.getSpriteTexture(atlas, 'tank_turret');
      const turretAngle = u.turretAngle ?? u.angle;
      const recoilShift = -u.recoil * 6;

      if (hull && turret && hullTex && turretTex) {
        this.fallbackSprite.visible = false;
        this.hullGroup.visible = true;
        this.turretGroup.visible = true;

        const hullW = 98;
        const hullH = hullW * (hull.height / Math.max(1, hull.width));
        const ringLocalX = ((hull.pivotX ?? 0.55) - 0.5) * hullW;
        const ringLocalY = ((hull.pivotY ?? 0.5) - 0.5) * hullH;
        const turretScale = (hullW / Math.max(1, hull.width)) * 0.78;
        const turretW = turret.width * turretScale;
        const turretH = turret.height * turretScale;

        this.hullGroup.position.set(0, 0);
        this.hullGroup.rotation = u.angle;

        this.hullRingDot.tint = 0x1e211a;
        this.hullRingDot.position.set(ringLocalX, ringLocalY);
        this.hullRingDot.width = hullW * 0.29;
        this.hullRingDot.height = hullW * 0.29;

        if (this.hullSprite.texture !== hullTex || this.cachedHullKind !== 'alive') {
          this.hullSprite.texture = hullTex;
          this.cachedHullKind = 'alive';
        }
        this.hullSprite.width = hullW;
        this.hullSprite.height = hullH;

        const cosH = Math.cos(u.angle);
        const sinH = Math.sin(u.angle);
        const ringWorldX = cosH * ringLocalX - sinH * ringLocalY;
        const ringWorldY = sinH * ringLocalX + cosH * ringLocalY;

        this.turretGroup.scale.set(1);
        this.turretGroup.position.set(ringWorldX, ringWorldY);
        this.turretGroup.rotation = turretAngle;

        if (this.turretSprite.texture !== turretTex) {
          this.turretSprite.texture = turretTex;
        }
        this.turretSprite.anchor.set(turret.pivotX ?? 0.3, turret.pivotY ?? 0.5);
        this.turretSprite.position.set(recoilShift, 0);
        this.turretSprite.width = turretW;
        this.turretSprite.height = turretH;
      } else {
        this.hullGroup.visible = false;
        this.turretGroup.visible = false;
        this.fallbackSprite.visible = true;
        this.fallbackSprite.tint = 0x3f4d28;
        this.fallbackSprite.width = u.radius * 2.5;
        this.fallbackSprite.height = u.radius * 2.5;
      }

      if (u.hitFlash > 0) {
        this.hitFlashSprite.visible = true;
        this.hitFlashSprite.alpha = 0.5;
        this.hitFlashSprite.width = u.radius * 2.5;
        this.hitFlashSprite.height = u.radius * 2.5;
      } else {
        this.hitFlashSprite.visible = false;
      }
    } else {
      this.hullGroup.visible = false;
      this.turretGroup.visible = false;

      const recoilShift = -u.recoil * 6;
      const spriteSize = u.kind === 'bomber' ? 76 : u.kind === 'flag_bearer' ? 74 : 72;
      const tex = texCache.getSpriteTexture(atlas, u.kind);

      if (tex) {
        this.fallbackSprite.visible = false;
        this.infantryGroup.visible = true;
        this.infantryGroup.rotation = u.angle + Math.PI * 0.5;
        if (this.infantrySprite.texture !== tex) {
          this.infantrySprite.texture = tex;
        }
        this.infantrySprite.position.set(0, -recoilShift);
        this.infantrySprite.width = spriteSize;
        this.infantrySprite.height = spriteSize * 1.15;
      } else {
        this.infantryGroup.visible = false;
        this.fallbackSprite.visible = true;
        this.fallbackSprite.tint = 0x24221c;
        this.fallbackSprite.width = (ringRadius - 2) * 2;
        this.fallbackSprite.height = (ringRadius - 2) * 2;
      }

      if (u.hitFlash > 0) {
        this.hitFlashSprite.visible = true;
        this.hitFlashSprite.alpha = 0.6;
        this.hitFlashSprite.width = (ringRadius - 2) * 2;
        this.hitFlashSprite.height = (ringRadius - 2) * 2;
      } else {
        this.hitFlashSprite.visible = false;
      }

      if (u.kind === 'flag_bearer') {
        const baseHaloR = ringRadius + (isSelected ? 15 : 10);
        const pulseR = baseHaloR + Math.sin(now * 0.005 + u.x * 0.02) * 2.2;
        this.haloGfx.visible = true;
        if (
          this.cachedHaloRadius !== baseHaloR ||
          this.cachedHaloColor !== factionColor ||
          this.cachedHaloSelected !== isSelected
        ) {
          this.haloGfx.clear();
          drawDashedCircle(this.haloGfx, 0, 0, baseHaloR, 5, 4);
          this.haloGfx.stroke({
            color: isSelected ? 0xf59e0b : factionColor,
            alpha: isSelected ? 0.72 : 0.36,
            width: isSelected ? 2.6 : 2,
          });
          this.cachedHaloRadius = baseHaloR;
          this.cachedHaloColor = factionColor;
          this.cachedHaloSelected = isSelected;
        }
        this.haloGfx.scale.set(pulseR / Math.max(1, baseHaloR));

        this.flagGroup.visible = true;
        const wave = Math.sin(now * 0.008 + u.x * 0.03) * 1.8;
        const poleX = 16;
        const poleBaseY = 6;
        const poleTopY = -48;
        const flagW = 30;
        const flagH = 19;

        if (this.cachedFlagColor !== factionColor) {
          this.flagPoleGfx.clear();
          this.flagPoleGfx.moveTo(poleX, poleBaseY);
          this.flagPoleGfx.lineTo(poleX, poleTopY);
          this.flagPoleGfx.stroke({ color: 0x24221c, width: 2.6 });
          this.flagPoleGfx.circle(poleX, poleTopY, 3.2);
          this.flagPoleGfx.fill({ color: 0xf59e0b });

          this.flagBannerBorder.clear();
          this.flagBannerBorder.rect(0, 0, flagW, flagH);
          this.flagBannerBorder.stroke({ color: factionColor, width: 1.6 });

          this.cachedFlagColor = factionColor;
        }

        this.flagBannerGroup.position.set(poleX + 1, poleTopY + 1 + wave * 0.35);
        const crestTex = texCache.getCrestTexture(crests, crestId);
        if (crestTex) {
          this.flagBannerBg.tint = 0xffffff;
          this.flagBannerBg.width = flagW;
          this.flagBannerBg.height = flagH;
          this.flagBannerCrest.visible = true;
          this.flagBannerBorder.visible = true;
          if (this.flagBannerCrest.texture !== crestTex) {
            this.flagBannerCrest.texture = crestTex;
          }
          this.flagBannerCrest.position.set(1, 1);
          this.flagBannerCrest.width = flagW - 2;
          this.flagBannerCrest.height = flagH - 2;
        } else {
          this.flagBannerBg.tint = factionColor;
          this.flagBannerBg.width = flagW;
          this.flagBannerBg.height = flagH;
          this.flagBannerCrest.visible = false;
          this.flagBannerBorder.visible = false;
        }
      } else {
        this.haloGfx.visible = false;
        this.flagGroup.visible = false;
      }
    }

    if (u.hp < u.maxHp || isSelected) {
      const bw = u.kind === 'tank' ? 48 : 36;
      const hpBarY = u.kind === 'tank' ? -u.radius - 16 : -ringRadius - 12;
      const ratio = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
      this.hpBg.visible = true;
      this.hpBg.position.set(-bw * 0.5, hpBarY);
      this.hpBg.width = bw;
      this.hpBg.height = 4;

      this.hpFill.visible = true;
      this.hpFill.tint = factionColor;
      this.hpFill.position.set(-bw * 0.5, hpBarY);
      this.hpFill.width = bw * ratio;
      this.hpFill.height = 4;
    } else {
      this.hpBg.visible = false;
      this.hpFill.visible = false;
    }
  }
}

class ProjectileView {
  readonly root = new Container();
  private readonly shellFlameGfx = new Graphics();
  private readonly shellSprite = new Sprite();
  private readonly bombGfx = new Graphics();
  private readonly bulletSprite = new Sprite();
  private readonly fallbackCircle: Sprite;
  private cachedKind: Projectile['kind'] | 'none' = 'none';

  constructor(texCache: PixiTextureCache) {
    // Pre-build static shell propellant streak once
    this.shellFlameGfx.moveTo(-26, 0);
    this.shellFlameGfx.lineTo(-5, -3.5);
    this.shellFlameGfx.lineTo(-5, 3.5);
    this.shellFlameGfx.closePath();
    this.shellFlameGfx.fill({ color: 0xea580c, alpha: 0.72 });
    this.shellFlameGfx.moveTo(-16, 0);
    this.shellFlameGfx.lineTo(-5, -1.8);
    this.shellFlameGfx.lineTo(-5, 1.8);
    this.shellFlameGfx.closePath();
    this.shellFlameGfx.fill({ color: 0xfef08a, alpha: 0.88 });

    // Pre-build static bomb warhead + exhaust once
    this.bombGfx.moveTo(-22, 0);
    this.bombGfx.lineTo(-5, -4);
    this.bombGfx.lineTo(-5, 4);
    this.bombGfx.closePath();
    this.bombGfx.fill({ color: 0xf97316, alpha: 0.78 });
    this.bombGfx.moveTo(-14, 0);
    this.bombGfx.lineTo(-5, -2);
    this.bombGfx.lineTo(-5, 2);
    this.bombGfx.closePath();
    this.bombGfx.fill({ color: 0xfef08a, alpha: 0.88 });
    this.bombGfx.ellipse(2, 0, 8, 5);
    this.bombGfx.fill({ color: 0x1f2937 });
    this.bombGfx.stroke({ color: 0xf59e0b, width: 1.6 });
    this.bombGfx.circle(6, 0, 2.5);
    this.bombGfx.fill({ color: 0xef4444 });

    this.shellSprite.anchor.set(0.5);
    this.bulletSprite.anchor.set(0.5);
    this.fallbackCircle = new Sprite(texCache.circleTex);
    this.fallbackCircle.anchor.set(0.5);

    this.root.addChild(
      this.shellFlameGfx,
      this.shellSprite,
      this.bombGfx,
      this.bulletSprite,
      this.fallbackCircle
    );
  }

  reset(): void {
    this.root.visible = false;
  }

  sync(p: Projectile, atlas: SpriteAtlas, texCache: PixiTextureCache): void {
    this.root.visible = true;
    this.root.position.set(p.x, p.y);
    const angle = Math.atan2(p.vy, p.vx);

    if (p.kind !== this.cachedKind) {
      this.shellFlameGfx.visible = p.kind === 'shell';
      this.bombGfx.visible = p.kind === 'bomb';
      this.cachedKind = p.kind;
    }

    if (p.kind === 'shell') {
      this.root.rotation = angle;
      this.bulletSprite.visible = false;
      const shellSpriteData = atlas.tank_shell;
      const shellTex = texCache.getSpriteTexture(atlas, 'tank_shell');
      if (shellSpriteData && shellTex) {
        this.shellSprite.visible = true;
        this.fallbackCircle.visible = false;
        if (this.shellSprite.texture !== shellTex) this.shellSprite.texture = shellTex;
        const shellLen = 36;
        const shellThick = shellLen * (shellSpriteData.height / Math.max(1, shellSpriteData.width));
        this.shellSprite.width = shellLen;
        this.shellSprite.height = shellThick;
      } else {
        this.shellSprite.visible = false;
        this.fallbackCircle.visible = true;
        this.fallbackCircle.tint = colorToInt(getFactionColor(p.faction));
        this.fallbackCircle.width = p.radius * 2;
        this.fallbackCircle.height = p.radius * 2;
      }
    } else if (p.kind === 'bomb') {
      this.root.rotation = angle;
      this.shellSprite.visible = false;
      this.bulletSprite.visible = false;
      this.fallbackCircle.visible = false;
    } else {
      this.shellSprite.visible = false;
      const bulletSpriteData = atlas.rifle_bullet;
      const bulletTex = texCache.getSpriteTexture(atlas, 'rifle_bullet');
      if (bulletSpriteData && bulletTex) {
        this.root.rotation = angle;
        this.bulletSprite.visible = true;
        this.fallbackCircle.visible = false;
        if (this.bulletSprite.texture !== bulletTex) this.bulletSprite.texture = bulletTex;
        const len = 17;
        const thick = len * (bulletSpriteData.height / Math.max(1, bulletSpriteData.width));
        this.bulletSprite.width = len;
        this.bulletSprite.height = thick;
      } else {
        this.root.rotation = 0;
        this.bulletSprite.visible = false;
        this.fallbackCircle.visible = true;
        this.fallbackCircle.tint = colorToInt(getFactionColor(p.faction));
        this.fallbackCircle.width = p.radius * 2;
        this.fallbackCircle.height = p.radius * 2;
      }
    }
  }
}

class MissileView {
  readonly root = new Container();
  private readonly targetGfx = new Graphics();
  private readonly trailGfx = new Graphics();
  private readonly shadowSprite: Sprite;
  private readonly bodyGroup = new Container();
  private readonly flameGfx = new Graphics();
  private readonly rocketSprite = new Sprite();
  private readonly rocketFallback = new Graphics();

  private cachedBlastRadius = -1;
  private cachedDrawH = -1;
  private cachedColorInt = -1;

  constructor(texCache: PixiTextureCache) {
    this.shadowSprite = new Sprite(texCache.circleTex);
    this.shadowSprite.anchor.set(0.5);
    this.shadowSprite.tint = 0x24221c;
    this.shadowSprite.alpha = 0.25;
    this.shadowSprite.width = 32;
    this.shadowSprite.height = 16;

    // Canonical flame triangle with unit height=1 below y=0, scaled dynamically
    this.flameGfx.moveTo(-7, 0);
    this.flameGfx.lineTo(0, 1);
    this.flameGfx.lineTo(7, 0);
    this.flameGfx.closePath();
    this.flameGfx.fill({ color: 0xfb923c });

    this.rocketSprite.anchor.set(0.5);
    this.bodyGroup.addChild(this.flameGfx, this.rocketSprite, this.rocketFallback);
    this.root.addChild(this.targetGfx, this.trailGfx, this.shadowSprite, this.bodyGroup);
  }

  reset(): void {
    this.root.visible = false;
  }

  sync(m: ActiveMissile, atlas: SpriteAtlas, now: number, texCache: PixiTextureCache): void {
    this.root.visible = true;
    const colorInt = colorToInt(getFactionColor(m.faction));
    const pulse = 0.65 + Math.sin(now * 0.015) * 0.25;

    this.targetGfx.position.set(m.targetX, m.targetY);
    this.targetGfx.alpha = pulse;
    if (this.cachedBlastRadius !== m.blastRadius) {
      this.targetGfx.clear();
      drawDashedCircle(this.targetGfx, 0, 0, m.blastRadius * 0.5, 8, 6);
      this.targetGfx.circle(0, 0, 12);
      this.targetGfx.stroke({ color: 0xb91c1c, width: 2.2 });
      this.cachedBlastRadius = m.blastRadius;
    }

    // Dashed trajectory arc from start to current position
    this.trailGfx.clear();
    const dx = m.x - m.startX;
    const dy = m.y - m.startY;
    const dist = Math.hypot(dx, dy);
    if (dist > 2) {
      const ux = dx / dist;
      const uy = dy / dist;
      const step = 14;
      for (let d = 0; d < dist; d += step) {
        const end = Math.min(dist, d + 6);
        this.trailGfx.moveTo(m.startX + ux * d, m.startY + uy * d);
        this.trailGfx.lineTo(m.startX + ux * end, m.startY + uy * end);
      }
      this.trailGfx.stroke({ color: 0xea580c, alpha: 0.35, width: 2 });
    }

    const angle = Math.atan2(m.vy, m.vx);
    const arcLift = Math.sin(Math.min(1, m.progress) * Math.PI) * 58;
    const drawH = m.kind === 'missile_3' ? 72 : m.kind === 'missile_2' ? 62 : 54;
    const sprite = atlas[m.kind];
    const tex = texCache.getSpriteTexture(atlas, m.kind);

    this.shadowSprite.position.set(m.x, m.y + 12);

    this.bodyGroup.position.set(m.x, m.y - arcLift);
    this.bodyGroup.rotation = angle + Math.PI * 0.5;

    const flameH = 20 + Math.sin(now * 0.04) * 6;
    this.flameGfx.position.set(0, drawH * 0.44);
    this.flameGfx.scale.set(1, flameH);

    if (sprite && tex) {
      this.rocketSprite.visible = true;
      this.rocketFallback.visible = false;
      if (this.rocketSprite.texture !== tex) this.rocketSprite.texture = tex;
      const drawW = drawH * (sprite.width / Math.max(1, sprite.height));
      this.rocketSprite.width = drawW;
      this.rocketSprite.height = drawH;
    } else {
      this.rocketSprite.visible = false;
      this.rocketFallback.visible = true;
      if (this.cachedDrawH !== drawH || this.cachedColorInt !== colorInt) {
        this.rocketFallback.clear();
        this.rocketFallback.moveTo(0, -drawH * 0.5);
        this.rocketFallback.lineTo(-10, drawH * 0.4);
        this.rocketFallback.lineTo(10, drawH * 0.4);
        this.rocketFallback.closePath();
        this.rocketFallback.fill({ color: colorInt });
        this.cachedDrawH = drawH;
        this.cachedColorInt = colorInt;
      }
    }
  }
}

class ExplosionView {
  readonly root = new Container();
  private readonly outerFill: Sprite;
  private readonly ringSprite: Sprite;
  private readonly innerCore: Sprite;

  constructor(texCache: PixiTextureCache) {
    this.outerFill = new Sprite(texCache.circleTex);
    this.outerFill.anchor.set(0.5);
    this.outerFill.tint = 0xfb923c;

    this.ringSprite = new Sprite(texCache.ringTex);
    this.ringSprite.anchor.set(0.5);
    this.ringSprite.tint = 0xea580c;

    this.innerCore = new Sprite(texCache.circleTex);
    this.innerCore.anchor.set(0.5);
    this.innerCore.tint = 0xfef08a;

    this.root.addChild(this.outerFill, this.ringSprite, this.innerCore);
  }

  reset(): void {
    this.root.visible = false;
  }

  sync(ex: ExplosionWave): void {
    const progress = 1 - Math.max(0, ex.life / ex.maxLife);
    const radius = 10 + progress * ex.maxRadius;
    const alpha = Math.max(0, 1 - progress);

    this.root.visible = true;
    this.root.position.set(ex.x, ex.y);

    this.outerFill.alpha = alpha * 0.45;
    this.outerFill.width = radius * 0.72 * 2;
    this.outerFill.height = radius * 0.72 * 2;

    this.ringSprite.alpha = alpha * 0.85;
    this.ringSprite.width = radius * 2;
    this.ringSprite.height = radius * 2;

    this.innerCore.alpha = alpha * 0.9;
    const coreR = radius * 0.35 * (1 - progress * 0.5);
    this.innerCore.width = coreR * 2;
    this.innerCore.height = coreR * 2;
  }
}

export class PixiBattlefieldLayer {
  app = new Application();
  private readonly texCache = new PixiTextureCache();
  private readonly worldContainer = new Container();
  private readonly unitsContainer = new Container();
  private readonly projectilesContainer = new Container();
  private readonly missilesContainer = new Container();
  private readonly explosionsContainer = new Container();
  private readonly particlesContainer = new Container();

  private readonly activeUnitViews = new Map<string, UnitView>();
  private readonly unitPool: UnitView[] = [];
  private readonly staleUnitIds: string[] = [];

  private readonly activeProjViews: ProjectileView[] = [];
  private readonly projPool: ProjectileView[] = [];

  private readonly activeMissileViews: MissileView[] = [];
  private readonly missilePool: MissileView[] = [];

  private readonly activeExplosionViews: ExplosionView[] = [];
  private readonly explosionPool: ExplosionView[] = [];

  private readonly activeParticleSprites: Sprite[] = [];
  private readonly particlePool: Sprite[] = [];

  private readonly selectedSet = new Set<string>();
  private ready = false;
  private destroyed = false;

  async init(container: HTMLElement, width: number, height: number): Promise<boolean> {
    if (this.destroyed) return false;
    const w = Math.max(320, width);
    const h = Math.max(240, height);
    const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

    try {
      await this.app.init({
        width: w,
        height: h,
        backgroundAlpha: 0,
        antialias: true,
        autoDensity: true,
        resolution: dpr,
        preference: ['webgl', 'canvas'],
        autoStart: false,
        sharedTicker: false,
      });
    } catch (err) {
      if (this.destroyed) return false;
      console.warn('[PixiBattlefieldLayer] WebGL init failed, retrying CanvasRenderer:', err);
      try {
        this.app = new Application();
        await this.app.init({
          width: w,
          height: h,
          backgroundAlpha: 0,
          antialias: true,
          autoDensity: true,
          resolution: dpr,
          preference: 'canvas',
          autoStart: false,
          sharedTicker: false,
        });
      } catch (canvasErr) {
        console.error('[PixiBattlefieldLayer] Init failed:', canvasErr);
        return false;
      }
    }

    if (this.destroyed) {
      this.app.destroy(true, { children: true });
      return false;
    }

    this.unitsContainer.sortableChildren = true;
    this.worldContainer.addChild(
      this.unitsContainer,
      this.projectilesContainer,
      this.missilesContainer,
      this.explosionsContainer,
      this.particlesContainer
    );
    this.app.stage.addChild(this.worldContainer);

    const pixiCanvas = this.app.canvas;
    pixiCanvas.className = 'pointer-events-none absolute inset-0 w-full h-full z-[1]';
    pixiCanvas.dataset.testid = 'pixi-battlefield-canvas';
    container.appendChild(pixiCanvas);

    this.ready = true;
    try {
      this.app.ticker.remove(this.app.render, this.app);
    } catch {
      // ignore if ticker plugin listener already detached
    }
    return true;
  }

  isReady(): boolean {
    return this.ready && !this.destroyed;
  }

  resize(width: number, height: number): void {
    if (!this.ready || this.destroyed) return;
    this.app.renderer.resize(Math.max(320, width), Math.max(240, height));
  }

  private acquireUnitView(): UnitView {
    const recycled = this.unitPool.pop();
    if (recycled) {
      this.unitsContainer.addChild(recycled.root);
      return recycled;
    }
    const created = new UnitView(this.texCache);
    this.unitsContainer.addChild(created.root);
    return created;
  }

  private releaseUnitView(view: UnitView): void {
    view.reset();
    this.unitsContainer.removeChild(view.root);
    const maxIdlePool = Math.max(48, Math.round(this.activeUnitViews.size * 0.5) + 32);
    if (this.unitPool.length < maxIdlePool) {
      this.unitPool.push(view);
    } else {
      view.root.destroy({ children: true });
    }
  }

  syncAndRender(
    viewW: number,
    viewH: number,
    state: RtsMatchState,
    atlas: SpriteAtlas,
    crests: CrestAtlas,
    cam: { x: number; y: number; zoom: number },
    shakeX: number,
    shakeY: number,
    particles: Particle[],
    explosions: ExplosionWave[],
    now: number
  ): void {
    if (!this.ready || this.destroyed) return;

    this.worldContainer.position.set(viewW * 0.5 + shakeX, viewH * 0.5 + shakeY);
    this.worldContainer.scale.set(cam.zoom);
    this.worldContainer.pivot.set(cam.x, cam.y);

    const halfW = viewW / (2 * cam.zoom) + 220;
    const halfH = viewH / (2 * cam.zoom) + 220;
    const visLeft = Math.max(0, cam.x - halfW);
    const visRight = Math.min(state.worldWidth, cam.x + halfW);
    const visTop = Math.max(0, cam.y - halfH);
    const visBottom = Math.min(state.worldHeight, cam.y + halfH);

    // 1. Units (strict frustum culling + immediate pool/memory release for dead or off-screen units)
    this.selectedSet.clear();
    for (let i = 0; i < state.selectedUnitIds.length; i++) {
      this.selectedSet.add(state.selectedUnitIds[i]);
    }

    const uMinX = visLeft - 70;
    const uMaxX = visRight + 70;
    const uMinY = visTop - 70;
    const uMaxY = visBottom + 70;

    // Mark active views unseen by toggling a fast visibility pass via existing state units
    for (const view of this.activeUnitViews.values()) {
      view.root.visible = false;
    }

    for (let i = 0; i < state.units.length; i++) {
      const u = state.units[i];
      if (u.x < uMinX || u.x > uMaxX || u.y < uMinY || u.y > uMaxY) continue;
      let view = this.activeUnitViews.get(u.id);
      if (!view) {
        view = this.acquireUnitView();
        this.activeUnitViews.set(u.id, view);
      }
      const crestId = state.factionCrests?.[u.faction] ?? 'crest5';
      view.sync(u, atlas, crests, crestId, this.selectedSet.has(u.id), now, this.texCache);
    }

    // Release any view whose unit disappeared (dead/removed) or moved outside the camera viewport
    this.staleUnitIds.length = 0;
    for (const [id, view] of this.activeUnitViews) {
      if (!view.root.visible) {
        this.staleUnitIds.push(id);
      }
    }
    for (let i = 0; i < this.staleUnitIds.length; i++) {
      const id = this.staleUnitIds[i];
      const view = this.activeUnitViews.get(id);
      this.activeUnitViews.delete(id);
      if (view) this.releaseUnitView(view);
    }

    // 2. Projectiles (pooled + frustum culled)
    const pMinX = visLeft - 40;
    const pMaxX = visRight + 40;
    const pMinY = visTop - 40;
    const pMaxY = visBottom + 40;
    let usedProjs = 0;
    for (let i = 0; i < state.projectiles.length; i++) {
      const p = state.projectiles[i];
      if (p.x < pMinX || p.x > pMaxX || p.y < pMinY || p.y > pMaxY) continue;
      let pv = this.activeProjViews[usedProjs];
      if (!pv) {
        pv = this.projPool.pop() ?? new ProjectileView(this.texCache);
        this.activeProjViews[usedProjs] = pv;
        this.projectilesContainer.addChild(pv.root);
      }
      pv.sync(p, atlas, this.texCache);
      usedProjs++;
    }
    while (this.activeProjViews.length > usedProjs) {
      const excess = this.activeProjViews.pop()!;
      excess.reset();
      this.projectilesContainer.removeChild(excess.root);
      if (this.projPool.length < 256) {
        this.projPool.push(excess);
      } else {
        excess.root.destroy({ children: true });
      }
    }

    // 3. Active Missiles (pooled)
    const missiles = state.missiles ?? [];
    let usedMissiles = 0;
    for (let i = 0; i < missiles.length; i++) {
      const m = missiles[i];
      let mv = this.activeMissileViews[usedMissiles];
      if (!mv) {
        mv = this.missilePool.pop() ?? new MissileView(this.texCache);
        this.activeMissileViews[usedMissiles] = mv;
        this.missilesContainer.addChild(mv.root);
      }
      mv.sync(m, atlas, now, this.texCache);
      usedMissiles++;
    }
    while (this.activeMissileViews.length > usedMissiles) {
      const excess = this.activeMissileViews.pop()!;
      excess.reset();
      this.missilesContainer.removeChild(excess.root);
      if (this.missilePool.length < 16) {
        this.missilePool.push(excess);
      } else {
        excess.root.destroy({ children: true });
      }
    }

    // 4. Explosions (pooled + frustum culled)
    let usedExplosions = 0;
    for (let i = 0; i < explosions.length; i++) {
      const ex = explosions[i];
      if (!ex.active) continue;
      if (ex.x < uMinX || ex.x > uMaxX || ex.y < uMinY || ex.y > uMaxY) continue;
      let ev = this.activeExplosionViews[usedExplosions];
      if (!ev) {
        ev = this.explosionPool.pop() ?? new ExplosionView(this.texCache);
        this.activeExplosionViews[usedExplosions] = ev;
        this.explosionsContainer.addChild(ev.root);
      }
      ev.sync(ex);
      usedExplosions++;
    }
    while (this.activeExplosionViews.length > usedExplosions) {
      const excess = this.activeExplosionViews.pop()!;
      excess.reset();
      this.explosionsContainer.removeChild(excess.root);
      if (this.explosionPool.length < 32) {
        this.explosionPool.push(excess);
      } else {
        excess.root.destroy({ children: true });
      }
    }

    // 5. Particles (pooled white sprites + frustum culled)
    let usedParticles = 0;
    for (let i = 0; i < particles.length; i++) {
      const pt = particles[i];
      if (!pt.active) continue;
      if (pt.x < pMinX || pt.x > pMaxX || pt.y < pMinY || pt.y > pMaxY) continue;
      let sp = this.activeParticleSprites[usedParticles];
      if (!sp) {
        sp = this.particlePool.pop() ?? new Sprite(Texture.WHITE);
        sp.anchor.set(0.5);
        this.activeParticleSprites[usedParticles] = sp;
        this.particlesContainer.addChild(sp);
      }
      sp.visible = true;
      sp.position.set(pt.x, pt.y);
      sp.width = pt.size;
      sp.height = pt.size;
      sp.tint = colorToInt(pt.color);
      sp.alpha = Math.max(0, pt.life / pt.maxLife);
      usedParticles++;
    }
    while (this.activeParticleSprites.length > usedParticles) {
      const excess = this.activeParticleSprites.pop()!;
      excess.visible = false;
      this.particlesContainer.removeChild(excess);
      if (this.particlePool.length < 320) {
        this.particlePool.push(excess);
      } else {
        excess.destroy();
      }
    }

    this.app.render();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.ready = false;

    for (const v of this.activeUnitViews.values()) v.root.destroy({ children: true });
    this.activeUnitViews.clear();
    for (const v of this.unitPool) v.root.destroy({ children: true });
    this.unitPool.length = 0;

    for (const v of this.activeProjViews) v.root.destroy({ children: true });
    this.activeProjViews.length = 0;
    for (const v of this.projPool) v.root.destroy({ children: true });
    this.projPool.length = 0;

    for (const v of this.activeMissileViews) v.root.destroy({ children: true });
    this.activeMissileViews.length = 0;
    for (const v of this.missilePool) v.root.destroy({ children: true });
    this.missilePool.length = 0;

    for (const v of this.activeExplosionViews) v.root.destroy({ children: true });
    this.activeExplosionViews.length = 0;
    for (const v of this.explosionPool) v.root.destroy({ children: true });
    this.explosionPool.length = 0;

    for (const s of this.activeParticleSprites) s.destroy();
    this.activeParticleSprites.length = 0;
    for (const s of this.particlePool) s.destroy();
    this.particlePool.length = 0;

    this.texCache.destroy();
    try {
      if (this.app.canvas && this.app.canvas.parentElement) {
        this.app.canvas.parentElement.removeChild(this.app.canvas);
      }
      this.app.destroy(true, { children: true });
    } catch {
      // Ignore if init did not finish before unmount
    }
  }
}

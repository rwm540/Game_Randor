import { CREST_OPTIONS } from './crests';
import { CrestId } from './types';

export type SpriteKey =
  | 'castle'
  | 'castle_stronghold'
  | 'barracks'
  | 'house'
  | 'apartment_mid'
  | 'apartment_tall'
  | 'farm'
  | 'quarry'
  | 'flag'
  | 'rifle_square'
  | 'rifle_diamond'
  | 'rifle_scout'
  | 'rifle_elite'
  | 'bomber'
  | 'flag_bearer'
  | 'rifle_bullet'
  | 'missile_1'
  | 'missile_2'
  | 'missile_3'
  | 'tank_hull'
  | 'tank_turret'
  | 'tank_shell'
  | 'tank';

export const SPRITE_PATHS: Record<Exclude<SpriteKey, 'tank'>, string> = {
  castle: '/assets/aistudio/Modern_Royal_Fortress_Game_Asset_9b9532dd.png',
  castle_stronghold: '/assets/aistudio/Fairy-Tale_Castle_Stronghold_83ff7bc4.png',
  barracks: '/assets/aistudio/Modern_Military_Base_Game_Asset_583ef27d.png',
  house: '/assets/aistudio/Modern_Suburban_House_Cutout_de815331.png',
  apartment_mid: '/assets/aistudio/Modern_Luxury_Apartment_Facade_ed9ec412.png',
  apartment_tall: '/assets/aistudio/Modern_Apartment_Building_Sprite_89ab96e6.png',
  farm: '/assets/aistudio/Colorful_Isometric_Farm_Tile__1__2e58fa93.png',
  quarry: '/assets/aistudio/Cartoon_Isometric_Workshop_Shed__1__16160cd3.png',
  flag: '/assets/aistudio/parcham_de7e6cc0.svg',
  rifle_square: '/assets/aistudio/oio_player_1_d97a0f77.svg',
  rifle_diamond: '/assets/aistudio/oio_payer_2_c1491082.svg',
  rifle_scout: '/assets/aistudio/O_player_5_65b69802.svg',
  rifle_elite: '/assets/aistudio/OO_Player_6_c30bd391.svg',
  bomber: '/assets/aistudio/bombcharcter_d2fea7bc.svg',
  flag_bearer: '/assets/aistudio/flag_bearer.svg',
  rifle_bullet: '/assets/aistudio/Glossy_Brass_Rifle_Cartridge_Sprite_e4302183.png',
  missile_1: '/assets/aistudio/Glossy_Retro_Rocket_Icon_69c9803d.png',
  missile_2: '/assets/aistudio/Glossy_Red_and_Gold_Rocket_Icon_5fb40ba0.png',
  missile_3: '/assets/aistudio/Glossy_Retro_Rocket_Icon__1__cae3f5ae.png',
  tank_hull: '/assets/aistudio/Top-Down_Olive_Tank_Hull_Illustration_7bb26c17.png',
  tank_turret: '/assets/aistudio/Top-Down_Olive_Tank_Turret_Sprite_26e9163d.png',
  tank_shell: '/assets/aistudio/Olive_Green_Rifle_Cartridge_Illustration_c43a0084.png',
};

export interface CroppedSprite {
  canvas: HTMLCanvasElement;
  charredCanvas?: HTMLCanvasElement;
  width: number;
  height: number;
  pivotX?: number;
  pivotY?: number;
  dataUrl: string;
}

export type SpriteAtlas = Partial<Record<SpriteKey, CroppedSprite>>;
export type CrestAtlas = Partial<Record<CrestId, HTMLImageElement>>;

function stripEdgeCheckerboard(data: Uint8ClampedArray, w: number, h: number): void {
  // Only strip if outer corners are opaque (e.g., baked white/gray checkerboard PNG like workshop shed)
  const cornerIdx = [
    0,
    (w - 1) * 4,
    (h - 1) * w * 4,
    ((h - 1) * w + (w - 1)) * 4,
  ];
  const hasOpaqueCorner = cornerIdx.some((i) => data[i + 3] > 20);
  if (!hasOpaqueCorner) return;

  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isBgPixel = (idx: number): boolean => {
    const a = data[idx + 3];
    if (a <= 20) return true;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    // White & light-gray checkerboard tiles are neutral (low saturation) and bright
    return minC >= 180 && maxC - minC <= 28;
  };

  const pushIfBg = (x: number, y: number) => {
    const p = y * w + x;
    if (visited[p]) return;
    if (isBgPixel(p * 4)) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    pushIfBg(x, 0);
    pushIfBg(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    pushIfBg(0, y);
    pushIfBg(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    data[p * 4 + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) pushIfBg(x - 1, y);
    if (x + 1 < w) pushIfBg(x + 1, y);
    if (y > 0) pushIfBg(x, y - 1);
    if (y + 1 < h) pushIfBg(x, y + 1);
  }

  // Soften 1px anti-aliased fringe along removed background pixels
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (visited[p]) continue;
      const idx = p * 4;
      const a = data[idx + 3];
      if (a <= 20) continue;
      const touchesBg =
        visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w];
      if (!touchesBg) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (minC >= 145 && maxC - minC <= 34) {
        data[idx + 3] = Math.round(a * 0.25);
      }
    }
  }
}

function buildCharredCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const charred = document.createElement('canvas');
  charred.width = src.width;
  charred.height = src.height;
  const cctx = charred.getContext('2d');
  if (!cctx) return charred;
  cctx.drawImage(src, 0, 0);
  const imgData = cctx.getImageData(0, 0, src.width, src.height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
    const soot = Math.max(8, Math.min(34, Math.round(lum * 0.14)));
    d[i] = soot + 2;
    d[i + 1] = soot;
    d[i + 2] = soot;
  }
  cctx.putImageData(imgData, 0, 0);
  return charred;
}

function createThumbnailDataUrl(source: HTMLCanvasElement, maxSize = 68): string {
  const scale = Math.min(1, maxSize / Math.max(1, source.width, source.height));
  if (scale >= 0.99 && source.width <= maxSize && source.height <= maxSize) {
    return source.toDataURL('image/png');
  }
  const tw = Math.max(1, Math.round(source.width * scale));
  const th = Math.max(1, Math.round(source.height * scale));
  const thumb = document.createElement('canvas');
  thumb.width = tw;
  thumb.height = th;
  const ctx = thumb.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(source, 0, 0, tw, th);
  return thumb.toDataURL('image/png');
}

function cropSpriteToCanvas(
  key: Exclude<SpriteKey, 'tank'>,
  img: HTMLImageElement,
  srcPath: string
): CroppedSprite {
  const isSvg = srcPath.toLowerCase().endsWith('.svg');
  const sampleW = isSvg ? 160 : 320;
  const sampleH = Math.round((img.naturalHeight / (img.naturalWidth || 1)) * sampleW) || sampleW;
  const temp = document.createElement('canvas');
  temp.width = sampleW;
  temp.height = sampleH;
  const tctx = temp.getContext('2d');
  if (!tctx) {
    return { canvas: temp, width: sampleW, height: sampleH, dataUrl: isSvg ? srcPath : '' };
  }
  tctx.drawImage(img, 0, 0, sampleW, sampleH);

  // SVG assets already have transparent backgrounds and crisp bounds; skip pixel BFS & PNG re-encoding
  if (isSvg) {
    return {
      canvas: temp,
      width: sampleW,
      height: sampleH,
      dataUrl: srcPath,
    };
  }

  const imgData = tctx.getImageData(0, 0, sampleW, sampleH);
  const { data } = imgData;

  stripEdgeCheckerboard(data, sampleW, sampleH);
  tctx.putImageData(imgData, 0, 0);

  let minX = sampleW;
  let minY = sampleH;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < sampleH; y++) {
    const rowOff = y * sampleW * 4 + 3;
    for (let x = 0; x < sampleW; x++) {
      if (data[rowOff + x * 4] > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return { canvas: temp, width: sampleW, height: sampleH, dataUrl: srcPath };
  }

  const pad = 4;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(sampleW - 1, maxX + pad);
  maxY = Math.min(sampleH - 1, maxY + pad);

  const cw = maxX - minX + 1;
  const ch = maxY - minY + 1;
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const octx = out.getContext('2d');
  if (octx) {
    octx.drawImage(temp, minX, minY, cw, ch, 0, 0, cw, ch);
  }

  let pivotX: number | undefined;
  let pivotY: number | undefined;
  let charredCanvas: HTMLCanvasElement | undefined;

  if (key === 'tank_hull') {
    const origRingX = (233.32 / 420) * sampleW;
    const origRingY = (108.43 / 229) * sampleH;
    pivotX = (origRingX - minX) / cw;
    pivotY = (origRingY - minY) / ch;
    charredCanvas = buildCharredCanvas(out);
  } else if (key === 'tank_turret') {
    const origDomeX = (136.5 / 420) * sampleW;
    const origDomeY = (113 / 229) * sampleH;
    pivotX = (origDomeX - minX) / cw;
    pivotY = (origDomeY - minY) / ch;
    charredCanvas = buildCharredCanvas(out);
  }

  const needsDataUrl =
    key === 'castle' ||
    key === 'barracks' ||
    key === 'house' ||
    key === 'apartment_mid' ||
    key === 'farm' ||
    key === 'quarry' ||
    key === 'missile_1' ||
    key === 'missile_2' ||
    key === 'missile_3';

  return {
    canvas: out,
    charredCanvas,
    width: cw,
    height: ch,
    pivotX,
    pivotY,
    dataUrl: needsDataUrl ? createThumbnailDataUrl(out, 68) : srcPath,
  };
}

function buildCompositeTankSprite(
  hull: CroppedSprite,
  turret: CroppedSprite
): CroppedSprite {
  const cw = 180;
  const ch = 110;
  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  const ctx = out.getContext('2d');
  if (ctx) {
    const hullW = 136;
    const hullH = hullW * (hull.height / Math.max(1, hull.width));
    const hullCx = cw * 0.44;
    const hullCy = ch * 0.5;
    const ringX = hullCx + ((hull.pivotX ?? 0.55) - 0.5) * hullW;
    const ringY = hullCy + ((hull.pivotY ?? 0.5) - 0.5) * hullH;

    ctx.fillStyle = '#1E211A';
    ctx.beginPath();
    ctx.arc(ringX, ringY, hullW * 0.14, 0, Math.PI * 2);
    ctx.fill();

    ctx.drawImage(hull.canvas, hullCx - hullW * 0.5, hullCy - hullH * 0.5, hullW, hullH);

    const turretScale = (hullW / Math.max(1, hull.width)) * 0.78;
    const turretW = turret.width * turretScale;
    const turretH = turret.height * turretScale;
    const tpX = (turret.pivotX ?? 0.3) * turretW;
    const tpY = (turret.pivotY ?? 0.5) * turretH;
    ctx.drawImage(turret.canvas, ringX - tpX, ringY - tpY, turretW, turretH);
  }
  return {
    canvas: out,
    width: cw,
    height: ch,
    dataUrl: createThumbnailDataUrl(out, 72),
  };
}

export async function loadSpriteAtlas(): Promise<SpriteAtlas> {
  const atlas: SpriteAtlas = {};
  const entries = Object.entries(SPRITE_PATHS) as [Exclude<SpriteKey, 'tank'>, string][];

  const loadedImgs = await Promise.all(
    entries.map(
      ([key, src]) =>
        new Promise<{ key: Exclude<SpriteKey, 'tank'>; src: string; img: HTMLImageElement | null }>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve({ key, src, img });
          img.onerror = () => resolve({ key, src, img: null });
          img.src = src;
        })
    )
  );

  let budgetStart = typeof performance !== 'undefined' ? performance.now() : 0;
  for (const { key, src, img } of loadedImgs) {
    if (!img) continue;
    try {
      atlas[key] = cropSpriteToCanvas(key, img, src);
    } catch {
      // Ignore taint or raster edge cases; canvas renderer also draws crisp vector fallbacks
    }
    if (typeof performance !== 'undefined' && performance.now() - budgetStart > 8) {
      await new Promise<void>((r) => setTimeout(r, 0));
      budgetStart = performance.now();
    }
  }

  if (atlas.tank_hull && atlas.tank_turret) {
    atlas.tank = buildCompositeTankSprite(atlas.tank_hull, atlas.tank_turret);
  }
  return atlas;
}

export async function loadCrestAtlas(): Promise<CrestAtlas> {
  const atlas: CrestAtlas = {};
  await Promise.all(
    CREST_OPTIONS.map(
      (opt) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            atlas[opt.id] = img;
            resolve();
          };
          img.onerror = () => resolve();
          img.src = opt.src;
        })
    )
  );
  return atlas;
}

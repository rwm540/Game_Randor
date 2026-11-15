import { CREST_OPTIONS } from './crests';
import { CrestId } from './types';

export type SpriteKey =
  | 'castle'
  | 'barracks'
  | 'house'
  | 'apartment_mid'
  | 'apartment_tall'
  | 'flag'
  | 'rifle_square'
  | 'rifle_diamond'
  | 'rifle_scout'
  | 'rifle_elite'
  | 'tank';

export const SPRITE_PATHS: Record<SpriteKey, string> = {
  castle: '/assets/aistudio/HomeRTS_9093f728.svg',
  barracks: '/assets/aistudio/damnegsvg_4955f5fd.svg',
  house: '/assets/aistudio/HomeH1_5d615760.svg',
  apartment_mid: '/assets/aistudio/aparteman_08800_b61eb21e.svg',
  apartment_tall: '/assets/aistudio/aparteman_dfa76454.svg',
  flag: '/assets/aistudio/parcham_de7e6cc0.svg',
  rifle_square: '/assets/aistudio/oio_player_1_d97a0f77.svg',
  rifle_diamond: '/assets/aistudio/oio_payer_2_c1491082.svg',
  rifle_scout: '/assets/aistudio/O_player_5_65b69802.svg',
  rifle_elite: '/assets/aistudio/OO_Player_6_c30bd391.svg',
  tank: '/assets/aistudio/tank_a22b9257.svg',
};

export interface CroppedSprite {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  dataUrl: string;
}

export type SpriteAtlas = Partial<Record<SpriteKey, CroppedSprite>>;
export type CrestAtlas = Partial<Record<CrestId, HTMLImageElement>>;

function cropSvgToCanvas(img: HTMLImageElement): CroppedSprite {
  const sampleW = 420;
  const sampleH = Math.round((img.naturalHeight / (img.naturalWidth || 1)) * sampleW) || 594;
  const temp = document.createElement('canvas');
  temp.width = sampleW;
  temp.height = sampleH;
  const tctx = temp.getContext('2d');
  if (!tctx) {
    return { canvas: temp, width: sampleW, height: sampleH, dataUrl: '' };
  }
  tctx.drawImage(img, 0, 0, sampleW, sampleH);
  const { data } = tctx.getImageData(0, 0, sampleW, sampleH);

  let minX = sampleW;
  let minY = sampleH;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < sampleH; y++) {
    for (let x = 0; x < sampleW; x++) {
      const alpha = data[(y * sampleW + x) * 4 + 3];
      if (alpha > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX <= minX || maxY <= minY) {
    return { canvas: temp, width: sampleW, height: sampleH, dataUrl: temp.toDataURL() };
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
  return {
    canvas: out,
    width: cw,
    height: ch,
    dataUrl: out.toDataURL(),
  };
}

export async function loadSpriteAtlas(): Promise<SpriteAtlas> {
  const atlas: SpriteAtlas = {};
  const entries = Object.entries(SPRITE_PATHS) as [SpriteKey, string][];

  await Promise.all(
    entries.map(
      ([key, src]) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => {
            try {
              atlas[key] = cropSvgToCanvas(img);
            } catch {
              // Ignore taint or raster edge cases; canvas renderer also draws crisp vector fallbacks
            }
            resolve();
          };
          img.onerror = () => resolve();
          img.src = src;
        })
    )
  );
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

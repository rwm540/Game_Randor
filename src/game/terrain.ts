import {
  EnemyFaction,
  Faction,
  FactionBaseLayout,
  HillPatch,
  ResourceNode,
  ResourceNodeKind,
  RiverBridge,
  RiverPath,
  RoadPath,
  TerrainBiome,
  TreeProp,
} from './types';

export interface BiomePalette {
  biome: TerrainBiome;
  labelFa: string;
  groundColor: string;
  gridColor: string;
  hillColor: string;
  hillStroke: string;
  riverColor: string;
  riverBankColor: string;
}

export const BIOME_PALETTES: Record<TerrainBiome, BiomePalette> = {
  meadow: {
    biome: 'meadow',
    labelFa: 'دشت سرسبز',
    groundColor: '#EAE6D3',
    gridColor: 'rgba(36, 34, 28, 0.055)',
    hillColor: 'rgba(132, 148, 108, 0.16)',
    hillStroke: 'rgba(84, 98, 66, 0.25)',
    riverColor: 'rgba(37, 99, 235, 0.28)',
    riverBankColor: 'rgba(180, 155, 114, 0.35)',
  },
  steppe: {
    biome: 'steppe',
    labelFa: 'فلات طلایی',
    groundColor: '#EFE4CE',
    gridColor: 'rgba(56, 42, 24, 0.055)',
    hillColor: 'rgba(186, 148, 92, 0.17)',
    hillStroke: 'rgba(128, 92, 48, 0.26)',
    riverColor: 'rgba(29, 78, 216, 0.24)',
    riverBankColor: 'rgba(196, 162, 110, 0.38)',
  },
  highland: {
    biome: 'highland',
    labelFa: 'کوهستان سنگی',
    groundColor: '#E5E3DC',
    gridColor: 'rgba(36, 34, 28, 0.065)',
    hillColor: 'rgba(120, 113, 108, 0.18)',
    hillStroke: 'rgba(68, 64, 60, 0.28)',
    riverColor: 'rgba(30, 64, 175, 0.26)',
    riverBankColor: 'rgba(148, 140, 128, 0.36)',
  },
  riverlands: {
    biome: 'riverlands',
    labelFa: 'دره پرآب',
    groundColor: '#E5E9DA',
    gridColor: 'rgba(28, 44, 34, 0.055)',
    hillColor: 'rgba(104, 138, 112, 0.15)',
    hillStroke: 'rgba(54, 88, 64, 0.24)',
    riverColor: 'rgba(37, 99, 235, 0.31)',
    riverBankColor: 'rgba(166, 148, 112, 0.34)',
  },
};

export function createSeededRng(seed: number): () => number {
  let s = (Math.floor(seed) >>> 0) || 0x6d2b79f5;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateRandomMapSeed(): number {
  return ((Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0) + 1;
}

export function selectBiomeForSeed(seed: number): BiomePalette {
  const biomes: TerrainBiome[] = ['meadow', 'steppe', 'highland', 'riverlands'];
  const idx = Math.abs(Math.floor(seed)) % biomes.length;
  return BIOME_PALETTES[biomes[idx]];
}

export function generateFactionLayouts(
  seed: number,
  enemies: EnemyFaction[],
  worldW: number,
  worldH: number
): Record<Faction, FactionBaseLayout> {
  const rng = createSeededRng(seed ^ 0x9e3779b9);
  const layouts = {} as Record<Faction, FactionBaseLayout>;

  // Pick one of 4 safe starting corners for player based on seed so every match starts freshly
  const cornerIdx = Math.floor(rng() * 4);
  const playerCorners: Array<{ x: number; y: number; dx: number; dy: number }> = [
    { x: 340, y: worldH - 340, dx: 1, dy: -1 },
    { x: worldW - 340, y: worldH - 340, dx: -1, dy: -1 },
    { x: 340, y: 340, dx: 1, dy: 1 },
    { x: worldW - 340, y: 340, dx: -1, dy: 1 },
  ];
  const pCorner = playerCorners[cornerIdx];
  const pFrontAngle = Math.atan2(worldH * 0.5 - pCorner.y, worldW * 0.5 - pCorner.x);
  const homeHalfW = Math.round(worldW * 0.42);
  const homeHalfH = Math.round(worldH * 0.42);

  layouts.player = {
    castleX: pCorner.x,
    castleY: pCorner.y,
    dirX: pCorner.dx,
    dirY: pCorner.dy,
    frontAngle: pFrontAngle,
    zoneBounds: {
      minX: pCorner.dx > 0 ? 70 : worldW - homeHalfW,
      maxX: pCorner.dx > 0 ? homeHalfW : worldW - 70,
      minY: pCorner.dy > 0 ? 70 : worldH - homeHalfH,
      maxY: pCorner.dy > 0 ? homeHalfH : worldH - 70,
    },
  };

  // Candidate ring + interior frontier sectors spread across the massive battlefield
  const candidateSlots: Array<[number, number]> = [
    [0.91, 0.13],
    [0.10, 0.13],
    [0.90, 0.87],
    [0.10, 0.87],
    [0.50, 0.11],
    [0.50, 0.89],
    [0.92, 0.50],
    [0.09, 0.50],
    [0.30, 0.15],
    [0.70, 0.15],
    [0.30, 0.85],
    [0.70, 0.85],
    [0.27, 0.38],
    [0.73, 0.38],
    [0.27, 0.62],
    [0.73, 0.62],
    [0.50, 0.30],
    [0.50, 0.70],
  ];

  // Shuffle candidate slots deterministically per map seed
  const shuffled = [...candidateSlots];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const placedCastles: Array<{ x: number; y: number }> = [{ x: pCorner.x, y: pCorner.y }];
  const minPlayerDist = Math.min(worldW, worldH) * 0.42;
  const minRivalDist = Math.min(worldW, worldH) * 0.19;

  for (let i = 0; i < 12; i++) {
    const ef = `enemy_${i + 1}` as EnemyFaction;
    let chosenX = Math.round(worldW * 0.85);
    let chosenY = Math.round(worldH * 0.15);

    for (const [nx, ny] of shuffled) {
      const jitterX = (rng() - 0.5) * 0.045 * worldW;
      const jitterY = (rng() - 0.5) * 0.045 * worldH;
      const tx = Math.round(Math.max(280, Math.min(worldW - 280, nx * worldW + jitterX)));
      const ty = Math.round(Math.max(280, Math.min(worldH - 280, ny * worldH + jitterY)));

      const distToPlayer = Math.hypot(tx - pCorner.x, ty - pCorner.y);
      if (distToPlayer < minPlayerDist) continue;

      const tooCloseToOther = placedCastles.some(
        (c, idx) => idx > 0 && Math.hypot(c.x - tx, c.y - ty) < minRivalDist
      );
      if (tooCloseToOther) continue;

      chosenX = tx;
      chosenY = ty;
      break;
    }

    if (i < enemies.length) {
      placedCastles.push({ x: chosenX, y: chosenY });
    }

    const toCenterAngle = Math.atan2(worldH * 0.5 - chosenY, worldW * 0.5 - chosenX);
    const dirX = Math.cos(toCenterAngle) >= 0 ? 1 : -1;
    const dirY = Math.sin(toCenterAngle) >= 0 ? 1 : -1;
    const padX = enemies.length <= 4 ? 720 : 560;
    const padY = enemies.length <= 4 ? 540 : 440;

    layouts[ef] = {
      castleX: chosenX,
      castleY: chosenY,
      dirX,
      dirY,
      frontAngle: toCenterAngle,
      zoneBounds: {
        minX: Math.max(80, chosenX - padX),
        maxX: Math.min(worldW - 80, chosenX + padX),
        minY: Math.max(80, chosenY - padY),
        maxY: Math.min(worldH - 80, chosenY + padY),
      },
    };
  }

  return layouts;
}

function buildRiver(
  rng: () => number,
  orientation: 'vertical' | 'horizontal' | 'diagonal',
  worldW: number,
  worldH: number
): RiverPath {
  const points: Array<{ x: number; y: number }> = [];
  const steps = 9;
  const offset = (rng() - 0.5) * 0.16;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wave = Math.sin(t * Math.PI * (1.8 + rng() * 1.1) + rng() * 0.6) * 0.065;
    let x = worldW * 0.5;
    let y = worldH * 0.5;
    if (orientation === 'vertical') {
      x = worldW * (0.5 + offset + wave);
      y = worldH * (0.04 + t * 0.92);
    } else if (orientation === 'horizontal') {
      x = worldW * (0.04 + t * 0.92);
      y = worldH * (0.5 + offset + wave);
    } else {
      x = worldW * (0.12 + t * 0.76 + wave * 0.7);
      y = worldH * (0.86 - t * 0.72 + wave * 0.5);
    }
    points.push({ x: Math.round(x), y: Math.round(y) });
  }

  const bridges: RiverBridge[] = [2, 4, 6].map((idx) => {
    const prev = points[Math.max(0, idx - 1)];
    const next = points[Math.min(points.length - 1, idx + 1)];
    return {
      x: points[idx].x,
      y: points[idx].y,
      angle: Math.atan2(next.y - prev.y, next.x - prev.x) + Math.PI * 0.5,
      width: 115,
    };
  });

  return {
    points,
    width: 38 + Math.round(rng() * 14),
    bridges,
  };
}

function distPointToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 0.0001) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function isPointNearRoad(roads: RoadPath[], x: number, y: number, extraPad = 14): boolean {
  for (const r of roads) {
    const half = r.width * 0.5 + extraPad;
    for (let i = 0; i < r.points.length - 1; i++) {
      if (
        distPointToSegment(
          x,
          y,
          r.points[i].x,
          r.points[i].y,
          r.points[i + 1].x,
          r.points[i + 1].y
        ) <= half
      ) {
        return true;
      }
    }
  }
  return false;
}

function generateProceduralRoads(
  rng: () => number,
  worldW: number,
  worldH: number,
  baseCenters: Array<{ x: number; y: number }>,
  rivers: RiverPath[]
): RoadPath[] {
  const bridges = rivers.flatMap((r) => r.bridges);
  const centralBridge =
    bridges.length > 0
      ? bridges.reduce((best, cur) =>
          Math.hypot(cur.x - worldW * 0.5, cur.y - worldH * 0.5) <
          Math.hypot(best.x - worldW * 0.5, best.y - worldH * 0.5)
            ? cur
            : best
        )
      : { x: worldW * 0.5, y: worldH * 0.5 };

  const hubX = Math.round((worldW * 0.5 + centralBridge.x) * 0.5);
  const hubY = Math.round((worldH * 0.5 + centralBridge.y) * 0.5);

  const roads: RoadPath[] = [];

  // 1. Primary 4-lane divided highway crossing the battlefield border-to-border through the central hub
  const hwOffsetLeft = Math.round(worldH * (0.24 + rng() * 0.52));
  const hwOffsetRight = Math.round(worldH * (0.24 + rng() * 0.52));
  roads.push({
    id: 'road_highway_main',
    kind: 'highway',
    width: 78,
    points: [
      { x: 14, y: hwOffsetLeft },
      { x: Math.round(worldW * 0.28), y: Math.round((hwOffsetLeft + hubY) * 0.5 + (rng() - 0.5) * 140) },
      { x: hubX, y: hubY },
      { x: Math.round(worldW * 0.72), y: Math.round((hubY + hwOffsetRight) * 0.5 + (rng() - 0.5) * 140) },
      { x: worldW - 14, y: hwOffsetRight },
    ],
  });

  // 2. Weathered 2-lane arterial road running North <-> South border-to-border through the crossroads
  const topX = Math.round(worldW * (0.28 + rng() * 0.44));
  const botX = Math.round(worldW * (0.28 + rng() * 0.44));
  roads.push({
    id: 'road_weathered_ns',
    kind: 'weathered',
    width: 56,
    points: [
      { x: topX, y: 14 },
      { x: Math.round((topX + hubX) * 0.5 + (rng() - 0.5) * 180), y: Math.round(worldH * 0.28) },
      { x: hubX, y: hubY },
      { x: Math.round((botX + hubX) * 0.5 + (rng() - 0.5) * 180), y: Math.round(worldH * 0.72) },
      { x: botX, y: worldH - 14 },
    ],
  });

  // 3. Seamless asphalt frontier spurs starting clear of each base plaza (~470px toward crossroads)
  const makeFrontierPoint = (base: { x: number; y: number }) => {
    const dx = hubX - base.x;
    const dy = hubY - base.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const offset = Math.min(dist * 0.42, 470);
    return {
      x: Math.round(base.x + (dx / dist) * offset),
      y: Math.round(base.y + (dy / dist) * offset),
    };
  };

  const pBase = baseCenters[0];
  if (pBase) {
    const fp = makeFrontierPoint(pBase);
    roads.push({
      id: 'road_seamless_frontier_a',
      kind: 'seamless',
      width: 50,
      points: [
        fp,
        { x: Math.round((fp.x + hubX) * 0.5 + (rng() - 0.5) * 140), y: Math.round((fp.y + hubY) * 0.5 + (rng() - 0.5) * 110) },
        { x: hubX, y: hubY },
      ],
    });
  }

  const oppositeBase = baseCenters[1] ?? { x: worldW - 400, y: 400 };
  const oppFp = makeFrontierPoint(oppositeBase);
  roads.push({
    id: 'road_seamless_frontier_b',
    kind: 'seamless',
    width: 50,
    points: [
      { x: hubX, y: hubY },
      { x: Math.round((oppFp.x + hubX) * 0.5 + (rng() - 0.5) * 140), y: Math.round((oppFp.y + hubY) * 0.5 + (rng() - 0.5) * 110) },
      oppFp,
    ],
  });

  return roads;
}

export function generateProceduralTerrain(params: {
  seed: number;
  worldW: number;
  worldH: number;
  enemyCount: number;
  baseCenters: Array<{ x: number; y: number }>;
}): {
  palette: BiomePalette;
  rivers: RiverPath[];
  roads: RoadPath[];
  hills: HillPatch[];
  resourceNodes: ResourceNode[];
  trees: TreeProp[];
} {
  const { seed, worldW, worldH, enemyCount, baseCenters } = params;
  const rng = createSeededRng(seed);
  const palette = selectBiomeForSeed(seed);

  const isNearBase = (x: number, y: number, minDist: number) =>
    baseCenters.some((c) => Math.hypot(c.x - x, c.y - y) < minDist);

  // 1. Procedural Rivers (changes layout every match)
  const riverLayoutRoll = Math.floor(rng() * 3);
  const rivers: RiverPath[] = [];
  if (riverLayoutRoll === 0) {
    rivers.push(buildRiver(rng, 'vertical', worldW, worldH));
    rivers.push(buildRiver(rng, 'horizontal', worldW, worldH));
  } else if (riverLayoutRoll === 1) {
    rivers.push(buildRiver(rng, 'diagonal', worldW, worldH));
    rivers.push(buildRiver(rng, 'vertical', worldW, worldH));
  } else {
    rivers.push(buildRiver(rng, 'horizontal', worldW, worldH));
    rivers.push(buildRiver(rng, 'diagonal', worldW, worldH));
  }

  // 1b. Procedural Asphalt Roads (3 distinct textures: highway, weathered, seamless)
  const roads = generateProceduralRoads(rng, worldW, worldH, baseCenters, rivers);

  // 2. Hills & Elevated Stone Plateaus
  const hills: HillPatch[] = [];
  const hillCount = 12 + Math.floor(rng() * 6);
  for (let i = 0; i < hillCount; i++) {
    const x = Math.round(240 + rng() * (worldW - 480));
    const y = Math.round(220 + rng() * (worldH - 440));
    if (isNearBase(x, y, 420)) continue;
    hills.push({
      x,
      y,
      rx: 130 + Math.round(rng() * 140),
      ry: 85 + Math.round(rng() * 95),
      rotation: rng() * Math.PI,
    });
  }

  // 3. Expanded Resource Nodes (36..48 rich deposits across the larger battlefield)
  const resourceNodes: ResourceNode[] = [];
  const kinds: ResourceNodeKind[] = ['water', 'wheat', 'wood', 'stone'];
  const totalNodes = enemyCount <= 4 ? 36 : enemyCount <= 8 ? 42 : 48;

  // Ensure 4 guaranteed nearby starter expansion nodes around player's base
  const pBase = baseCenters[0];
  if (pBase) {
    const toCenterAng = Math.atan2(worldH * 0.5 - pBase.y, worldW * 0.5 - pBase.x);
    for (let k = 0; k < 4; k++) {
      const ang = toCenterAng + (k - 1.5) * 0.48;
      const dist = 540 + k * 70;
      const nx = Math.round(Math.max(150, Math.min(worldW - 150, pBase.x + Math.cos(ang) * dist)));
      const ny = Math.round(Math.max(150, Math.min(worldH - 150, pBase.y + Math.sin(ang) * dist)));
      resourceNodes.push({
        id: `res_starter_${k}`,
        kind: kinds[k],
        x: nx,
        y: ny,
        radius: 48,
        remaining: 3200,
        maxAmount: 3200,
      });
    }
  }

  // Rich central contested valley & world-wide clusters
  let attempts = 0;
  while (resourceNodes.length < totalNodes && attempts < 400) {
    attempts += 1;
    const kind = kinds[resourceNodes.length % kinds.length];
    const inCenterBias = resourceNodes.length < 14;
    const x = inCenterBias
      ? Math.round(worldW * (0.32 + rng() * 0.36))
      : Math.round(210 + rng() * (worldW - 420));
    const y = inCenterBias
      ? Math.round(worldH * (0.28 + rng() * 0.44))
      : Math.round(190 + rng() * (worldH - 380));

    if (isNearBase(x, y, 360)) continue;
    const overlapsNode = resourceNodes.some((n) => Math.hypot(n.x - x, n.y - y) < 230);
    if (overlapsNode) continue;

    const capacity = inCenterBias ? 4200 : 3000 + Math.round(rng() * 800);
    resourceNodes.push({
      id: `res_${resourceNodes.length}`,
      kind,
      x,
      y,
      radius: inCenterBias ? 50 : 44,
      remaining: capacity,
      maxAmount: capacity,
    });
  }

  // 4. Procedural 2D Trees (درخت) clustered naturally around wood groves, hills & open plains
  const trees: TreeProp[] = [];
  const targetTrees = enemyCount <= 4 ? 72 : enemyCount <= 8 ? 92 : 115;
  const variants: Array<TreeProp['variant']> = ['pine', 'oak', 'cypress'];
  const treeTints = ['#166534', '#15803D', '#3F6212', '#14532D', '#2F5D3A'];

  // Place clusters near wood deposits first
  const woodNodes = resourceNodes.filter((n) => n.kind === 'wood');
  for (const wn of woodNodes) {
    const clusterCount = 3 + Math.floor(rng() * 3);
    for (let j = 0; j < clusterCount && trees.length < targetTrees; j++) {
      const ang = (j / clusterCount) * Math.PI * 2 + rng() * 0.6;
      const dist = 66 + rng() * 90;
      const tx = Math.round(Math.max(100, Math.min(worldW - 100, wn.x + Math.cos(ang) * dist)));
      const ty = Math.round(Math.max(100, Math.min(worldH - 100, wn.y + Math.sin(ang) * dist)));
      if (isNearBase(tx, ty, 380)) continue;
      if (isPointNearRoad(roads, tx, ty, 24)) continue;
      if (trees.some((t) => Math.hypot(t.x - tx, t.y - ty) < 48)) continue;
      trees.push({
        id: `tree_${trees.length}`,
        x: tx,
        y: ty,
        radius: 17 + Math.round(rng() * 10),
        variant: variants[Math.floor(rng() * variants.length)],
        swayOffset: rng() * Math.PI * 2,
        tint: treeTints[Math.floor(rng() * treeTints.length)],
      });
    }
  }

  // Fill remaining groves across the battlefield
  let treeAttempts = 0;
  while (trees.length < targetTrees && treeAttempts < 600) {
    treeAttempts += 1;
    const gx = Math.round(140 + rng() * (worldW - 280));
    const gy = Math.round(140 + rng() * (worldH - 280));
    if (isNearBase(gx, gy, 390)) continue;
    const onNode = resourceNodes.some((n) => Math.hypot(n.x - gx, n.y - gy) < n.radius + 40);
    if (onNode) continue;
    if (isPointNearRoad(roads, gx, gy, 24)) continue;
    const nearRiver = rivers.some((r) =>
      r.points.some((pt) => Math.hypot(pt.x - gx, pt.y - gy) < r.width + 24)
    );
    if (nearRiver) continue;
    if (trees.some((t) => Math.hypot(t.x - gx, t.y - gy) < 52)) continue;

    trees.push({
      id: `tree_${trees.length}`,
      x: gx,
      y: gy,
      radius: 16 + Math.round(rng() * 12),
      variant: variants[Math.floor(rng() * variants.length)],
      swayOffset: rng() * Math.PI * 2,
      tint: treeTints[Math.floor(rng() * treeTints.length)],
    });
  }

  return { palette, rivers, roads, hills, resourceNodes, trees };
}

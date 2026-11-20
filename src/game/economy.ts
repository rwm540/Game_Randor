import {
  BuildingKind,
  CoinMarketState,
  CoinPurchaseRecord,
  GameMode,
  MissileKind,
  ResourceNodeKind,
  Resources,
  UnitKind,
  WalletProfile,
} from './types';

export const COIN_ICON_SRC = '/assets/aistudio/bronze-coin-dollar-icon_ec1c6843.svg';
export const BASE_COIN_PRICE_USD = 0.5;
export const MIN_COIN_PRICE_USD = 0.25;
export const MAX_COIN_PRICE_USD = 0.5;
export const MIN_LIVE_DEPOSIT_USD = 1;
export const MAX_LIVE_DEPOSIT_USD = 1000;
export const WORKERS_PER_FARM = 3;
export const WORKERS_PER_QUARRY = 4;

/**
 * Demo mode high-scale dollar pricing:
 * - Heavy Tank: $50,000
 * - Infantry units: $1,000 to $5,000
 */
export const DEMO_UNIT_DOLLAR_COSTS: Record<UnitKind, number> = {
  rifle_scout: 1000,
  rifle_square: 2000,
  rifle_diamond: 3500,
  rifle_elite: 5000,
  flag_bearer: 8000,
  bomber: 12000,
  tank: 50000,
};

/**
 * Live mode low-scale real-money dollar pricing (matches $1–$1,000 deposit scale):
 * - Heavy Tank: $100
 * - Infantry units: $5 to $50
 */
export const LIVE_UNIT_DOLLAR_COSTS: Record<UnitKind, number> = {
  rifle_scout: 5,
  rifle_square: 15,
  rifle_diamond: 30,
  rifle_elite: 50,
  flag_bearer: 35,
  bomber: 65,
  tank: 100,
};

export function getUnitDollarCost(kind: UnitKind, mode: GameMode): number {
  return mode === 'demo' ? DEMO_UNIT_DOLLAR_COSTS[kind] : LIVE_UNIT_DOLLAR_COSTS[kind];
}

export const DEMO_BUILDING_DOLLAR_COSTS: Record<BuildingKind, number> = {
  castle: 0,
  house: 2500,
  apartment: 6000,
  barracks: 1_000_000,
  farm: 0,
  quarry: 0,
  wall: 500,
  trench: 1000,
};

export const LIVE_BUILDING_DOLLAR_COSTS: Record<BuildingKind, number> = {
  castle: 0,
  house: 5,
  apartment: 12,
  barracks: 250,
  farm: 0,
  quarry: 0,
  wall: 1,
  trench: 2,
};

export function getBuildingDollarCost(kind: BuildingKind, mode: GameMode): number {
  return mode === 'demo' ? DEMO_BUILDING_DOLLAR_COSTS[kind] : LIVE_BUILDING_DOLLAR_COSTS[kind];
}

export interface MissileBlueprint {
  kind: MissileKind;
  labelFa: string;
  labelEn: string;
  costDollars: number;
  rangeKm: number;
  speed: number;
  blastRadius: number;
  unitDamage: number;
  buildingDamage: number;
}

export const MISSILE_BLUEPRINTS: Record<MissileKind, MissileBlueprint> = {
  missile_1: {
    kind: 'missile_1',
    labelFa: 'موشک تاکتیکی ۱',
    labelEn: 'Tactical Missile I',
    costDollars: 1_000_000,
    rangeKm: 2000,
    speed: 840,
    blastRadius: 155,
    unitDamage: 520,
    buildingDamage: 540,
  },
  missile_2: {
    kind: 'missile_2',
    labelFa: 'موشک بالستیک ۲',
    labelEn: 'Ballistic Missile II',
    costDollars: 5_000_000,
    rangeKm: 5000,
    speed: 960,
    blastRadius: 235,
    unitDamage: 1050,
    buildingDamage: 1050,
  },
  missile_3: {
    kind: 'missile_3',
    labelFa: 'موشک قاره‌پیمای ۳',
    labelEn: 'Strategic ICBM III',
    costDollars: 10_000_000,
    rangeKm: 10000,
    speed: 1120,
    blastRadius: 340,
    unitDamage: 1850,
    buildingDamage: 1900,
  },
};

/**
 * Converts a real USD Polygon deposit ($1 to $1,000) into in-game dollars.
 * Formula: base coin value is $0.50 (so $10 = 20 coins), doubled in-game => 4x USD.
 * Example: $10 deposit => $40 Game $.
 */
export function convertDepositUsdToGameDollars(depositUsd: number): number {
  if (!Number.isFinite(depositUsd) || depositUsd <= 0) return 0;
  const clamped = Math.max(MIN_LIVE_DEPOSIT_USD, Math.min(MAX_LIVE_DEPOSIT_USD, depositUsd));
  return Math.round(clamped * 4 * 100) / 100;
}

export function formatGameDollars(amount: number, mode: GameMode = 'demo'): string {
  const val = Math.max(0, amount);
  if (mode === 'demo' || val >= 100) {
    return `$${Math.round(val).toLocaleString('en-US')}`;
  }
  return `$${val.toFixed(2)}`;
}

export interface ResourceMarketPrice {
  buyPerUnit: number;
  sellPerUnit: number;
}

export function getSystemResourcePrices(
  mode: GameMode,
  tickSeed = 0
): Record<ResourceNodeKind, ResourceMarketPrice> {
  const waveA = Math.sin(tickSeed * 0.8 + 0.4) * 0.14;
  const waveB = Math.cos(tickSeed * 1.15) * 0.14;
  if (mode === 'demo') {
    return {
      water: {
        buyPerUnit: Math.max(1, Math.round(9 * (1 + waveA))),
        sellPerUnit: Math.max(1, Math.round(7 * (1 + waveA))),
      },
      wheat: {
        buyPerUnit: Math.max(1, Math.round(10 * (1 - waveB))),
        sellPerUnit: Math.max(1, Math.round(8 * (1 - waveB))),
      },
      wood: {
        buyPerUnit: Math.max(1, Math.round(12 * (1 + waveB))),
        sellPerUnit: Math.max(1, Math.round(9 * (1 + waveB))),
      },
      stone: {
        buyPerUnit: Math.max(1, Math.round(15 * (1 - waveA))),
        sellPerUnit: Math.max(1, Math.round(11 * (1 - waveA))),
      },
    };
  }
  return {
    water: {
      buyPerUnit: Number((0.004 * (1 + waveA)).toFixed(3)),
      sellPerUnit: Number((0.003 * (1 + waveA)).toFixed(3)),
    },
    wheat: {
      buyPerUnit: Number((0.005 * (1 - waveB)).toFixed(3)),
      sellPerUnit: Number((0.004 * (1 - waveB)).toFixed(3)),
    },
    wood: {
      buyPerUnit: Number((0.006 * (1 + waveB)).toFixed(3)),
      sellPerUnit: Number((0.004 * (1 + waveB)).toFixed(3)),
    },
    stone: {
      buyPerUnit: Number((0.007 * (1 - waveA)).toFixed(3)),
      sellPerUnit: Number((0.005 * (1 - waveA)).toFixed(3)),
    },
  };
}

export interface BuildingBlueprint {
  kind: BuildingKind;
  labelFa: string;
  labelEn: string;
  roleHint: string;
  woodCost: number;
  stoneCost: number;
  maxHp: number;
  width: number;
  height: number;
  popBonus: number;
  waterPerSec: number;
  wheatPerSec: number;
  woodPerSec: number;
  stonePerSec: number;
}

export const BUILDING_BLUEPRINTS: Record<BuildingKind, BuildingBlueprint> = {
  castle: {
    kind: 'castle',
    labelFa: 'قلعه فرماندهی',
    labelEn: 'Command Castle',
    roleHint: 'مرکز فرماندهی و پرچم قلمرو',
    woodCost: 0,
    stoneCost: 0,
    maxHp: 1400,
    width: 148,
    height: 112,
    popBonus: 8,
    waterPerSec: 1.5,
    wheatPerSec: 1.5,
    woodPerSec: 2.2,
    stonePerSec: 1.8,
  },
  house: {
    kind: 'house',
    labelFa: 'خانه مسکونی',
    labelEn: 'House',
    roleHint: '+۶ ظرفیت نیرو · ساخت با دلار',
    woodCost: 0,
    stoneCost: 0,
    maxHp: 320,
    width: 86,
    height: 62,
    popBonus: 6,
    waterPerSec: 0,
    wheatPerSec: 0,
    woodPerSec: 0.4,
    stonePerSec: 0.2,
  },
  apartment: {
    kind: 'apartment',
    labelFa: 'برج مسکونی',
    labelEn: 'Apartment',
    roleHint: '+۱۴ ظرفیت نیرو · ساخت با دلار',
    woodCost: 0,
    stoneCost: 0,
    maxHp: 560,
    width: 78,
    height: 120,
    popBonus: 14,
    waterPerSec: 0.5,
    wheatPerSec: 0.5,
    woodPerSec: 0.8,
    stonePerSec: 0.6,
  },
  barracks: {
    kind: 'barracks',
    labelFa: 'پادگان نظامی',
    labelEn: 'Barracks',
    roleHint: 'اعزام تفنگدار و تانک · ساخت با دلار',
    woodCost: 0,
    stoneCost: 0,
    maxHp: 580,
    width: 136,
    height: 82,
    popBonus: 2,
    waterPerSec: 0,
    wheatPerSec: 0,
    woodPerSec: 0,
    stonePerSec: 0,
  },
  farm: {
    kind: 'farm',
    labelFa: 'مزرعه گندم و چاه آب',
    labelEn: 'Wheat & Water Well',
    roleHint: 'تولید غذا · ۳ کارگر از جمعیت · بدون دلار',
    woodCost: 50,
    stoneCost: 25,
    maxHp: 280,
    width: 90,
    height: 68,
    popBonus: 0,
    waterPerSec: 3.4,
    wheatPerSec: 3.4,
    woodPerSec: 0,
    stonePerSec: 0,
  },
  quarry: {
    kind: 'quarry',
    labelFa: 'کارگاه چوب و سنگ',
    labelEn: 'Timber & Stone Yard',
    roleHint: 'استخراج چوب و سنگ · ۴ کارگر از جمعیت · بدون دلار',
    woodCost: 40,
    stoneCost: 40,
    maxHp: 340,
    width: 92,
    height: 68,
    popBonus: 0,
    waterPerSec: 0,
    wheatPerSec: 0,
    woodPerSec: 3.2,
    stonePerSec: 2.8,
  },
  wall: {
    kind: 'wall',
    labelFa: 'دیوار دفاعی سه‌بعدی',
    labelEn: '3D Fort Wall',
    roleHint: 'ضد گلوله پیاده · فقط با تانک تخریب می‌شود',
    woodCost: 0,
    stoneCost: 0,
    maxHp: 260,
    width: 52,
    height: 44,
    popBonus: 0,
    waterPerSec: 0,
    wheatPerSec: 0,
    woodPerSec: 0,
    stonePerSec: 0,
  },
  trench: {
    kind: 'trench',
    labelFa: 'سنگر جبهه (گونی)',
    labelEn: 'Sandbag Trench',
    roleHint: 'پناهگاه خط مقدم (-۳۵٪ خسارت نیروها)',
    woodCost: 0,
    stoneCost: 0,
    maxHp: 310,
    width: 64,
    height: 40,
    popBonus: 0,
    waterPerSec: 0,
    wheatPerSec: 0,
    woodPerSec: 0,
    stonePerSec: 0,
  },
};

export interface UnitBlueprint {
  kind: UnitKind;
  labelFa: string;
  labelEn: string;
  roleHint: string;
  waterCost: number;
  wheatCost: number;
  woodCost: number;
  stoneCost: number;
  trainTime: number;
  maxHp: number;
  damage: number;
  range: number;
  fireRate: number;
  speed: number;
  radius: number;
}

export const UNIT_BLUEPRINTS: Record<UnitKind, UnitBlueprint> = {
  rifle_square: {
    kind: 'rifle_square',
    labelFa: 'تفنگدار خط مقدم',
    labelEn: 'Line Rifleman',
    roleHint: 'نیروی پیاده تفنگدار متعادل',
    waterCost: 14,
    wheatCost: 16,
    woodCost: 8,
    stoneCost: 0,
    trainTime: 2.2,
    maxHp: 85,
    damage: 31,
    range: 185,
    fireRate: 0.72,
    speed: 78,
    radius: 17,
  },
  rifle_diamond: {
    kind: 'rifle_diamond',
    labelFa: 'تکاور الماس',
    labelEn: 'Diamond Ranger',
    roleHint: 'تیراندازی رگباری · برد بلند',
    waterCost: 18,
    wheatCost: 20,
    woodCost: 12,
    stoneCost: 6,
    trainTime: 2.8,
    maxHp: 90,
    damage: 33,
    range: 230,
    fireRate: 0.9,
    speed: 82,
    radius: 17,
  },
  rifle_scout: {
    kind: 'rifle_scout',
    labelFa: 'پیشرو سریع',
    labelEn: 'Scout Rifle',
    roleHint: 'تیراندازی رگباری · یورش سریع',
    waterCost: 12,
    wheatCost: 12,
    woodCost: 6,
    stoneCost: 0,
    trainTime: 1.7,
    maxHp: 72,
    damage: 26,
    range: 165,
    fireRate: 0.55,
    speed: 108,
    radius: 16,
  },
  rifle_elite: {
    kind: 'rifle_elite',
    labelFa: 'گارد ویژه آبی',
    labelEn: 'Vanguard Elite',
    roleHint: 'زره قوی · شلیک رگباری سنگین',
    waterCost: 24,
    wheatCost: 26,
    woodCost: 15,
    stoneCost: 14,
    trainTime: 3.4,
    maxHp: 110,
    damage: 40,
    range: 215,
    fireRate: 0.78,
    speed: 76,
    radius: 18,
  },
  bomber: {
    kind: 'bomber',
    labelFa: 'توپ‌انداز (بمب‌افکن)',
    labelEn: 'Bomber',
    roleHint: 'ضدتانک سنگین · نابودی تانک با ۲ شلیک',
    waterCost: 22,
    wheatCost: 24,
    woodCost: 22,
    stoneCost: 26,
    trainTime: 3.8,
    maxHp: 95,
    damage: 145,
    range: 240,
    fireRate: 1.75,
    speed: 68,
    radius: 19,
  },
  flag_bearer: {
    kind: 'flag_bearer',
    labelFa: 'پرچمدار قلمرو',
    labelEn: 'Flag Bearer',
    roleHint: 'پیشروی = افزایش متراژ زمین · عقب‌نشینی = کاهش متراژ زمین',
    waterCost: 16,
    wheatCost: 18,
    woodCost: 22,
    stoneCost: 12,
    trainTime: 3.0,
    maxHp: 145,
    damage: 20,
    range: 145,
    fireRate: 0.95,
    speed: 78,
    radius: 18,
  },
  tank: {
    kind: 'tank',
    labelFa: 'تانک زرهی سنگین',
    labelEn: 'Heavy Battle Tank',
    roleHint: 'توپ سنگین · تخریب دیوار، قلعه و صف دشمن',
    waterCost: 25,
    wheatCost: 25,
    woodCost: 45,
    stoneCost: 55,
    trainTime: 5.5,
    maxHp: 340,
    damage: 75,
    range: 265,
    fireRate: 1.65,
    speed: 52,
    radius: 26,
  },
};

export interface CoinSupplyPack {
  id: 'rations' | 'materials' | 'tank_squad';
  labelFa: string;
  roleHint: string;
  coinCost: number;
}

export const COIN_SUPPLY_PACKS: CoinSupplyPack[] = [
  {
    id: 'rations',
    labelFa: 'تدارکات آب و گندم',
    roleHint: '+۱۴۰ آب و +۱۴۰ گندم فوری',
    coinCost: 2,
  },
  {
    id: 'materials',
    labelFa: 'محموله چوب و سنگ',
    roleHint: '+۱۲۰ چوب و +۱۲۰ سنگ ساخت‌وساز',
    coinCost: 3,
  },
  {
    id: 'tank_squad',
    labelFa: 'اعزام تانک ویژه',
    roleHint: 'احضار فوری ۱ تانک + ۲ تفنگدار',
    coinCost: 5,
  },
];

export function canAffordBuilding(
  resources: Resources,
  kind: BuildingKind,
  dollars?: number,
  mode: GameMode = 'demo'
): boolean {
  const bp = BUILDING_BLUEPRINTS[kind];
  const hasMaterials = resources.wood >= bp.woodCost && resources.stone >= bp.stoneCost;
  if (!hasMaterials) return false;
  if (dollars === undefined) return true;
  return dollars >= getBuildingDollarCost(kind, mode);
}

export function deductBuildingCost(resources: Resources, kind: BuildingKind): Resources {
  const bp = BUILDING_BLUEPRINTS[kind];
  return {
    ...resources,
    wood: Math.max(0, resources.wood - bp.woodCost),
    stone: Math.max(0, resources.stone - bp.stoneCost),
  };
}

export function deductBuildingFull(
  resources: Resources,
  dollars: number,
  kind: BuildingKind,
  mode: GameMode
): { resources: Resources; dollars: number } {
  const costUsd = getBuildingDollarCost(kind, mode);
  return {
    resources: deductBuildingCost(resources, kind),
    dollars: Math.max(0, Math.round((dollars - costUsd) * 100) / 100),
  };
}

export function canAffordUnit(resources: Resources, kind: UnitKind): boolean {
  const bp = UNIT_BLUEPRINTS[kind];
  return (
    resources.water >= bp.waterCost &&
    resources.wheat >= bp.wheatCost &&
    resources.wood >= bp.woodCost &&
    resources.stone >= bp.stoneCost
  );
}

export function canAffordUnitFull(
  resources: Resources,
  dollars: number,
  kind: UnitKind,
  mode: GameMode
): boolean {
  return canAffordUnit(resources, kind) && dollars >= getUnitDollarCost(kind, mode);
}

export function deductUnitCost(resources: Resources, kind: UnitKind): Resources {
  const bp = UNIT_BLUEPRINTS[kind];
  return {
    water: Math.max(0, resources.water - bp.waterCost),
    wheat: Math.max(0, resources.wheat - bp.wheatCost),
    wood: Math.max(0, resources.wood - bp.woodCost),
    stone: Math.max(0, resources.stone - bp.stoneCost),
  };
}

export function deductUnitFull(
  resources: Resources,
  dollars: number,
  kind: UnitKind,
  mode: GameMode
): { resources: Resources; dollars: number } {
  const costUsd = getUnitDollarCost(kind, mode);
  return {
    resources: deductUnitCost(resources, kind),
    dollars: Math.max(0, Math.round((dollars - costUsd) * 100) / 100),
  };
}

export function computeRationEfficiency(resources: Resources, unitCount: number): number {
  const requiredBuffer = Math.max(20, unitCount * 5);
  const waterRatio = Math.min(1, resources.water / requiredBuffer);
  const wheatRatio = Math.min(1, resources.wheat / requiredBuffer);
  const combined = (waterRatio + wheatRatio) * 0.5;
  return Number((0.55 + combined * 0.45).toFixed(2));
}

export function calculateNextCoinPrice(
  currentPrice: number,
  tickSeed: number
): { nextPrice: number; discountPct: number; trend: 'down' | 'stable' | 'up' } {
  const wave = Math.sin(tickSeed * 0.73) * 0.06 + Math.cos(tickSeed * 1.37) * 0.05;
  const target = BASE_COIN_PRICE_USD - 0.11 + wave;
  const blended = currentPrice * 0.55 + target * 0.45;
  const clamped = Math.max(MIN_COIN_PRICE_USD, Math.min(MAX_COIN_PRICE_USD, blended));
  const rounded = Math.round(clamped * 100) / 100;
  const discountPct = Math.max(
    0,
    Math.round(((BASE_COIN_PRICE_USD - rounded) / BASE_COIN_PRICE_USD) * 100)
  );
  const diff = rounded - currentPrice;
  const trend: 'down' | 'stable' | 'up' =
    diff < -0.005 ? 'down' : diff > 0.005 ? 'up' : 'stable';
  return { nextPrice: rounded, discountPct, trend };
}

export function createInitialMarketState(seed = 1): CoinMarketState {
  const first = calculateNextCoinPrice(BASE_COIN_PRICE_USD, seed);
  return {
    basePriceUsd: BASE_COIN_PRICE_USD,
    currentPriceUsd: BASE_COIN_PRICE_USD,
    discountPct: 0,
    trend: 'down',
    history: [BASE_COIN_PRICE_USD, first.nextPrice],
    updatedAt: Date.now(),
  };
}

export function calculateUsdCost(coins: number, pricePerCoinUsd: number): number {
  if (!Number.isFinite(coins) || coins <= 0) return 0;
  return Math.round(coins * pricePerCoinUsd * 100) / 100;
}

export function applyCoinPurchase(
  profile: WalletProfile,
  coinsToBuy: number,
  pricePerCoinUsd: number
): { updatedProfile: WalletProfile; receipt: CoinPurchaseRecord } {
  const cleanCoins = Math.floor(coinsToBuy);
  if (!Number.isFinite(cleanCoins) || cleanCoins <= 0) {
    throw new Error('Coin amount must be a positive integer');
  }
  const totalUsd = calculateUsdCost(cleanCoins, pricePerCoinUsd);
  const receipt: CoinPurchaseRecord = {
    id: `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    coinsBought: cleanCoins,
    pricePerCoinUsd,
    totalUsd,
    timestamp: new Date().toISOString(),
  };
  return {
    updatedProfile: {
      ...profile,
      coinBalance: profile.coinBalance + cleanCoins,
      totalUsdSpent: Math.round((profile.totalUsdSpent + totalUsd) * 100) / 100,
      purchases: [receipt, ...profile.purchases].slice(0, 20),
    },
    receipt,
  };
}

export function spendWalletCoins(
  profile: WalletProfile,
  coinCost: number
): { ok: boolean; updatedProfile: WalletProfile } {
  if (coinCost <= 0 || profile.coinBalance < coinCost) {
    return { ok: false, updatedProfile: profile };
  }
  return {
    ok: true,
    updatedProfile: {
      ...profile,
      coinBalance: profile.coinBalance - coinCost,
    },
  };
}

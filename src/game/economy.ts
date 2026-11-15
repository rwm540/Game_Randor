import {
  BuildingKind,
  CoinMarketState,
  CoinPurchaseRecord,
  Resources,
  UnitKind,
  WalletProfile,
} from './types';

export const BASE_COIN_PRICE_USD = 0.5;
export const MIN_COIN_PRICE_USD = 0.25;
export const MAX_COIN_PRICE_USD = 0.5;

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
    width: 112,
    height: 136,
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
    roleHint: '+۶ ظرفیت نیرو · چوب و سنگ',
    woodCost: 45,
    stoneCost: 30,
    maxHp: 320,
    width: 72,
    height: 76,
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
    roleHint: '+۱۴ ظرفیت نیرو · پادگان پشتیبانی',
    woodCost: 90,
    stoneCost: 85,
    maxHp: 560,
    width: 74,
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
    roleHint: 'اعزام تفنگدار و تانک',
    woodCost: 75,
    stoneCost: 65,
    maxHp: 520,
    width: 112,
    height: 96,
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
    roleHint: 'تولید غذا (آب و گندم)',
    woodCost: 50,
    stoneCost: 25,
    maxHp: 280,
    width: 78,
    height: 70,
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
    roleHint: 'استخراج منابع طبیعی ساخت‌وساز',
    woodCost: 40,
    stoneCost: 40,
    maxHp: 340,
    width: 80,
    height: 72,
    popBonus: 0,
    waterPerSec: 0,
    wheatPerSec: 0,
    woodPerSec: 3.2,
    stonePerSec: 2.8,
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
    damage: 13,
    range: 185,
    fireRate: 0.72,
    speed: 78,
    radius: 17,
  },
  rifle_diamond: {
    kind: 'rifle_diamond',
    labelFa: 'تکاور الماس',
    labelEn: 'Diamond Ranger',
    roleHint: 'برد بلند · دقت بالا',
    waterCost: 18,
    wheatCost: 20,
    woodCost: 12,
    stoneCost: 6,
    trainTime: 2.8,
    maxHp: 95,
    damage: 18,
    range: 230,
    fireRate: 0.9,
    speed: 82,
    radius: 17,
  },
  rifle_scout: {
    kind: 'rifle_scout',
    labelFa: 'پیشرو سریع',
    labelEn: 'Scout Rifle',
    roleHint: 'سرعت بالا · یورش جناحی',
    waterCost: 12,
    wheatCost: 12,
    woodCost: 6,
    stoneCost: 0,
    trainTime: 1.7,
    maxHp: 68,
    damage: 11,
    range: 165,
    fireRate: 0.55,
    speed: 108,
    radius: 16,
  },
  rifle_elite: {
    kind: 'rifle_elite',
    labelFa: 'گارد ویژه آبی',
    labelEn: 'Vanguard Elite',
    roleHint: 'زره قوی · شلیک سنگین',
    waterCost: 24,
    wheatCost: 26,
    woodCost: 15,
    stoneCost: 14,
    trainTime: 3.4,
    maxHp: 135,
    damage: 22,
    range: 215,
    fireRate: 0.78,
    speed: 76,
    radius: 18,
  },
  tank: {
    kind: 'tank',
    labelFa: 'تانک زرهی سنگین',
    labelEn: 'Heavy Battle Tank',
    roleHint: 'توپ سنگین · تخریب قلعه و صف دشمن',
    waterCost: 25,
    wheatCost: 25,
    woodCost: 45,
    stoneCost: 55,
    trainTime: 5.5,
    maxHp: 340,
    damage: 48,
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

export function canAffordBuilding(resources: Resources, kind: BuildingKind): boolean {
  const bp = BUILDING_BLUEPRINTS[kind];
  return resources.wood >= bp.woodCost && resources.stone >= bp.stoneCost;
}

export function deductBuildingCost(resources: Resources, kind: BuildingKind): Resources {
  const bp = BUILDING_BLUEPRINTS[kind];
  return {
    ...resources,
    wood: Math.max(0, resources.wood - bp.woodCost),
    stone: Math.max(0, resources.stone - bp.stoneCost),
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

export function deductUnitCost(resources: Resources, kind: UnitKind): Resources {
  const bp = UNIT_BLUEPRINTS[kind];
  return {
    water: Math.max(0, resources.water - bp.waterCost),
    wheat: Math.max(0, resources.wheat - bp.wheatCost),
    wood: Math.max(0, resources.wood - bp.woodCost),
    stone: Math.max(0, resources.stone - bp.stoneCost),
  };
}

/**
 * Computes ration efficiency (0.55..1.0) from Water and Wheat stores relative to active army size.
 * High water + wheat yields 100% tactical arc cohesion & combat readiness.
 */
export function computeRationEfficiency(resources: Resources, unitCount: number): number {
  const requiredBuffer = Math.max(20, unitCount * 5);
  const waterRatio = Math.min(1, resources.water / requiredBuffer);
  const wheatRatio = Math.min(1, resources.wheat / requiredBuffer);
  const combined = (waterRatio + wheatRatio) * 0.5;
  return Number((0.55 + combined * 0.45).toFixed(2));
}

/**
 * Calculates the fluctuating coin price. Base price is $0.50, and market dips
 * can discount it down to $0.25 (cheaper for players).
 */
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

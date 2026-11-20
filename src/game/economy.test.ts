import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_COIN_PRICE_USD,
  BUILDING_BLUEPRINTS,
  DEMO_BUILDING_DOLLAR_COSTS,
  DEMO_UNIT_DOLLAR_COSTS,
  LIVE_BUILDING_DOLLAR_COSTS,
  LIVE_UNIT_DOLLAR_COSTS,
  MIN_COIN_PRICE_USD,
  MISSILE_BLUEPRINTS,
  WORKERS_PER_FARM,
  WORKERS_PER_QUARRY,
  applyCoinPurchase,
  calculateNextCoinPrice,
  calculateUsdCost,
  canAffordBuilding,
  canAffordUnitFull,
  computeRationEfficiency,
  convertDepositUsdToGameDollars,
  deductBuildingCost,
  deductBuildingFull,
  deductUnitFull,
  getSystemResourcePrices,
  spendWalletCoins,
} from './economy';
import { WalletProfile } from './types';

test('coin market starts at $0.50 base and fluctuates to cheaper prices within bounds', () => {
  assert.equal(BASE_COIN_PRICE_USD, 0.5);
  let sawCheaper = false;
  let price = BASE_COIN_PRICE_USD;
  for (let i = 1; i <= 25; i++) {
    const res = calculateNextCoinPrice(price, i);
    price = res.nextPrice;
    assert.ok(price >= MIN_COIN_PRICE_USD && price <= BASE_COIN_PRICE_USD);
    if (price < BASE_COIN_PRICE_USD) sawCheaper = true;
  }
  assert.equal(sawCheaper, true);
});

test('buying and spending coins updates wallet balance and USD totals accurately', () => {
  const wallet: WalletProfile = {
    username: 'Sardar',
    walletAddress: '0x1234567890abcdef1234567890abcdef12345678',
    providerType: 'local-web3',
    coinBalance: 0,
    totalUsdSpent: 0,
    liveEntryPaid: false,
    purchases: [],
    createdAt: new Date().toISOString(),
  };

  const cost = calculateUsdCost(20, 0.35);
  assert.equal(cost, 7);

  const { updatedProfile, receipt } = applyCoinPurchase(wallet, 20, 0.35);
  assert.equal(updatedProfile.coinBalance, 20);
  assert.equal(updatedProfile.totalUsdSpent, 7);
  assert.equal(receipt.coinsBought, 20);
  assert.equal(updatedProfile.purchases.length, 1);

  const spent = spendWalletCoins(updatedProfile, 5);
  assert.equal(spent.ok, true);
  assert.equal(spent.updatedProfile.coinBalance, 15);

  const overSpent = spendWalletCoins(spent.updatedProfile, 99);
  assert.equal(overSpent.ok, false);
  assert.equal(overSpent.updatedProfile.coinBalance, 15);
});

test('only farm & quarry cost wood/stone ($0 dollars); other buildings cost dollars only', () => {
  const zeroDollars = 0;
  const starterRes = { water: 100, wheat: 100, wood: 90, stone: 70 };
  // Farm & Quarry require resources only and $0 dollars
  assert.equal(canAffordBuilding(starterRes, 'farm', zeroDollars, 'demo'), true);
  assert.equal(canAffordBuilding(starterRes, 'quarry', zeroDollars, 'demo'), true);
  assert.equal(canAffordBuilding(starterRes, 'house', zeroDollars, 'demo'), false);

  const afterFarm = deductBuildingCost(starterRes, 'farm');
  assert.equal(afterFarm.wood, 40);
  assert.equal(afterFarm.stone, 45);
  assert.equal(canAffordBuilding(afterFarm, 'farm', zeroDollars, 'demo'), false);

  // House/Barracks require dollars and 0 wood/stone
  const zeroRes = { water: 0, wheat: 0, wood: 0, stone: 0 };
  assert.equal(canAffordBuilding(zeroRes, 'house', 2500, 'demo'), true);
  const afterHouse = deductBuildingFull(zeroRes, 3000, 'house', 'demo');
  assert.equal(afterHouse.dollars, 500);
  assert.equal(afterHouse.resources.wood, 0);
});

test('water and wheat govern ration efficiency up to 100%', () => {
  const full = computeRationEfficiency({ water: 200, wheat: 200, wood: 0, stone: 0 }, 10);
  assert.equal(full, 1);

  const starved = computeRationEfficiency({ water: 0, wheat: 0, wood: 100, stone: 100 }, 10);
  assert.equal(starved, 0.55);
});

test('Randor Demo and Live unit dollar scales and $1-$1000 deposit 4x conversion', () => {
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.tank, 50000);
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.bomber, 12000);
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.flag_bearer, 8000);
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.rifle_scout, 1000);
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.rifle_elite, 5000);

  assert.equal(LIVE_UNIT_DOLLAR_COSTS.tank, 100);
  assert.equal(LIVE_UNIT_DOLLAR_COSTS.bomber, 65);
  assert.equal(LIVE_UNIT_DOLLAR_COSTS.flag_bearer, 35);
  assert.equal(LIVE_UNIT_DOLLAR_COSTS.rifle_scout, 5);
  assert.equal(LIVE_UNIT_DOLLAR_COSTS.rifle_elite, 50);

  assert.equal(convertDepositUsdToGameDollars(10), 40);
  assert.equal(convertDepositUsdToGameDollars(1), 4);
  assert.equal(convertDepositUsdToGameDollars(1000), 4000);
  assert.equal(convertDepositUsdToGameDollars(5000), 4000);
  assert.equal(convertDepositUsdToGameDollars(0), 0);

  const res = { water: 500, wheat: 500, wood: 500, stone: 500 };
  assert.equal(canAffordUnitFull(res, 49000, 'tank', 'demo'), false);
  assert.equal(canAffordUnitFull(res, 50000, 'tank', 'demo'), true);
  const deducted = deductUnitFull(res, 55000, 'tank', 'demo');
  assert.equal(deducted.dollars, 5000);
});

test('building dollar costs, 10x reduced resource prices, and missile blueprints match Randor specs', () => {
  assert.equal(DEMO_BUILDING_DOLLAR_COSTS.barracks, 1_000_000);
  assert.equal(DEMO_BUILDING_DOLLAR_COSTS.house, 2500);
  assert.equal(DEMO_BUILDING_DOLLAR_COSTS.apartment, 6000);
  assert.equal(DEMO_BUILDING_DOLLAR_COSTS.farm, 0);
  assert.equal(DEMO_BUILDING_DOLLAR_COSTS.quarry, 0);
  assert.equal(DEMO_BUILDING_DOLLAR_COSTS.wall, 500);
  assert.equal(DEMO_BUILDING_DOLLAR_COSTS.trench, 1000);
  assert.equal(LIVE_BUILDING_DOLLAR_COSTS.farm, 0);
  assert.equal(LIVE_BUILDING_DOLLAR_COSTS.quarry, 0);
  assert.equal(LIVE_BUILDING_DOLLAR_COSTS.barracks, 250);

  assert.equal(BUILDING_BLUEPRINTS.house.woodCost, 0);
  assert.equal(BUILDING_BLUEPRINTS.apartment.woodCost, 0);
  assert.equal(BUILDING_BLUEPRINTS.barracks.woodCost, 0);
  assert.equal(BUILDING_BLUEPRINTS.wall.stoneCost, 0);
  assert.equal(BUILDING_BLUEPRINTS.trench.woodCost, 0);
  assert.ok(BUILDING_BLUEPRINTS.farm.woodCost > 0 && BUILDING_BLUEPRINTS.quarry.stoneCost > 0);

  assert.equal(WORKERS_PER_FARM, 3);
  assert.equal(WORKERS_PER_QUARRY, 4);

  const demoPrices = getSystemResourcePrices('demo', 0);
  assert.ok(demoPrices.wood.sellPerUnit >= 6 && demoPrices.wood.sellPerUnit <= 13, `Got ${demoPrices.wood.sellPerUnit}`);
  assert.ok(demoPrices.stone.buyPerUnit >= 11 && demoPrices.stone.buyPerUnit <= 19, `Got ${demoPrices.stone.buyPerUnit}`);
  const livePrices = getSystemResourcePrices('live', 0);
  assert.ok(livePrices.wood.sellPerUnit >= 0.002 && livePrices.wood.sellPerUnit <= 0.008, `Got ${livePrices.wood.sellPerUnit}`);

  assert.equal(MISSILE_BLUEPRINTS.missile_1.costDollars, 1_000_000);
  assert.equal(MISSILE_BLUEPRINTS.missile_1.rangeKm, 2000);
  assert.equal(MISSILE_BLUEPRINTS.missile_2.costDollars, 5_000_000);
  assert.equal(MISSILE_BLUEPRINTS.missile_2.rangeKm, 5000);
  assert.equal(MISSILE_BLUEPRINTS.missile_3.costDollars, 10_000_000);
  assert.equal(MISSILE_BLUEPRINTS.missile_3.rangeKm, 10000);
});



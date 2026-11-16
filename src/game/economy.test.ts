import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BASE_COIN_PRICE_USD,
  DEMO_UNIT_DOLLAR_COSTS,
  LIVE_UNIT_DOLLAR_COSTS,
  MIN_COIN_PRICE_USD,
  applyCoinPurchase,
  calculateNextCoinPrice,
  calculateUsdCost,
  canAffordBuilding,
  canAffordUnitFull,
  computeRationEfficiency,
  convertDepositUsdToGameDollars,
  deductBuildingCost,
  deductUnitFull,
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

test('natural resources (wood & stone) govern building affordability and deduction', () => {
  const rich = { water: 100, wheat: 100, wood: 90, stone: 70 };
  assert.equal(canAffordBuilding(rich, 'barracks'), true);
  const after = deductBuildingCost(rich, 'barracks');
  assert.equal(after.wood, 15);
  assert.equal(after.stone, 5);
  assert.equal(canAffordBuilding(after, 'house'), false);
});

test('water and wheat govern ration efficiency up to 100%', () => {
  const full = computeRationEfficiency({ water: 200, wheat: 200, wood: 0, stone: 0 }, 10);
  assert.equal(full, 1);

  const starved = computeRationEfficiency({ water: 0, wheat: 0, wood: 100, stone: 100 }, 10);
  assert.equal(starved, 0.55);
});

test('Randor Demo and Live unit dollar scales and $1-$1000 deposit 4x conversion', () => {
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.tank, 25000);
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.rifle_scout, 1000);
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.rifle_elite, 5000);

  assert.equal(LIVE_UNIT_DOLLAR_COSTS.tank, 100);
  assert.equal(LIVE_UNIT_DOLLAR_COSTS.rifle_scout, 5);
  assert.equal(LIVE_UNIT_DOLLAR_COSTS.rifle_elite, 50);

  assert.equal(convertDepositUsdToGameDollars(10), 40);
  assert.equal(convertDepositUsdToGameDollars(1), 4);
  assert.equal(convertDepositUsdToGameDollars(1000), 4000);
  assert.equal(convertDepositUsdToGameDollars(5000), 4000);
  assert.equal(convertDepositUsdToGameDollars(0), 0);

  const res = { water: 500, wheat: 500, wood: 500, stone: 500 };
  assert.equal(canAffordUnitFull(res, 24000, 'tank', 'demo'), false);
  assert.equal(canAffordUnitFull(res, 25000, 'tank', 'demo'), true);
  const deducted = deductUnitFull(res, 30000, 'tank', 'demo');
  assert.equal(deducted.dollars, 5000);
});


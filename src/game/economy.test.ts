import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILDING_BLUEPRINTS,
  DEMO_BUILDING_DOLLAR_COSTS,
  DEMO_UNIT_DOLLAR_COSTS,
  MISSILE_BLUEPRINTS,
  WORKERS_PER_FARM,
  WORKERS_PER_QUARRY,
  canAffordBuilding,
  canAffordUnitFull,
  computeRationEfficiency,
  deductBuildingCost,
  deductBuildingFull,
  deductUnitFull,
  getSystemResourcePrices,
} from './economy';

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

test('Randor unit dollar scales and deduction checks', () => {
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.tank, 50000);
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.bomber, 12000);
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.flag_bearer, 8000);
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.rifle_scout, 1000);
  assert.equal(DEMO_UNIT_DOLLAR_COSTS.rifle_elite, 5000);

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

  assert.equal(MISSILE_BLUEPRINTS.missile_1.costDollars, 1_000_000);
  assert.equal(MISSILE_BLUEPRINTS.missile_1.rangeKm, 2000);
  assert.equal(MISSILE_BLUEPRINTS.missile_2.costDollars, 5_000_000);
  assert.equal(MISSILE_BLUEPRINTS.missile_2.rangeKm, 5000);
  assert.equal(MISSILE_BLUEPRINTS.missile_3.costDollars, 10_000_000);
  assert.equal(MISSILE_BLUEPRINTS.missile_3.rangeKm, 10000);
});



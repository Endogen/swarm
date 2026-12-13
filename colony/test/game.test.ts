import { test } from "node:test";
import assert from "node:assert/strict";
import {
  catalog,
  start,
  advance,
  buy,
  quote,
  production,
  ascend,
} from "../game/model.ts";

test("original unit tables supply the ranked economy", () => {
  assert.equal(catalog.filter((x) => x.group === "Units").length, 31);
  const home = start(1000);
  assert.equal(home.stock.meat, 35);
  assert.equal(home.stock.larva, 10);
  assert.equal(home.stock.invisiblehatchery, 1);
  const drones = buy(home, "drone", "max");
  assert.equal(drones.stock.drone, 3);
  assert.equal(drones.stock.meat, 5);
  assert.equal(drones.stock.larva, 7);
  assert.equal(home.stock.drone, 0);
  assert.equal(advance(drones, 3000).stock.meat, 11);
  assert.equal(advance(drones, 3000).stock.larva, 9);
  assert.deepEqual(advance(drones, 0), drones);
});
test("continuous queen and drone production agrees across saves", () => {
  const home = start(0);
  Object.assign(home.stock, { meat: 810, drone: 100 });
  const queens = buy(home, "queen", 1);
  assert.equal(queens.stock.drone, 0);
  const later = advance(queens, 10000);
  assert.equal(later.stock.drone, 20);
  assert.equal(later.stock.meat, 100);
  assert.deepEqual(advance(advance(queens, 5000), 10000), later);
  assert.equal(production(later).meat, 20);
});
test("reject invalid, unaffordable or empty orders", () => {
  const home = start(0);
  for (const n of [0, -1, 4, 0.5, NaN, Infinity])
    assert.throws(() => buy(home, "drone", n));
  for (const id of ["queen", "constructor", "meat", "__proto__"])
    assert.throws(() => buy(home, id, "max"));
  assert.throws(() => ascend(home));
});
test("upgrades increase output and price, ascension resets stock but keeps boost", () => {
  const home = start(0);
  Object.assign(home.stock, {
    drone: 4,
    meat: 1e9,
    territory: 1e6,
    energy: 1e6,
  });
  const upgraded = buy(home, "metabolism", 1);
  assert.equal(production(upgraded).meat, 8);
  assert.ok(
    quote(upgraded, "metabolism", 1).cost.meat >
      quote(home, "metabolism", 1).cost.meat,
  );
  const reborn = ascend(upgraded);
  assert.equal(reborn.stock.meat, 35);
  assert.equal(reborn.stock.metabolism, 0);
  assert.equal(reborn.ascensions, 1);
  assert.equal(production(reborn).larva, 2);
});

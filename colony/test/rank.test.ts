import { test } from "node:test";
import assert from "node:assert/strict";
import { rank, format, short } from "../game/rank.ts";
import { start } from "../game/model.ts";
test("rank by total harvested or live production, break ties consistently", () => {
  const a = { ...start(1), id: "a", name: "A", harvest: 100 },
    b = { ...start(1), id: "b", name: "B", harvest: 10 };
  b.stock.drone = 5;
  assert.equal(rank([b, a], "harvest")[0].name, "A");
  assert.equal(rank([a, b], "rate")[0].name, "B");
  assert.equal(rank([b, a], "energy")[0].name, "A");
  assert.equal(rank([b, a], "size")[0].size, 5);
});
test("abbreviate large stocks without rounding affordability up", () => {
  assert.equal(format(9.999), "9");
  assert.equal(format(0.07, 2), "0.07");
  assert.equal(format(1234567), "1.23M");
  assert.equal(format(1e100), "1e100");
  assert.equal(short(141_923_456), "141M");
  assert.equal(short(14_192_345), "14.1M");
  assert.equal(short(1_419_234), "1.41M");
  assert.equal(short(9_999), "9,999");
});

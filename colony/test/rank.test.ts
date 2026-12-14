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

test("truncate decimal counts without losing an exact last digit", () => {
  assert.equal(format(1.15, 2), "1.15");
  assert.equal(format(0.29, 2), "0.29");
  assert.equal(format(1.15999, 2), "1.15");
  assert.equal(format(1150000), "1.15M");
  assert.equal(short(1150000), "1.15M");
});
test("select suffixes using the actual magnitude and never round up scientific amounts", () => {
  assert.equal(format(999999999999999), "999.99T");
  assert.equal(short(999999999999999900000), "999Qi");
  assert.equal(format(999999999999999900000), "999.99Qi");
  assert.equal(format(1.999e21), "1.99e21");
  assert.equal(short(9.9999e42), "9.99e42");
  assert.equal(format(1.01e22), "1.01e22");
});

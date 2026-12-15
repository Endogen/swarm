import { test } from "node:test";
import assert from "node:assert/strict";
import { openSave, saveAction, saveKey } from "../game/local.ts";
import { advance } from "../game/model.ts";

function store() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem(key: string, value: string) {
      values.set(key, value);
    },
  };
}
const hatch = { type: "buy", id: "drone", order: "max" } as const;
test("a local save reopens with its name, log, production and elapsed time intact", () => {
  const db = store();
  const first = openSave(db, 1000);
  assert.equal(first.version, 0);
  const drones = saveAction(db, first, hatch, 1000);
  assert.equal(drones.colony.stock.drone, 3);
  const named = saveAction(
    db,
    drones,
    { type: "rename", name: "  Nova  " },
    6000,
  );
  assert.equal(named.colony.stock.meat, 20);
  assert.equal(named.name, "Nova");
  const restored = openSave(db, 11000);
  assert.deepEqual(restored, {
    ...named,
    colony: advance(named.colony, 11000),
  });
  assert.equal(restored.colony.harvest, 30);
  assert.equal(restored.colony.log[0].quantity, 3);
  assert.equal(openSave(db, 500).colony.at, 6000);
});
test("local ascension resets stock while keeping harvest and bonuses", () => {
  const db = store();
  const p = openSave(db, 0);
  p.colony.stock.energy = 1000;
  p.colony.harvest = 123;
  db.setItem(saveKey, JSON.stringify(p));
  saveAction(db, p, { type: "ascend" }, 0);
  const { colony } = openSave(db, 1000);
  assert.equal(colony.harvest, 123);
  assert.equal(colony.stock.energy, 0);
  assert.equal(colony.ascensions, 1);
  assert.equal(colony.stock.larva, 12);
});
test("invalid orders, stale tabs and write failures leave the last save intact", () => {
  const db = store();
  const first = openSave(db, 0);
  const current = saveAction(db, first, hatch, 0);
  assert.throws(() => saveAction(db, first, hatch, 10000), /stale/);
  assert.throws(
    () => saveAction(db, { ...current, id: "other" }, hatch, 10000),
    /stale/,
  );
  assert.throws(
    () => saveAction(db, current, { type: "ascend" }, 0),
    /Ascension/,
  );
  assert.throws(
    () => saveAction(db, current, { type: "rename", name: "!" }, 0),
    /letters/,
  );
  assert.throws(() => saveAction(db, current, hatch, 0), /Insufficient/);
  db.setItem = () => {
    throw Error("full");
  };
  assert.throws(() => saveAction(db, current, hatch, 10000), /full/);
  assert.deepEqual(openSave(db, 0), current);
  assert.throws(() => saveAction(store(), current, hatch, 10000), /stale/);
});
test("never replaces a damaged local save", () => {
  const db = store();
  const p = openSave(db, 0);
  const bad = [
    "{",
    "null",
    "{}",
    JSON.stringify({ ...p, version: -1 }),
    JSON.stringify({ ...p, name: 42 }),
    JSON.stringify({ ...p, colony: { ...p.colony, stock: {} } }),
    JSON.stringify({ ...p, colony: { ...p.colony, log: [null] } }),
  ];
  for (const raw of bad) {
    db.setItem(saveKey, raw);
    assert.throws(() => openSave(db, 0), /corrupt/);
    assert.equal(db.getItem(saveKey), raw);
  }
});
test("local saves accept capped values but reject impossible amounts and log entries", () => {
  const db = store();
  const p = openSave(db, 0);
  p.colony.ascensions = 100;
  p.colony.harvest = 1e200;
  db.setItem(saveKey, JSON.stringify(p));
  assert.deepEqual(openSave(db, 0), p);
  for (const change of [
    { harvest: -1 },
    { harvest: 1e201 },
    { harvest: null },
    { ascensions: 101 },
    { log: [{ time: 0, id: "drone", quantity: -1 }] },
    { log: [{ time: 0, id: 42, quantity: 1 }] },
    { log: [{ time: -1, id: "start", quantity: 1 }] },
  ]) {
    db.setItem(
      saveKey,
      JSON.stringify({ ...p, colony: { ...p.colony, ...change } }),
    );
    assert.throws(() => openSave(db, 0), /corrupt/);
  }
});

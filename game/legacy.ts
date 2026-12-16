import { catalog, workers, type Item } from "./catalog.ts";
import {
  advance,
  ascend,
  buy,
  start,
  type Colony,
  type LogEntry,
} from "./model.ts";
import {
  withRecords,
  livingUnits,
  biomassRate,
  type Records,
} from "./records.ts";

function replayOrder(c: Colony, e: LogEntry) {
  if (e.time < c.at) throw Error("Out of order");
  const ready = advance(c, e.time);
  if (e.id === "ascend") return ascend(ready);
  const order = Number.isSafeInteger(e.quantity) ? e.quantity : "max";
  const result = buy(ready, e.id, order);
  if (result.log[0].quantity !== e.quantity) throw Error("Different batch");
  return result;
}

function consistent(c: Colony, rebuilt: Colony) {
  if (c.ascensions !== rebuilt.ascensions) return false;
  return Object.entries(rebuilt.stock).every(
    ([key, value]) =>
      Math.abs(c.stock[key] - value) <= Math.max(1, value) * 1e-10,
  );
}

// Replay only when the entire history is available and reproduces the save.
// Purchases may have used different rules in older versions. Never change stock.
function replay(c: Colony) {
  const origin = c.log.at(-1);
  if (origin?.id !== "start") return;
  try {
    const orders = c.log.slice(0, -1).reverse();
    const rebuilt = advance(
      orders.reduce(replayOrder, start(origin.time)),
      c.at,
    );
    if (consistent(c, rebuilt)) return rebuilt.records;
  } catch {
    // Use conservative bounds for incompatible logs.
  }
}

const items = new Map(catalog.map((item) => [item.id, item]));
// Current stock already includes surviving hatches. Add only inputs spent
// on higher worker tiers in this run and known purchases in earlier runs.
function extraHatches(item: Item, quantity: number, current: boolean) {
  if (item.group !== "Units") return 0;
  if (!current) return quantity;
  if (item.id === "drone" || !workers.includes(item)) return 0;
  return item.cost[item.output] * quantity;
}

function lowerBounds(c: Colony, r: Records): Records {
  let current = true;
  let hatched = livingUnits(c.stock);
  let peak = Math.max(r.peak, biomassRate(c)),
    highest = r.highest,
    territory = c.stock.territory;
  for (const { id, quantity } of c.log) {
    if (id === "ascend") current = false;
    const item = items.get(id);
    if (!item) continue;
    territory += item.cost.territory ?? 0;
    hatched += extraHatches(item, quantity, current);
    if (!workers.includes(item)) continue;
    highest = Math.max(highest, item.tier);
    if (id === "drone") peak = Math.max(peak, quantity);
    if (id === "queen") peak = Math.max(peak, quantity * item.cost.drone);
  }
  return {
    ...r,
    hatched: Math.max(r.hatched, hatched),
    peak,
    highest,
    territory: Math.max(r.territory, territory),
  };
}

export function restoreRecords(c: Colony): Colony {
  if (c.records && !c.records.partial) return c;
  const records = replay(c) ?? lowerBounds(c, withRecords(c).records!);
  return { ...c, records };
}

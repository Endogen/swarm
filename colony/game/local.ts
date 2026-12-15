import {
  advance,
  ascend,
  buy,
  limit,
  start,
  type Colony,
  type LogEntry,
} from "./model.ts";
import { validName, type Action, type Player } from "./protocol.ts";

export const saveKey = "swarm.vesper.solo.v1";
type Store = Pick<Storage, "getItem" | "setItem">;
const stockKeys = Object.keys(start(0).stock);
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;
const amount = (n: number) => Number.isFinite(n) && n >= 0 && n <= limit;
function validEntry(entry: LogEntry) {
  return (
    count(entry.time) && typeof entry.id === "string" && amount(entry.quantity)
  );
}
function validColony(c: Colony) {
  return (
    count(c.at) &&
    count(c.ascensions) &&
    c.ascensions <= 100 &&
    amount(c.harvest) &&
    stockKeys.every((key) => amount(c.stock[key])) &&
    Array.isArray(c.log) &&
    c.log.every(validEntry)
  );
}
function decode(raw: string): Player {
  try {
    const p = JSON.parse(raw);
    if (
      typeof p.id === "string" &&
      count(p.version) &&
      validName(p.name) === p.name &&
      validColony(p.colony)
    )
      return p;
  } catch {
    // Invalid JSON or a missing field. Preserve the original value.
  }
  throw Error("corrupt");
}
function write(store: Store, player: Player) {
  store.setItem(saveKey, JSON.stringify(player));
  return player;
}
export function openSave(store: Store, now: number): Player {
  const raw = store.getItem(saveKey);
  if (raw === null)
    return write(store, {
      id: crypto.randomUUID(),
      name: "Nova",
      version: 0,
      colony: start(now),
    });
  const player = decode(raw);
  return { ...player, colony: advance(player.colony, now) };
}
export function saveAction(
  store: Store,
  shown: Player,
  action: Action,
  now: number,
) {
  const raw = store.getItem(saveKey);
  const player = raw === null ? undefined : decode(raw);
  if (!player || player.id !== shown.id || player.version !== shown.version)
    throw Error("stale");

  player.colony = advance(player.colony, now);
  switch (action.type) {
    case "buy":
      player.colony = buy(player.colony, action.id, action.order);
      break;
    case "ascend":
      player.colony = ascend(player.colony);
      break;
    case "rename":
      player.name = validName(action.name);
      break;
  }
  player.version++;
  return write(store, player);
}

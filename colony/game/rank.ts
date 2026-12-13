import { catalog } from "./catalog.ts";
import { production } from "./model.ts";
import type { Standing } from "./protocol.ts";
export const metrics = {
  harvest: "Lifetime biomass",
  size: "Swarm size",
  rate: "Biomass /s",
  territory: "Territory",
  energy: "Energy",
  ascensions: "Ascensions",
};
export type Metric = keyof typeof metrics;
const units = catalog.filter((x) => x.group === "Units");
export function size(s: Standing) {
  return units.reduce((sum, item) => sum + Math.floor(s.stock[item.id]), 0);
}
export function rank(players: Standing[], key: Metric) {
  return players
    .map((p) => ({
      ...p,
      size: size(p),
      rate: production({ ...p, log: [] }).meat,
      territory: p.stock.territory,
      energy: p.stock.energy,
    }))
    .sort((a, b) => b[key] - a[key] || a.id.localeCompare(b.id));
}
const short = ["", "K", "M", "B", "T", "Qa", "Qi"];
export function format(n: number, places = 0) {
  if (n >= 1e21)
    return n
      .toExponential(2)
      .replace(/\.?0+e\+/, "e")
      .replace("e+", "e");
  if (n < 10000)
    return (Math.floor(n * 10 ** places) / 10 ** places).toLocaleString(
      "en-US",
    );
  const power = Math.floor(Math.log10(n) / 3);
  return Math.floor((n / 1000 ** power) * 100) / 100 + short[power];
}

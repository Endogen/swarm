import { catalog, workers } from "./catalog.ts";
import { output } from "./model.ts";
import type { Standing, Stats } from "./protocol.ts";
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
  let sum = 0;
  for (const item of units) sum += Math.floor(s.stock[item.id]);
  return sum;
}
// Only the first worker tier produces biomass, so this equals
// production(p).meat without computing every other rate.
const [harvester] = workers;
export function stats(p: Standing): Standing & Stats {
  return {
    ...p,
    size: size(p),
    rate: p.stock[harvester.id] * output({ ...p, log: [] }, harvester),
    territory: p.stock.territory,
    energy: p.stock.energy,
  };
}
export function byMetric(key: Metric) {
  return (a: Stats & { id: string }, b: Stats & { id: string }) =>
    b[key] - a[key] || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}
export function rank(players: Standing[], key: Metric) {
  return players.map(stats).sort(byMetric(key));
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
// Compact figures for tables: decimals only where small values matter.
export function brief(n: number) {
  return format(n, n < 10 ? 2 : 0);
}

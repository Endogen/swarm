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
// Number display follows the interface language. Values are rounded down
// so a displayed amount never looks affordable when it is not. German
// suffixes use a no-break space so "Mio." never wraps away from its number.
const styles = {
  en: { tag: "en-US", short: ["", "K", "M", "B", "T", "Qa", "Qi"] },
  de: {
    tag: "de-DE",
    short: [
      "",
      "\u00a0Tsd.",
      "\u00a0Mio.",
      "\u00a0Mrd.",
      "\u00a0Bio.",
      "\u00a0Brd.",
      "\u00a0Trill.",
    ],
  },
};
let style = styles.en;
export function setNumberLocale(lang: keyof typeof styles) {
  style = styles[lang];
}
export function format(n: number, places = 0) {
  if (n >= 1e21) {
    const text = n
      .toExponential(2)
      .replace(/\.?0+e\+/, "e")
      .replace("e+", "e");
    return style === styles.en ? text : text.replace(".", ",");
  }
  if (n < 10000)
    return (Math.floor(n * 10 ** places) / 10 ** places).toLocaleString(
      style.tag,
    );
  const power = Math.floor(Math.log10(n) / 3);
  const value = Math.floor((n / 1000 ** power) * 100) / 100;
  return value.toLocaleString(style.tag) + style.short[power];
}
// At most three significant digits, for buttons and other tight spots.
export function short(n: number) {
  if (n < 10000 || n >= 1e21) return format(n);
  const power = Math.floor(Math.log10(n) / 3);
  const scaled = n / 1000 ** power;
  const places = scaled < 10 ? 2 : scaled < 100 ? 1 : 0;
  const value = Math.floor(scaled * 10 ** places) / 10 ** places;
  return value.toLocaleString(style.tag) + style.short[power];
}
// Compact figures for tables: decimals only where small values matter.
export function brief(n: number) {
  return format(n, n < 10 ? 2 : 0);
}

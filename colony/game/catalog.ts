import sheet from "../../tables/src/spreadsheet/original-data.json" with { type: "json" };
export type Stock = Record<string, number>;
export type Item = {
  id: string;
  name: string;
  icon: number;
  group: "Units" | "Structures" | "Upgrades";
  cost: Stock;
  output: string;
  rate: number;
  tier: number;
  description?: string;
};
const rows = sheet.unittypes.elements;
function makeUnits(tab: string, icons: number[]): Item[] {
  return rows
    .filter((r) => r.tab === tab && Number(r.tier) > 0)
    .map((row, i) => {
      const cost: Stock = {};
      for (const entry of rows.filter(
        (r) => r.name === row.name && r["cost.unittype"],
      ))
        cost[entry["cost.unittype"]] = Number(entry["cost.val"]);
      return {
        id: row.name,
        name: row.label[0].toUpperCase() + row.label.slice(1),
        icon: icons[i % icons.length],
        group: "Units",
        cost,
        output: row["prod.unittype"],
        rate: Number(row["prod.val"]),
        tier: Number(row.tier),
      };
    });
}
export const workers = makeUnits("meat", [4, 5, 8, 7, 9, 13, 14, 11]);
export const scouts = makeUnits("territory", [6, 12, 13, 14]);
function item(
  id: string,
  name: string,
  icon: number,
  cost: Stock,
  output: string,
  rate: number,
  description?: string,
): Item {
  return {
    id,
    name,
    icon,
    cost,
    output,
    rate,
    group: description ? "Upgrades" : "Structures",
    tier: 0,
    description,
  };
}
export const catalog = [
  ...workers,
  ...scouts,
  item("hatchery", "Hatchery", 8, { meat: 250 }, "larva", 2),
  item("expansion", "Expansion", 9, { territory: 5 }, "larva", 10),
  item("nexus", "Nexus", 10, { meat: 1000, territory: 1 }, "energy", 0.1),
  item(
    "metabolism",
    "Metabolism",
    0,
    { meat: 500 },
    "meat",
    2,
    "Double drone production of biomass",
  ),
  item(
    "incubation",
    "Incubation",
    1,
    { territory: 10 },
    "larva",
    2,
    "Double all larva production",
  ),
  item(
    "synapse",
    "Synaptic link",
    11,
    { energy: 5 },
    "drone",
    2,
    "Double queen production of drones",
  ),
  item(
    "adaptation",
    "Adaptation",
    15,
    { energy: 10 },
    "territory",
    2,
    "Double territory gained by all scouts",
  ),
];
export const initial: Stock = Object.fromEntries(
  rows
    .filter(
      (r) => ["meat", "larva", "invisiblehatchery"].includes(r.name) && r.init,
    )
    .map((r) => [r.name, Number(r.init)]),
);
export const resources = ["meat", "larva", "territory", "energy"];
export const names: Record<string, string> = {
  ...Object.fromEntries(catalog.map((x) => [x.id, x.name])),
  meat: "Biomass",
  larva: "Larvae",
  territory: "Territory",
  energy: "Energy",
};
export const icons: Stock = {
  ...Object.fromEntries(catalog.map((x) => [x.id, x.icon])),
  ...Object.fromEntries(resources.map((key, i) => [key, i])),
};

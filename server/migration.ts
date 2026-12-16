import type { DatabaseSync } from "node:sqlite";
import { advance, settleProjects, limit, type Colony } from "../game/model.ts";
import { restoreRecords } from "../game/legacy.ts";

// The first uncapped release wrote hourly snapshots but no deployment time.
// Use the earliest retained evidence of that release on upgraded databases.
// Persist once, before the history window moves or any player signs in.
export function biomassCutover(db: DatabaseSync) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS biomass_cutover(id INTEGER PRIMARY KEY CHECK(id=1), at INTEGER NOT NULL)",
  );
  const saved = db.prepare("SELECT at FROM biomass_cutover WHERE id=1").get();
  if (saved) return Number(saved.at);
  const hasHistory = db
    .prepare(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='rank_history'",
    )
    .get();
  const hour =
    hasHistory &&
    db.prepare("SELECT MIN(hour) AS first FROM rank_history").get()?.first;
  const at =
    typeof hour === "number"
      ? Math.min(Date.now(), hour * 3600000)
      : Date.now();
  db.prepare("INSERT INTO biomass_cutover VALUES(1,?)").run(at);
  return at;
}

// All colonies on a ranked server switch rules at the same instant, even
// if their first subsequent action comes after a restart.
export function colonyReader(db: DatabaseSync) {
  const biomass = biomassCutover(db);
  db.exec(
    "CREATE TABLE IF NOT EXISTS project_cutover(id INTEGER PRIMARY KEY CHECK(id=1), at INTEGER NOT NULL)",
  );
  db.prepare("INSERT OR IGNORE INTO project_cutover VALUES(1,?)").run(
    Date.now(),
  );
  const projects = Number(
    db.prepare("SELECT at FROM project_cutover WHERE id=1").get()!.at,
  );
  return (state: string) =>
    settleProjects(restoreColony(state, biomass), projects);
}

export function restoreColony(state: string, cutover: number) {
  const c: Colony = JSON.parse(state);
  const restored = restoreRecords(c);
  if (c.records) return restored;
  // Settle offline time under the old cap, then resume uncapped production.
  const settled = advance(restored, cutover);
  settled.stock.meat = Math.max(
    c.stock.meat,
    Math.min(limit, settled.stock.meat),
  );
  settled.harvest = Math.max(c.harvest, Math.min(limit, settled.harvest));
  return settled;
}

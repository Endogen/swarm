import { biomassRate } from "./records.ts";
import type { Colony } from "./model.ts";

const hour = 3600000;
export const durations = {
  hive: hour / 2,
  orbit: 2 * hour,
  stellar: 8 * hour,
  galactic: 24 * hour,
};
export type Project = keyof typeof durations;
export const minimumRate: Record<Project, number> = {
  hive: 1e150,
  orbit: 1e175,
  stellar: 1e200,
  galactic: 1e220,
};
export function meetsRate(c: Colony, id: Project) {
  return biomassRate(c) >= minimumRate[id];
}
export type World = Exclude<Project, "orbit">;
export const projects = Object.keys(durations) as Project[];
export const threshold = 1e200;
export const share = 0.25;
export type Funding = {
  rated?: true;
  active: Project | null;
  elapsed: Partial<Record<Project, number>>;
};
export function progress(c: Colony, id: Project) {
  return c.projects?.elapsed[id] ?? 0;
}
export function complete(c: Colony, id: Project) {
  return progress(c, id) === durations[id];
}

const milestones = {
  pioneer: (c: Colony) => (c.records?.highest ?? 0) >= 1,
  royal: (c: Colony) => (c.records?.highest ?? 0) >= 2,
  explorer: (c: Colony) => (c.records?.territory ?? 0) >= 1000,
  reborn: (c: Colony) => c.ascensions >= 1,
  architect: (c: Colony) => (c.records?.highest ?? 0) >= 10,
  eternal: (c: Colony) => c.ascensions >= 100,
  titan: (c: Colony) => c.harvest >= threshold,
};
export type Title = keyof typeof milestones | Project;
export const titles: Title[] = [
  ...(Object.keys(milestones) as (keyof typeof milestones)[]),
  ...projects,
];
export function isProject(id: unknown): id is Project {
  return typeof id === "string" && Object.hasOwn(durations, id);
}
export function earnedTitle(c: Colony, id: unknown): id is Title {
  if (isProject(id)) return complete(c, id);
  return (
    typeof id === "string" &&
    Object.hasOwn(milestones, id) &&
    milestones[id as keyof typeof milestones](c)
  );
}
function unlockedWorld(c: Colony, id: unknown): id is World {
  return isProject(id) && id !== "orbit" && complete(c, id);
}
export type ProjectAction =
  | { type: "project"; id: Project | null }
  | { type: "world"; id: World | null }
  | { type: "title"; id: Title | null }
  | { type: "emblem"; enabled: boolean };

function available(c: Colony, id: unknown): id is Project {
  return isProject(id) && !complete(c, id) && meetsRate(c, id);
}
function fund(c: Colony, id: unknown) {
  if (c.harvest < threshold) throw Error("Project unavailable");
  if (id !== null && !available(c, id)) throw Error("Project unavailable");
  const funding = c.projects ?? { active: null, elapsed: {} };
  if (funding.active === id) throw Error("Project unavailable");
  return { ...c, projects: { ...funding, active: id, rated: true as const } };
}

function selectReward<T>(
  c: Colony,
  id: unknown,
  available: (c: Colony, id: unknown) => id is T,
) {
  if (id === null) return undefined;
  if (!available(c, id)) throw Error("Reward unavailable");
  return id;
}

// Ranked requests can only select a reward or change funding. Completion
// and eligibility always come from the simulation.
export function command(
  c: Colony,
  action: { type?: unknown; id?: unknown; enabled?: unknown },
): Colony {
  const { id, enabled } = action;
  switch (action.type) {
    case "project":
      return fund(c, id);
    case "world":
      return { ...c, world: selectReward(c, id, unlockedWorld) };
    case "title":
      return { ...c, title: selectReward(c, id, earnedTitle) };
    case "emblem":
      if (typeof enabled === "boolean" && complete(c, "orbit"))
        return { ...c, emblem: enabled };
      break;
    default:
      throw Error("Unknown action");
  }
  throw Error("Reward unavailable");
}

function validElapsed([id, n]: [string, unknown]) {
  return (
    isProject(id) &&
    typeof n === "number" &&
    Number.isSafeInteger(n) &&
    n >= 0 &&
    n <= durations[id]
  );
}
function validFunding(c: Colony, p: Funding) {
  if (
    !p ||
    c.harvest < threshold ||
    !p.elapsed ||
    typeof p.elapsed !== "object" ||
    Array.isArray(p.elapsed)
  )
    return false;
  if (!Object.entries(p.elapsed).every(validElapsed)) return false;
  return p.active === null || (isProject(p.active) && !complete(c, p.active));
}
export function validRewards(c: Colony) {
  if (c.projects !== undefined && !validFunding(c, c.projects)) return false;
  if (c.world !== undefined && !unlockedWorld(c, c.world)) return false;
  if (c.title !== undefined && !earnedTitle(c, c.title)) return false;
  return (
    c.emblem === undefined ||
    (typeof c.emblem === "boolean" && complete(c, "orbit"))
  );
}

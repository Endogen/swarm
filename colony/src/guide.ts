import { useEffect, useState } from "react";
import type { Colony } from "../game/model.ts";
import type { Key } from "./locales/en.ts";

// Every lesson has its text under guide.<id> in each locale file.
type Lessons<K> = K extends `guide.${infer Id}` ? Id : never;
type LessonId = Exclude<Lessons<Key>, "open" | "dismiss">;

// Beginner hints: one short line at a time, shown where the player acts and
// finished by doing the thing it suggests. Once every lesson is done the
// guide stays quiet for good, even after ascension resets the colony.
export type Lesson = {
  id: LessonId;
  // A catalog item, "quantity" for the bulk selector, or "Evolution".
  target: string;
  // Only offer the lesson when it is relevant right now.
  when?: (c: Colony) => boolean;
  done: (c: Colony) => boolean;
};
const owns = (id: string) => (c: Colony) => c.stock[id] >= 1;
export const lessons: Lesson[] = [
  {
    id: "drone",
    target: "drone",
    done: owns("drone"),
  },
  {
    id: "bulk",
    target: "quantity",
    done: (c) => c.stock.drone >= 10,
  },
  {
    // Larvae run out early, so this lesson jumps ahead when they do.
    id: "hatchery",
    target: "hatchery",
    when: (c) => c.stock.larva < 3 || c.stock.queen >= 1,
    done: owns("hatchery"),
  },
  {
    id: "queen",
    target: "queen",
    done: owns("queen"),
  },
  {
    id: "swarmling",
    target: "swarmling",
    done: owns("swarmling"),
  },
  {
    id: "metabolism",
    target: "metabolism",
    done: owns("metabolism"),
  },
  {
    id: "nexus",
    target: "nexus",
    done: owns("nexus"),
  },
  {
    id: "evolution",
    target: "Evolution",
    done: (c) => c.ascensions > 0,
  },
];

type Saved = { off?: boolean; done: string[] };
const key = "guide";
function load(): Saved | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    return value && Array.isArray(value.done) ? value : undefined;
  } catch {
    return undefined;
  }
}
export type Guide = {
  lesson?: Lesson;
  // True while hints are switched on and some remain.
  enabled: boolean;
  complete: (id: string) => void;
  toggle: () => void;
};
export function useGuide(c: Colony | undefined): Guide {
  // Players who ascended before hints existed already know the basics.
  const [fresh] = useState(() => !load());
  const [saved, setSaved] = useState<Saved>(() => load() ?? { done: [] });
  function update(change: (s: Saved) => Saved) {
    setSaved((current) => {
      const next = change(current);
      localStorage.setItem(key, JSON.stringify(next));
      return next;
    });
  }
  const complete = (...ids: string[]) =>
    update((s) => {
      const added = ids.filter((id) => !s.done.includes(id));
      return added.length ? { ...s, done: [...s.done, ...added] } : s;
    });
  const pending = lessons.filter((l) => !saved.done.includes(l.id));
  const satisfied = c
    ? pending
        .filter((l) => l.done(c) || (fresh && c.ascensions > 0))
        .map((l) => l.id)
    : [];
  useEffect(() => {
    if (satisfied.length) complete(...satisfied);
  }, [satisfied.join()]);
  const open = pending.filter((l) => !satisfied.includes(l.id));
  const lesson =
    c && !saved.off ? open.find((l) => l.when?.(c) ?? true) : undefined;
  const enabled = !saved.off && open.length > 0;
  return {
    lesson,
    enabled,
    complete,
    // Turning hints back on replays them; finished steps clear themselves.
    toggle: () =>
      update(() => (enabled ? { ...saved, off: true } : { done: [] })),
  };
}

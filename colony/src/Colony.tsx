import { useEffect, useRef, useState } from "react";
import {
  Orbit,
  Trophy,
  ChevronsUp,
  Boxes,
  Bug,
  Target,
  Activity,
  ArrowUpRight,
  Check,
  Plus,
  Maximize2,
  Minimize2,
  ChevronRight,
  Clock3,
  Sparkles,
  X,
} from "lucide-react";
import { IconHexagons } from "@tabler/icons-react";
import {
  catalog,
  resources,
  names,
  workers,
  scouts,
  type Item,
} from "../game/catalog.ts";
import {
  type Colony,
  type Order,
  output,
  production,
  quote,
} from "../game/model.ts";
import { format } from "../game/rank.ts";
import type { Action } from "../game/protocol.ts";
import { Art, unitName } from "./common.tsx";
import type { Guide, Lesson } from "./guide.ts";

export type Controls = { c: Colony; act: (a: Action) => void; busy: boolean };
export function World({
  motion,
  population,
  rank,
  showBoard,
}: {
  motion: boolean;
  population: number;
  rank: number;
  showBoard: () => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const count = useRef(population);
  const [expanded, expand] = useState(false);
  useEffect(() => {
    count.current = population;
  }, [population]);
  useFlight(motion, holder, count);
  // New players see the full homeworld; returning players get a shorter
  // scene so the hatching controls sit higher. Decided once per visit so
  // the layout never shifts under the cursor mid-play.
  const [compact] = useState(population > 0);
  const state = expanded ? "expanded" : compact ? "compact" : "";
  return (
    <div className={"world " + state} ref={holder}>
      <div className="worldContent">
        <div className="eyebrow">
          <Orbit size={16} />
          Homeworld
        </div>
        <h1>Vesper Prime</h1>
        <div className="summary">
          <div>
            <span>
              <IconHexagons /> Swarm size
            </span>
            <strong>{format(population)}</strong>
          </div>
          <button onClick={showBoard}>
            <span>
              <Trophy /> Server rank
            </span>
            <strong>
              {rank ? "#" + rank : "–"} <ArrowUpRight size={17} />
            </strong>
          </button>
        </div>
      </div>
      <button
        className="expand icon"
        aria-label={expanded ? "Collapse scenery" : "Expand scenery"}
        aria-pressed={expanded}
        onClick={() => expand(!expanded)}
      >
        {expanded ? <Minimize2 /> : <Maximize2 />}
      </button>
    </div>
  );
}
export function Overview({
  c,
  motion,
  population,
  rank,
  showBoard,
}: {
  c: Colony;
  motion: boolean;
  population: number;
  rank: number;
  showBoard: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const [pinned, pin] = useState(false);
  useEffect(() => {
    const target = ref.current?.querySelector(".resources");
    if (!target || typeof IntersectionObserver === "undefined") return;
    const watch = new IntersectionObserver(([entry]) =>
      pin(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    watch.observe(target);
    return () => watch.disconnect();
  }, []);
  const rates = production(c);
  return (
    <>
      <section className="panel overview" ref={ref}>
        <World {...{ motion, population, rank, showBoard }} />
        <Resources c={c} />
      </section>
      {/* A compact copy of the resources stays in view while scrolling. */}
      <div className={"ticker" + (pinned ? " pinned" : "")} aria-hidden="true">
        <div className="wrap">
          {resources.map((id) => (
            <span key={id}>
              <Art id={id} />
              <b>{format(c.stock[id], decimals(id))}</b>
              <small>+{format(rates[id], 2)}/s</small>
            </span>
          ))}
        </div>
      </div>
    </>
  );
}
const decimals = (id: string) =>
  id === "territory" || id === "energy" ? 2 : 0;
export function Resources({ c }: { c: Colony }) {
  const rates = production(c);
  return (
    <div className="resources">
      {resources.map((id) => (
        <div key={id} className={"resource " + id}>
          <Art id={id} />
          <div>
            <span>{names[id]}</span>
            <div className="amount">
              <strong>{format(c.stock[id], decimals(id))}</strong>
              <small>+{format(rates[id], 2)}/s</small>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
const groups = { Units: Bug, Structures: Boxes, Upgrades: ChevronsUp };
type Group = keyof typeof groups;
const verbs = { Units: "Hatch", Structures: "Build", Upgrades: "Upgrade" };
function Tip({ lesson, dismiss }: { lesson: Lesson; dismiss: () => void }) {
  return (
    <p className="tip" role="note">
      <Sparkles />
      {lesson.text}
      <button aria-label="Dismiss hint" onClick={dismiss}>
        <X />
      </button>
    </p>
  );
}
function UnitRow({
  item,
  c,
  order,
  act,
  busy,
  tip,
  guided,
}: Controls & {
  item: Item;
  order: Order;
  tip?: React.ReactNode;
  guided?: boolean;
}) {
  const { id, group, name } = item;
  const { quantity, cost, canBuy } = quote(c, id, order);
  const rate = output(c, item);
  const maxed = group !== "Units" && c.stock[id] >= 100;
  return (
    <div className="unit">
      <div className={"portrait p" + item.icon}>
        <Art id={id} />
      </div>
      <div className="identity">
        <h3>
          {name} <span key={format(c.stock[id])}>{format(c.stock[id])}</span>
        </h3>
        <p>
          {item.description ?? (
            <>
              Produces <b>{format(rate, 2)}</b> {unitName(item.output, rate)}/s
            </>
          )}
        </p>
        {tip}
      </div>
      {!maxed && <Cost cost={cost} c={c} wait={!canBuy} />}
      <button
        className={"primary" + (guided && canBuy && !busy ? " guided" : "")}
        disabled={!canBuy || busy}
        aria-label={
          verbs[group] +
          " " +
          format(quantity) +
          " " +
          name +
          (quantity === 1 ? "" : "s")
        }
        onClick={() => act({ type: "buy", id, order })}
      >
        {maxed
          ? "Max level"
          : verbs[group] + (group === "Units" ? " " + format(quantity) : "")}
      </button>
    </div>
  );
}
function visibleUnits(c: Colony) {
  const show = (chain: Item[], minimum: number) =>
    chain.filter(
      (unit, i) =>
        i < minimum || c.stock[chain[i - 1].id] > 0 || c.stock[unit.id] > 0,
    );
  return [...show(workers, 2), ...show(scouts, 2)];
}
const goals = [
  ["drone", 10, "Grow your swarm"],
  ["queen", 1, "Automate drone growth"],
  ["swarmling", 1, "Claim new territory"],
  ["hatchery", 1, "Build a hatchery"],
  ["metabolism", 1, "Upgrade metabolism"],
  ["nexus", 1, "Build a nexus"],
  ["expansion", 1, "Expand the colony"],
  ["nest", 1, "Hatch a nest"],
  ["synapse", 1, "Link the hive mind"],
] as const;
function Goals({ c, focus }: { c: Colony; focus: (item: Item) => void }) {
  const left = goals.filter(([id, n]) => c.stock[id] < n);
  return (
    <section className="panel goals">
      <h2>
        <Target />
        Colony goals{" "}
        <span>
          {goals.length - left.length} / {goals.length}
        </span>
      </h2>
      {!left.length && (
        <p>All colony goals complete. Explore ascension in Evolution.</p>
      )}
      {left.slice(0, 3).map(([id, target, label]) => {
        const item = catalog.find((x) => x.id === id)!;
        return (
          <button key={id} onClick={() => focus(item)}>
            <span>
              <Art id={id} />
              {label}
              <ChevronRight />
            </span>
            <span className="goalText">
              {verbs[item.group]} {target} {unitName(id, target)}{" "}
              <b>
                {format(c.stock[id])} / {target}
              </b>
            </span>
            <progress max={target} value={c.stock[id]} />
          </button>
        );
      })}
    </section>
  );
}
// Where the goals panel stacks below the units, the next goal stays on top.
function NextGoal({ c, focus }: { c: Colony; focus: (item: Item) => void }) {
  const next = goals.find(([id, n]) => c.stock[id] < n);
  if (!next) return null;
  const [id, target, label] = next;
  const item = catalog.find((x) => x.id === id)!;
  return (
    <button className="nextGoal" onClick={() => focus(item)}>
      <Target />
      <span>
        <small>Next goal</small>
        {label}
      </span>
      <b>
        {format(c.stock[id])} / {target}
      </b>
      <ChevronRight />
    </button>
  );
}
function Log({ c }: { c: Colony }) {
  const [open, toggle] = useState(false);
  return (
    <section className="panel log">
      <h2>
        <Activity />
        Activity log
      </h2>
      {c.log.slice(0, open ? 20 : 4).map(({ time, id, quantity }, i) => {
        const { group, message } = describe(id, quantity);
        return (
          <div key={time + "-" + i}>
            {group ? <Plus /> : <Check />}
            {message}
            <time>
              {new Date(time).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
          </div>
        );
      })}
      {c.log.length > 4 && (
        <button onClick={() => toggle(!open)}>
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </section>
  );
}
export function Workshop({
  guide,
  openEvolution,
  ...props
}: Controls & { guide?: Guide; openEvolution?: () => void }) {
  const { c } = props;
  const [group, select] = useState<Group>("Units");
  const [order, set] = useState<Order>(1);
  const [highlight, mark] = useState("");
  function focus(item: Item) {
    select(item.group);
    set(1);
    mark(item.id);
    requestAnimationFrame(() =>
      document
        .getElementById(item.id)
        ?.scrollIntoView({ block: "center", behavior: "smooth" }),
    );
    setTimeout(() => mark(""), 1600);
  }
  const items =
    group === "Units"
      ? visibleUnits(c)
      : catalog.filter((x) => x.group === group);
  // Where the current hint points: a row in some tab, or another page.
  const lesson = guide?.lesson;
  const dismiss = () => lesson && guide?.complete(lesson.id);
  const goal = lesson && catalog.find((x) => x.id === lesson.target);
  const home: Group | undefined =
    lesson?.target === "quantity" ? "Units" : goal?.group;
  const away = lesson && home !== group;
  const tipRow = lesson?.target === "quantity" ? "drone" : lesson?.target;
  return (
    <div className="layout">
      <div>
        {!lesson && <NextGoal c={c} focus={focus} />}
        <section className="panel workshop">
          <div className="toolbar">
            <div className="tabs">
              {(Object.keys(groups) as Group[]).map((key) => {
                const Icon = groups[key];
                return (
                  <button
                    key={key}
                    aria-pressed={key === group}
                    onClick={() => select(key)}
                  >
                    <Icon />
                    {key}
                    {away && home === key && (
                      <span className="dot" aria-label="Has a hint" />
                    )}
                  </button>
                );
              })}
            </div>
            {group === "Units" && (
              <div
                className={
                  "quantity" + (lesson?.target === "quantity" ? " guided" : "")
                }
                aria-label="Hatch quantity"
              >
                {([1, 10, 100, "max"] as const).map((n) => (
                  <button
                    key={n}
                    aria-pressed={order === n}
                    onClick={() => {
                      set(n);
                      if (n !== 1) guide?.complete("bulk");
                    }}
                  >
                    {n === "max" ? "Max" : "×" + n}
                  </button>
                ))}
              </div>
            )}
          </div>
          {lesson && away && (
            <div className="guideStrip">
              <button
                onClick={() =>
                  goal ? focus(goal) : home ? select(home) : openEvolution?.()
                }
              >
                <Sparkles />
                <span>{lesson.text}</span> <b>Open {home ?? lesson.target}</b>
                <ChevronRight />
              </button>
              <button aria-label="Dismiss hint" onClick={dismiss}>
                <X />
              </button>
            </div>
          )}
          {items.map((item) => (
            <div
              id={item.id}
              key={item.id}
              className={highlight === item.id ? "highlight" : ""}
            >
              <UnitRow
                {...props}
                item={item}
                order={group === "Units" ? order : 1}
                tip={
                  lesson &&
                  !away &&
                  tipRow === item.id && (
                    <Tip lesson={lesson} dismiss={dismiss} />
                  )
                }
                guided={!away && lesson?.target === item.id}
              />
            </div>
          ))}
        </section>
        <div className="hint">
          <Clock3 />{" "}
          {group === "Units"
            ? "Your swarm keeps producing while you’re away."
            : "Each level costs four times as much as the last. Maximum level 100."}
        </div>
      </div>
      <aside>
        <Goals c={c} focus={focus} />
        <Log c={c} />
      </aside>
    </div>
  );
}

// Seconds until every cost is covered at current production, or the first
// resource that is not being produced at all. Higher worker tiers speed
// biomass up over time, so this is an upper bound.
export function eta(c: Colony, cost: Colony["stock"]) {
  const rates = production(c);
  let seconds = 0;
  for (const [key, n] of Object.entries(cost)) {
    const missing = n - c.stock[key];
    if (missing <= 0) continue;
    if (!(rates[key] > 0)) return { missing: key, amount: missing };
    seconds = Math.max(seconds, missing / rates[key]);
  }
  return { seconds };
}
export function duration(seconds: number) {
  if (seconds < 60) return Math.max(1, Math.ceil(seconds)) + "s";
  if (seconds < 3600) return Math.round(seconds / 60) + "m";
  if (seconds < 86400) return Math.round(seconds / 3600) + "h";
  if (seconds < 365 * 86400) return Math.round(seconds / 86400) + "d";
  return "over a year";
}
function Wait({ c, cost }: { c: Colony; cost: Colony["stock"] }) {
  const { seconds, missing, amount = 0 } = eta(c, cost);
  // Biomass income starts with the first drone, so saying it is missing
  // only adds noise to a new colony.
  if (missing === "meat") return null;
  return (
    <span className="eta">
      <Clock3 />
      {!missing
        ? "Ready in ~" + duration(seconds ?? 0)
        : resources.includes(missing)
          ? "No " + unitName(missing, 2) + " income yet"
          : "Needs " +
            format(Math.ceil(amount)) +
            " more " +
            unitName(missing, Math.ceil(amount))}
    </span>
  );
}
function Cost({
  cost,
  c,
  wait,
}: {
  cost: Colony["stock"];
  c: Colony;
  wait: boolean;
}) {
  return (
    <div className="cost" aria-label="Cost">
      {Object.entries(cost).map(([k, n]) => (
        <span key={k} className={n > c.stock[k] ? "short" : ""}>
          <Art id={k} />
          {format(n)}{" "}
          {k === "larva" && n === 1
            ? "Larva"
            : names[k] + (n > 1 && !resources.includes(k) ? "s" : "")}
        </span>
      ))}
      {wait && <Wait c={c} cost={cost} />}
    </div>
  );
}
function describe(id: string, quantity: number) {
  const group = catalog.find((x) => x.id === id)?.group;
  const verb =
    group &&
    { Units: "Hatched", Structures: "Built", Upgrades: "Upgraded" }[group];
  return {
    group,
    message: group
      ? verb +
        " " +
        (group === "Upgrades"
          ? names[id]
          : format(quantity) + " " + unitName(id, quantity))
      : id === "start"
        ? "Colony established"
        : "Colony ascended",
  };
}
function useFlight(
  motion: boolean,
  holder: React.RefObject<HTMLDivElement | null>,
  count: React.RefObject<number>,
) {
  useEffect(() => {
    let cleanup: (() => void) | undefined,
      done = false;
    if (motion)
      void import("./flight.ts")
        .then(({ attach }) => {
          if (!done && holder.current)
            cleanup = attach(holder.current, () => count.current);
        })
        .catch(() => console.warn("Flight unavailable. Using still scenery."));
    return () => {
      done = true;
      cleanup?.();
    };
  }, [motion]);
}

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
  return (
    <div className={"world " + (expanded ? "expanded" : "")} ref={holder}>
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
              <strong>
                {format(
                  c.stock[id],
                  id === "territory" || id === "energy" ? 2 : 0,
                )}
              </strong>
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
function UnitRow({
  item,
  c,
  order,
  act,
  busy,
}: Controls & { item: Item; order: Order }) {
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
      </div>
      {!maxed && <Cost cost={cost} c={c} />}
      <button
        className="primary"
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
export function Workshop(props: Controls) {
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
  return (
    <div className="layout">
      <div>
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
                  </button>
                );
              })}
            </div>
            {group === "Units" && (
              <div className="quantity" aria-label="Hatch quantity">
                {([1, 10, 100, "max"] as const).map((n) => (
                  <button
                    key={n}
                    aria-pressed={order === n}
                    onClick={() => set(n)}
                  >
                    {n === "max" ? "Max" : "×" + n}
                  </button>
                ))}
              </div>
            )}
          </div>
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

function Cost({ cost, c }: { cost: Colony["stock"]; c: Colony }) {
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

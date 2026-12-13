import { useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  ChartNoAxesColumn,
  Search,
  Trophy,
  UsersRound,
  GitCompareArrows,
} from "lucide-react";
import { catalog, names, resources } from "../game/catalog.ts";
import { format, rank, metrics, type Metric } from "../game/rank.ts";
import type { Standing } from "../game/protocol.ts";
import { Art, Modal } from "./common.tsx";

const keys = Object.keys(metrics) as Metric[];
type Row = ReturnType<typeof rank>[number];
function Comparison({
  me,
  other,
  close,
}: {
  me: Row;
  other: Row;
  close: () => void;
}) {
  const stats = [
    ...keys.map((k) => ({ name: metrics[k], a: me[k], b: other[k] })),
    ...["meat", "larva", ...catalog.map((x) => x.id)]
      .filter((id) => resources.includes(id) || me.stock[id] || other.stock[id])
      .map((id) => ({ name: names[id], a: me.stock[id], b: other.stock[id] })),
  ];
  return (
    <Modal title="Colony comparison" close={close}>
      <div className="comparison">
        <div>
          <GitCompareArrows />
          <b>You</b>
          <b>{other.name}</b>
        </div>
        {stats.map(({ name, a, b }) => (
          <div key={name}>
            <span>{name}</span>
            <b className={a > b ? "win" : ""}>
              {format(a, 2)}
              <progress value={a} max={Math.max(1, a, b)} />
            </b>
            <b className={b > a ? "win" : ""}>
              {format(b, 2)}
              <progress value={b} max={Math.max(1, a, b)} />
            </b>
          </div>
        ))}
      </div>
    </Modal>
  );
}
export function Board({ players, id }: { players: Standing[]; id: string }) {
  const [sort, set] = useState<Metric>("harvest");
  const [search, find] = useState("");
  const [target, select] = useState("");
  if (!players.length) return <p>Loading standings…</p>;
  const rows = rank(players, sort);
  const columns = [sort, ...keys.filter((k) => k !== sort)];
  const me = rows.find((p) => p.id === id);
  const other = rows.find((p) => p.id === target);
  const matches = rows
    .map((p, i) => ({ ...p, rank: i + 1 }))
    .filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <section className="board">
      <div className="title">
        <h1>Leaderboard</h1>
        <span className="live">Updates every 5s</span>
      </div>
      <p>
        Server rank tracks all biomass harvested, even after spending or
        ascending. Select a player to compare colonies.
      </p>
      <div className="panel stats">
        <div>
          <Trophy />
          Your rank by {metrics[sort].toLowerCase()}
          <strong>#{rows.findIndex((p) => p.id === id) + 1}</strong>
        </div>
        <div>
          <UsersRound />
          Players<strong>{players.length}</strong>
        </div>
        <div>
          <ChartNoAxesColumn />
          Gap to first
          <strong>{me ? format(rows[0][sort] - me[sort], 2) : "–"}</strong>
        </div>
      </div>
      <div className="panel">
        <div className="tools">
          <label>
            <Search />
            <input
              placeholder="Find a player"
              aria-label="Find a player"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
          </label>
          <select
            aria-label="Rank by"
            value={sort}
            onChange={(e) => set(e.target.value as Metric)}
          >
            {keys.map((k) => (
              <option key={k} value={k}>
                {metrics[k]}
              </option>
            ))}
          </select>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Player</th>
                {columns.map((k) => (
                  <th key={k} aria-sort={sort === k ? "descending" : "none"}>
                    <button onClick={() => set(k)}>
                      {metrics[k]}
                      {sort === k && <ArrowDown />}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <Rows {...{ matches, sort, id, select, columns }} />
          </table>
        </div>
        {!matches.length && <p>No players match your search.</p>}
        {players.length === 1 && (
          <div className="empty">
            <Art id="drone" />
            You’re the first colony here. Other players will appear when they
            join this server.
          </div>
        )}
      </div>
      {me && other && (
        <Comparison me={me} other={other} close={() => select("")} />
      )}
    </section>
  );
}

function Rows({
  matches,
  sort,
  id,
  select,
  columns,
}: {
  matches: (Row & { rank: number })[];
  sort: Metric;
  id: string;
  select: (id: string) => void;
  columns: Metric[];
}) {
  return (
    <tbody>
      {matches.map((p) => (
        <tr
          key={p.id}
          className={p.id === id ? "mine" : ""}
          onClick={() => p.id !== id && select(p.id)}
        >
          <td>{p.rank}</td>
          <td>
            {p.id === id ? (
              <b>{p.name} · You</b>
            ) : (
              <button>
                {p.name} <ArrowUpRight />
              </button>
            )}
          </td>
          {columns.map((k) => (
            <td key={k} className={sort === k ? "win" : ""}>
              {format(p[k], 2)}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

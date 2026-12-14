import { useEffect, useState } from "react";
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
import { format, metrics, type Metric } from "../game/rank.ts";
import type { BoardPage, BoardRow, Standing, Stats } from "../game/protocol.ts";
import { Art, Modal } from "./common.tsx";
import { request } from "./session.ts";

const keys = Object.keys(metrics) as Metric[];
type Row = Standing & Stats;
// The server ranks and pages the standings; the client fetches only the
// visible page and refreshes it every five seconds while the tab is visible.
function useBoard(metric: Metric, search: string) {
  const [page, setPage] = useState<BoardPage>();
  useEffect(() => {
    let live = true;
    const query = new URLSearchParams({ metric, q: search.trim() });
    async function load() {
      if (document.hidden) return;
      try {
        const next: BoardPage = await request("board?" + query);
        if (live) setPage(next);
      } catch {
        // The session poll reports connection problems.
      }
    }
    const first = setTimeout(load, search ? 250 : 0);
    const poll = setInterval(load, 5000);
    return () => {
      live = false;
      clearTimeout(first);
      clearInterval(poll);
    };
  }, [metric, search]);
  return page;
}
function Comparison({
  id,
  target,
  close,
}: {
  id: string;
  target: string;
  close: () => void;
}) {
  const [pair, setPair] = useState<[Row, Row]>();
  useEffect(() => {
    const fetchPlayer = (key: string): Promise<Row> =>
      request("player/" + encodeURIComponent(key));
    Promise.all([fetchPlayer(id), fetchPlayer(target)]).then(setPair, close);
  }, [id, target]);
  if (!pair)
    return (
      <Modal title="Colony comparison" close={close}>
        <p>Loading colonies…</p>
      </Modal>
    );
  const [me, other] = pair;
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
export function Board({ id }: { id: string }) {
  const [sort, set] = useState<Metric>("harvest");
  const [search, find] = useState("");
  const [target, select] = useState("");
  const page = useBoard(sort, search);
  if (!page) return <p>Loading standings…</p>;
  const { you, leader, total } = page;
  const columns = [sort, ...keys.filter((k) => k !== sort)];
  const matches = page.rows.slice();
  // Keep your own row visible below the top of the board.
  if (you && !search.trim() && !matches.some((p) => p.id === id))
    matches.push(you);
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
          <strong>{you ? "#" + you.rank : "–"}</strong>
        </div>
        <div>
          <UsersRound />
          Players<strong>{format(total)}</strong>
        </div>
        <div>
          <ChartNoAxesColumn />
          Gap to first
          <strong>
            {you && leader ? format(leader[sort] - you[sort], 2) : "–"}
          </strong>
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
        {total === 1 && (
          <div className="empty">
            <Art id="drone" />
            You’re the first colony here. Other players will appear when they
            join this server.
          </div>
        )}
      </div>
      {target && (
        <Comparison id={id} target={target} close={() => select("")} />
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
  matches: BoardRow[];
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

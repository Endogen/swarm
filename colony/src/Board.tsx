import { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  ChartNoAxesColumn,
  Search,
  Trophy,
  UsersRound,
  GitCompareArrows,
} from "lucide-react";
import { catalog, resources } from "../game/catalog.ts";
import { brief, format, metrics, type Metric } from "../game/rank.ts";
import type { BoardPage, BoardRow, Standing, Stats } from "../game/protocol.ts";
import { Art, Modal } from "./common.tsx";
import { request } from "./session.ts";
import { t, name, inSentence } from "./i18n.ts";

const keys = Object.keys(metrics) as Metric[];
type Row = Standing & Stats;
// Keep each result tied to its query, including during the search debounce.
function useLive<T>(load: () => Promise<T>, delay = 0) {
  const [result, setResult] = useState<{ load: typeof load; data?: T }>();
  useEffect(() => {
    let live = true;
    let pending = false;
    async function refresh() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const data = await load();
        if (live) setResult({ load, data });
      } catch {
        if (live) setResult({ load });
      } finally {
        pending = false;
      }
    }
    const first = setTimeout(refresh, delay);
    const poll = setInterval(refresh, 5000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      live = false;
      clearTimeout(first);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load, delay]);
  return result?.load === load ? result : undefined;
}
function fetchPlayer(key: string): Promise<Row> {
  return request("player/" + encodeURIComponent(key));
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
  const result = useLive(
    useCallback(
      () => Promise.all([fetchPlayer(id), fetchPlayer(target)]),
      [id, target],
    ),
  );
  const pair = result?.data;
  if (!pair)
    return (
      <Modal title={t("compare.title")} close={close}>
        {result ? (
          <p role="alert">{t("error.connection")}</p>
        ) : (
          <p>{t("compare.loading")}</p>
        )}
      </Modal>
    );
  const [me, other] = pair;
  const stats = [
    ...keys.map((k) => ({
      label: t(`metric.${k}`),
      a: me[k],
      b: other[k],
    })),
    ...["meat", "larva", ...catalog.map((x) => x.id)]
      .filter((id) => resources.includes(id) || me.stock[id] || other.stock[id])
      .map((id) => ({
        label: name(id, 2),
        a: me.stock[id],
        b: other.stock[id],
      })),
  ];
  return (
    <Modal title={t("compare.title")} close={close}>
      <div className="comparison">
        <div>
          <GitCompareArrows />
          <b>{t("board.you")}</b>
          <b>{other.name}</b>
        </div>
        {stats.map(({ label, a, b }) => (
          <div key={label}>
            <span>{label}</span>
            <Measure value={a} other={b} />
            <Measure value={b} other={a} />
          </div>
        ))}
      </div>
      <p className="note">{t("compare.note")}</p>
    </Modal>
  );
}
// Logarithmic bars keep both values visible when they differ by orders of
// magnitude, and the leader shows how many times larger its value is.
function Measure({ value, other }: { value: number; other: number }) {
  const scale = Math.log10(1 + Math.max(1, value, other));
  const ratio = other > 0 ? value / other : 0;
  return (
    <b className={value > other ? "win" : ""}>
      <span>
        {brief(value)}
        {ratio >= 1.1 && <small>×{brief(ratio)}</small>}
      </span>
      <progress value={Math.log10(1 + value)} max={scale} />
    </b>
  );
}
function BoardStats({ page, sort }: { page?: BoardPage; sort: Metric }) {
  const { you, leader, total } = page ?? {};
  return (
    <div className="panel stats">
      <div>
        <Trophy />
        {t("board.yourRank", { metric: inSentence(t(`metric.${sort}`)) })}
        <strong>{you ? "#" + you.rank : "–"}</strong>
      </div>
      <div>
        <UsersRound />
        {t("board.players")}
        <strong>{total === undefined ? "–" : format(total)}</strong>
      </div>
      <div>
        <ChartNoAxesColumn />
        {t("board.gap")}
        <strong>{you && leader ? brief(leader[sort] - you[sort]) : "–"}</strong>
      </div>
    </div>
  );
}
function visibleRows(page: BoardPage | undefined, search: string) {
  const you = page?.you;
  const matches = page?.rows.slice() ?? [];
  // Keep your own row visible below the top of the board.
  if (you && !search.trim() && !matches.some((p) => p.id === you.id))
    matches.push(you);
  return matches;
}
function BoardNotice({
  page,
  failed,
  id,
}: {
  page?: BoardPage;
  failed: boolean;
  id: string;
}) {
  if (failed) return <p role="alert">{t("error.connection")}</p>;
  if (!page) return <p>{t("board.loading")}</p>;
  const { total, you } = page;
  return (
    <>
      {!page.rows.length && <p>{t("board.noMatch")}</p>}
      {total === 1 && you?.id === id && (
        <div className="empty">
          <Art id="drone" />
          {t("board.alone")}
        </div>
      )}
    </>
  );
}
function useBoardPage(sort: Metric, search: string) {
  const query = new URLSearchParams({
    metric: sort,
    q: search.trim(),
  }).toString();
  return useLive(
    useCallback((): Promise<BoardPage> => request("board?" + query), [query]),
    search ? 250 : 0,
  );
}
export function Board({ id }: { id: string }) {
  const [sort, set] = useState<Metric>("harvest");
  const [search, find] = useState("");
  const [target, select] = useState("");
  const result = useBoardPage(sort, search);
  const page = result?.data;
  if (page?.you && page.you.id !== id)
    return <p role="alert">{t("error.session")}</p>;

  const columns = [sort, ...keys.filter((k) => k !== sort)];
  const matches = visibleRows(page, search);
  return (
    <section className="board">
      <div className="title">
        <h1>{t("page.Leaderboard")}</h1>
        <span className="live">{t("board.live")}</span>
      </div>
      <p>{t("board.intro")}</p>
      <BoardStats {...{ page, sort }} />
      <div className="panel">
        <div className="tools">
          <label>
            <Search />
            <input
              placeholder={t("board.search")}
              aria-label={t("board.search")}
              value={search}
              onChange={(e) => find(e.target.value)}
            />
          </label>
          <select
            aria-label={t("board.rankBy")}
            value={sort}
            onChange={(e) => set(e.target.value as Metric)}
          >
            {keys.map((k) => (
              <option key={k} value={k}>
                {t(`metric.${k}`)}
              </option>
            ))}
          </select>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>{t("board.player")}</th>
                {columns.map((k) => (
                  <th key={k} aria-sort={sort === k ? "descending" : "none"}>
                    <button onClick={() => set(k)}>
                      {t(`metric.${k}`)}
                      {sort === k && <ArrowDown />}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <Rows {...{ matches, sort, id, select, columns }} />
          </table>
        </div>
        <BoardNotice page={page} failed={!!result && !page} id={id} />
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
              <b className="who">
                <span>{p.name}</span> · {t("board.you")}
              </b>
            ) : (
              <button className="who">
                <span>{p.name}</span> <ArrowUpRight />
              </button>
            )}
          </td>
          {columns.map((k) => (
            <td key={k} className={sort === k ? "win" : ""}>
              {brief(p[k])}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}

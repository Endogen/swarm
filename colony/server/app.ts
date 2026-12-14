import { randomBytes, randomUUID, createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import compression from "compression";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { start, advance, buy, ascend, type Colony } from "../game/model.ts";
import { stats, byMetric, metrics, type Metric } from "../game/rank.ts";
import type {
  BoardPage,
  BoardRow,
  Player,
  Standing,
  Stats,
} from "../game/protocol.ts";

export type Options = {
  // How long computed standings stay valid. Purchases no longer invalidate
  // them, so ranking work is bounded by time rather than by player activity.
  refreshMs?: number;
  // New colonies allowed per client IP per hour.
  signupsPerHour?: number;
};
type Row = Standing & Stats;
type Standings = {
  at: number;
  rows: Row[];
  sorted: Partial<Record<Metric, { rows: Row[]; rank: Map<string, number> }>>;
};

function sessionKey(req: Request) {
  const token = req.headers.cookie?.match(
    /(?:^|;\s*)swarm=([a-f0-9]{64})(?:;|$)/,
  )?.[1];
  return token && hash(token);
}
function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
function read(row: Record<string, unknown>): Player {
  return {
    id: String(row.id),
    name: String(row.name),
    version: Number(row.version),
    colony: advance(JSON.parse(String(row.state)), Date.now()),
  };
}
function standing({
  id,
  name,
  colony,
}: Pick<Player, "id" | "name"> & {
  colony: Colony;
}): Standing {
  const { at, ascensions, harvest, stock } = colony;
  return { id, name, at, ascensions, harvest, stock };
}
function validName(value: unknown) {
  if (
    typeof value !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9 _-]{1,19}$/.test(value.trim())
  )
    throw Error("Use 2–20 letters, digits, spaces, underscores or dashes.");
  return value.trim();
}
function apply(p: Player, body: Record<string, unknown>) {
  switch (body.type) {
    case "rename": {
      p.name = validName(body.name);
      break;
    }
    case "buy": {
      if (
        typeof body.id !== "string" ||
        (typeof body.order !== "number" && body.order !== "max")
      )
        throw Error("Invalid order");
      p.colony = buy(p.colony, body.id, body.order);
      break;
    }
    case "ascend":
      p.colony = ascend(p.colony);
      break;
    default:
      throw Error("Unknown action");
  }
  p.version++;
}
const duplicateName = (e: unknown) =>
  e instanceof Error &&
  /UNIQUE constraint failed: players\.name/.test(e.message);
function publicRow(r: Row, rank: number): BoardRow {
  const { id, name, harvest, size, rate, territory, energy, ascensions } = r;
  return { id, name, rank, harvest, size, rate, territory, energy, ascensions };
}

export function openServer(file: string, options: Options = {}) {
  const refreshMs = options.refreshMs ?? 2000;
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL;
 PRAGMA synchronous=NORMAL;
 CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, secret TEXT UNIQUE, name TEXT UNIQUE COLLATE NOCASE, version INTEGER, state TEXT)`);
  const get = db.prepare(
    "SELECT id,name,version,state FROM players WHERE secret=?",
  );
  const save = db.prepare(
    "UPDATE players SET name=?,state=?,version=? WHERE id=? AND version=?",
  );
  const insert = db.prepare("INSERT INTO players VALUES(?,?,?,?,?)");

  const { colonies, ranked, rankOf, remember } = createRankings(db, refreshMs);
  function register(res: Response) {
    const token = randomBytes(32).toString("hex");
    const id = randomUUID();
    const colony = start(Date.now());
    // Random default names can collide; retry rather than fail the signup.
    for (let attempt = 0; ; attempt++) {
      const name = "Nova-" + randomBytes(4).toString("hex");
      try {
        insert.run(id, hash(token), name, 0, JSON.stringify(colony));
        const p = { id, name, version: 0, colony };
        remember(p);
        res.cookie("swarm", token, {
          httpOnly: true,
          sameSite: "strict",
          secure: process.env.SECURE_COOKIE === "1",
          maxAge: 365 * 86400000,
        });
        return p;
      } catch (e) {
        if (!duplicateName(e) || attempt >= 4) throw e;
      }
    }
  }

  const app = createApp();
  const signup = rateLimit({
    windowMs: 3600000,
    limit: options.signupsPerHour ?? 30,
    message: { error: "Too many new colonies from this network. Try later." },
  });
  app.use(
    "/api",
    rateLimit({ windowMs: 60000, limit: 600 }),
    express.json({ limit: "2kb" }),
  );
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method === "POST" && (!req.is("application/json") || !req.body))
      return res.sendStatus(415);
    const key = sessionKey(req);
    const row = key && get.get(key);
    if (row) {
      res.locals.player = read(row);
      return next();
    }
    if (req.path !== "/session" || req.method !== "POST")
      return res.sendStatus(401);
    signup(req, res, () => {
      try {
        res.locals.player = register(res);
      } catch (e) {
        return next(e);
      }
      next();
    });
  });
  const session = (_req: Request, res: Response) => {
    const player: Player = res.locals.player;
    res.json({ ...player, rank: rankOf(player.id) });
  };
  app.route("/api/session").get(session).post(session);
  app.get("/api/board", (req, res) => {
    const { metric, query, limit } = boardParams(req);
    const { rows, rank } = ranked(metric);
    const page: BoardRow[] = [];
    for (let i = 0; i < rows.length && page.length < limit; i++)
      if (!query || rows[i].name.toLowerCase().includes(query))
        page.push(publicRow(rows[i], i + 1));
    const id = res.locals.player.id;
    const mine = rank.get(id);
    const body: BoardPage = {
      metric,
      total: rows.length,
      leader: rows[0] && publicRow(rows[0], 1),
      you: mine ? publicRow(rows[mine - 1], mine) : undefined,
      rows: page,
    };
    res.json(body);
  });
  app.get("/api/player/:id", (req, res) => {
    const s = colonies.get(req.params.id);
    if (!s) return res.sendStatus(404);
    const c = advance({ ...s, log: [] }, Date.now());
    res.json(stats(standing({ id: s.id, name: s.name, colony: c })));
  });
  app.post("/api/action", (req, res) => {
    const player: Player = res.locals.player;
    // A cookie is shared across tabs. A replacement colony can have the
    // same revision as the one that was on screen when the order was made.
    if (req.body.playerId !== undefined && req.body.playerId !== player.id)
      return res.sendStatus(409);
    if (req.body.version !== player.version)
      return res.status(409).json(player);
    try {
      apply(player, req.body);
    } catch (error) {
      return res.status(400).json({
        error: error instanceof Error ? error.message : "Invalid action",
      });
    }
    let saved;
    try {
      saved = save.run(
        player.name,
        JSON.stringify(player.colony),
        player.version,
        player.id,
        req.body.version,
      );
    } catch (e) {
      if (duplicateName(e))
        return res.status(400).json({ error: "That name is already in use." });
      throw e;
    }
    if (!saved.changes) return res.sendStatus(409);
    remember(player);
    res.json({ ...player, rank: rankOf(player.id) });
  });
  app.use(handleError);
  return { app, db };
}

function boardParams(req: Request) {
  const metric = (
    typeof req.query.metric === "string" &&
    Object.hasOwn(metrics, req.query.metric)
      ? req.query.metric
      : "harvest"
  ) as Metric;
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const query =
    typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
  return { metric, query, limit };
}
function handleError(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  // Keep the 4xx status assigned by the request parser (invalid JSON,
  // oversized body, unsupported encoding). Never echo the original body.
  if (
    "status" in err &&
    typeof err.status === "number" &&
    err.status >= 400 &&
    err.status < 500
  )
    return res.status(err.status).json({ error: "Invalid action" });
  console.error(req.path, err.message);
  res.sendStatus(500);
}

function createRankings(db: DatabaseSync, refreshMs: number) {
  const colonies = loadColonies(db);
  const remember = (p: Player) => colonies.set(p.id, standing(p));

  const project = (s: Standing, now: number): Row =>
    stats(
      standing({
        id: s.id,
        name: s.name,
        colony: advance({ ...s, log: [] }, now),
      }),
    );
  // Small servers rebuild in one go. Larger ones rebuild in slices between
  // requests and keep serving the previous standings until the new set is
  // complete, so the event loop never stalls for long.
  const slice = 2000;
  let current: Standings | undefined;
  let building = false;
  function rebuild() {
    const now = Date.now();
    const list = [...colonies.values()];
    if (!current || list.length <= slice) {
      current = { at: now, rows: list.map((s) => project(s, now)), sorted: {} };
      return;
    }
    building = true;
    const rows: Row[] = [];
    const step = () => {
      const end = Math.min(list.length, rows.length + slice);
      for (let i = rows.length; i < end; i++) rows.push(project(list[i], now));
      if (rows.length < list.length) return void setImmediate(step);
      current = { at: now, rows, sorted: {} };
      building = false;
    };
    setImmediate(step);
  }
  function needsRefresh(s: Standings) {
    return !building && Date.now() - s.at >= refreshMs;
  }
  function standings() {
    if (!current || needsRefresh(current)) rebuild();
    return current!;
  }
  const ranked = (metric: Metric) => sortStandings(standings(), metric);
  const rankOf = (id: string) => ranked("harvest").rank.get(id) ?? 0;

  return { colonies, ranked, rankOf, remember };
}

function createApp() {
  const app = express();
  app.use(
    helmet({
      strictTransportSecurity: process.env.SECURE_COOKIE === "1" ? {} : false,
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
    }),
  );
  // express-rate-limit logs a warning when X-Forwarded-For arrives untrusted.
  if (process.env.TRUST_PROXY) app.set("trust proxy", process.env.TRUST_PROXY);
  app.use(compression());
  app.use(
    express.static("dist", {
      setHeaders(res, path) {
        // Vite fingerprints everything under assets/, so it never changes.
        if (/[\\/]assets[\\/]/.test(path))
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      },
    }),
  );
  return app;
}

function loadColonies(db: DatabaseSync) {
  // Every colony's public state stays in memory, updated on each save, so
  // ranking never re-reads or re-parses the database.
  const colonies = new Map<string, Standing>();
  for (const row of db.prepare("SELECT id,name,state FROM players").all()) {
    const colony: Colony = JSON.parse(String(row.state));
    colonies.set(
      String(row.id),
      standing({ id: String(row.id), name: String(row.name), colony }),
    );
  }
  return colonies;
}

function sortStandings(s: Standings, metric: Metric) {
  let order = s.sorted[metric];
  if (!order) {
    const rows = s.rows.slice().sort(byMetric(metric));
    order = { rows, rank: new Map(rows.map((r, i) => [r.id, i + 1])) };
    s.sorted[metric] = order;
  }
  return order;
}

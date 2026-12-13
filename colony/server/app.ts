import { randomBytes, randomUUID, createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import express, {
  type Request,
  type Response,
  type NextFunction,
} from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { start, advance, buy, ascend } from "../game/model.ts";
import type { Player, Standing } from "../game/protocol.ts";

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
function register(db: DatabaseSync, res: Response) {
  const token = randomBytes(32).toString("hex");
  const id = randomUUID();
  const p = {
    id,
    name: "Nova-" + id.slice(0, 8),
    version: 0,
    colony: start(Date.now()),
  };
  db.prepare("INSERT INTO players VALUES(?,?,?,?,?)").run(
    id,
    hash(token),
    p.name,
    p.version,
    JSON.stringify(p.colony),
  );
  res.cookie("swarm", token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.SECURE_COOKIE === "1",
    maxAge: 365 * 86400000,
  });
  return p;
}
function snapshot(db: DatabaseSync) {
  const rows = db.prepare("SELECT id,name,version,state FROM players").all();
  return rows
    .map((row) => {
      const {
        id,
        name,
        colony: { at, ascensions, harvest, stock },
      } = read(row);
      return { id, name, at, ascensions, harvest, stock };
    })
    .sort((a, b) => b.harvest - a.harvest || a.id.localeCompare(b.id));
}
export function openServer(file: string) {
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, secret TEXT UNIQUE, name TEXT UNIQUE COLLATE NOCASE, version INTEGER, state TEXT)`);
  const app = express();
  let cache: Standing[] | undefined;
  const get = db.prepare(
    "SELECT id,name,version,state FROM players WHERE secret=?",
  );
  const save = db.prepare(
    "UPDATE players SET name=?,state=?,version=? WHERE id=? AND version=?",
  );
  app.use(
    helmet({
      strictTransportSecurity: process.env.SECURE_COOKIE === "1" ? {} : false,
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
    }),
  );
  if (process.env.TRUST_PROXY) app.set("trust proxy", process.env.TRUST_PROXY);
  app.use(express.static("dist"));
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
    cache = undefined;
    res.locals.player = register(db, res);
    next();
  });
  app
    .route("/api/session")
    .get((_req, res) => res.json(res.locals.player))
    .post((_req, res) => res.json(res.locals.player));
  function standings() {
    if (!cache?.length || Date.now() - cache[0].at >= 2000)
      cache = snapshot(db);
    return cache;
  }
  app.get("/api/board", (_req, res) => res.json(standings()));
  app.get("/api/rank", (_req, res) =>
    res.json({
      rank: standings().findIndex((p) => p.id === res.locals.player.id) + 1,
    }),
  );
  app.post("/api/action", (req, res) => {
    const player: Player = res.locals.player;
    if (req.body.version !== player.version)
      return res.status(409).json(player);
    try {
      apply(player, req.body);
    } catch (error) {
      return res.status(400).json({
        error: error instanceof Error ? error.message : "Invalid action",
      });
    }
    if (
      db
        .prepare("SELECT id FROM players WHERE name=? AND id<>?")
        .get(player.name, player.id)
    )
      return res.status(400).json({ error: "That name is already in use." });
    const saved = save.run(
      player.name,
      JSON.stringify(player.colony),
      player.version,
      player.id,
      req.body.version,
    );
    if (!saved.changes) return res.sendStatus(409);
    cache = undefined;
    res.json(player);
  });
  app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError) return res.sendStatus(400);
    console.error(req.path, err.message);
    res.sendStatus(500);
  });
  return { app, db };
}

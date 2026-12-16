import { createHash, randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { Router, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { deviceCodeLifetimeMs } from "../game/protocol.ts";

const year = 365 * 86400000;
const cookie = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.SECURE_COOKIE === "1",
} as const;

export function hash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function setSession(res: Response, token: string, linked = false) {
  res.cookie(linked ? "swarm_device" : "swarm", token, {
    ...cookie,
    maxAge: year,
  });
}

// The original swarm cookie stays in place. Signing out or revoking a
// device restores its previous colony without copying or merging saves.
export function devices(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS device_sessions(
      secret TEXT PRIMARY KEY, player TEXT NOT NULL REFERENCES players(id), expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS device_player ON device_sessions(player);
    CREATE TABLE IF NOT EXISTS device_codes(
      player TEXT PRIMARY KEY REFERENCES players(id), secret TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL
    );
  `);
  const linked = db.prepare(`SELECT id,name,version,state FROM players
    JOIN device_sessions ON players.id=device_sessions.player
    WHERE device_sessions.secret=? AND expires>?`);
  const home = db.prepare(
    "SELECT id,name,version,state FROM players WHERE secret=?",
  );
  function lookup(req: Request, res: Response) {
    const { cookie: cookies = "" } = req.headers;
    const device = cookies.match(
      /(?:^|;\s*)swarm_device=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    if (device) {
      const key = hash(device);
      const row = linked.get(key, Date.now());
      if (row) {
        res.locals.device = key;
        return row;
      }
    }
    const token = cookies.match(/(?:^|;\s*)swarm=([a-f0-9]{64})(?:;|$)/)?.[1];
    return token && home.get(hash(token));
  }

  const issue = db.prepare(
    "INSERT OR REPLACE INTO device_codes(player,secret,expires) VALUES(?,?,?)",
  );
  const redeem =
    db.prepare(`DELETE FROM device_codes WHERE secret=? AND expires>? AND player<>?
    RETURNING player`);
  const connect = db.prepare(
    "INSERT INTO device_sessions(secret,player,expires) VALUES(?,?,?)",
  );
  const prune = db.prepare("DELETE FROM device_sessions WHERE expires<=?");
  const disconnect = db.prepare("DELETE FROM device_sessions WHERE secret=?");
  const revoke = db.prepare("DELETE FROM device_sessions WHERE player=?");
  const cancel = db.prepare("DELETE FROM device_codes WHERE player=?");
  const router = Router();
  router.use((req, res, next) => {
    if (req.body?.playerId !== res.locals.player.id) return res.sendStatus(409);
    next();
  });
  router.post("/code", (req, res) => {
    const code = randomBytes(6).toString("hex").toUpperCase();
    issue.run(req.body.playerId, hash(code), Date.now() + deviceCodeLifetimeMs);
    res.json({ code: code.match(/.{4}/g)!.join("-") });
  });
  router.post(
    "/signin",
    rateLimit({ windowMs: 60000, limit: 10 }),
    (req, res) => {
      if (res.locals.device) return res.sendStatus(409);
      const { code, playerId } = req.body;
      const normalized =
        typeof code === "string"
          ? code.replace(/[\s-]/g, "").toUpperCase()
          : "";
      const now = Date.now();
      // DELETE ... RETURNING consumes the code exactly once, even on parallel submissions.
      const target = redeem.get(hash(normalized), now, playerId);
      if (!target)
        return res.status(400).json({ error: "Invalid sign-in code" });
      const token = randomBytes(32).toString("hex");
      prune.run(now);
      connect.run(hash(token), target.player, now + year);
      setSession(res, token, true);
      res.json({});
    },
  );
  router.post("/signout", (_req, res) => {
    if (!res.locals.device) return res.sendStatus(409);
    disconnect.run(res.locals.device);
    res.clearCookie("swarm_device", cookie);
    res.json({});
  });
  router.post("/revoke", (req, res) => {
    if (res.locals.device) return res.sendStatus(409);
    revoke.run(req.body.playerId);
    cancel.run(req.body.playerId);
    res.json({});
  });
  return { lookup, router };
}

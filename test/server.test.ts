import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openServer, type Options } from "../server/app.ts";
async function serve(file = ":memory:", options: Options = { refreshMs: 0 }) {
  const { app, db } = openServer(file, options);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string") throw Error("missing address");
  const request = async (path: string, cookie = "", body?: unknown) =>
    fetch("http://127.0.0.1:" + address.port + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  return {
    request,
    close: () => {
      server.close();
      db.close();
    },
  };
}
async function joinGame(request: Awaited<ReturnType<typeof serve>>["request"]) {
  const result = await request("session", "", {});
  const cookie = result.headers.get("set-cookie")!;
  assert.match(cookie, /HttpOnly/);
  return { cookie: cookie.split(";")[0], player: await result.json() };
}
test("separate players see the same server-calculated rankings, surviving restart", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "colony-")),
    file = join(dir, "test.sqlite");
  let api = await serve(file);
  t.after(() => {
    api.close();
    rmSync(dir, { recursive: true });
  });
  const a = await joinGame(api.request),
    b = await joinGame(api.request);
  assert.notEqual(a.player.id, b.player.id);
  const action = { type: "buy", id: "drone", order: 2, version: 0 };
  const results = await Promise.all(
    [1, 2].map(() => api.request("action", a.cookie, action)),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(
    (
      await api.request("action", b.cookie, {
        type: "rename",
        name: "Orion",
        version: 0,
      })
    ).status,
    200,
  );
  api.close();
  api = await serve(file);
  const board = await (await api.request("board", b.cookie)).json();
  assert.equal(board.total, 2);
  assert.equal(board.rows[0].id, a.player.id);
  assert.equal(board.rows[0].size, 2);
  assert.ok(board.rows[0].harvest > 0);
  assert.equal(board.rows[1].name, "Orion");
  assert.equal(board.you.rank, 2);
  assert.ok(!("stock" in board.rows[0]));
  const detail = await (
    await api.request("player/" + a.player.id, b.cookie)
  ).json();
  assert.equal(detail.stock.drone, 2);
  assert.ok(!("log" in detail));
  assert.ok(!JSON.stringify(detail).includes(a.cookie.split("=")[1]));
  assert.equal((await api.request("player/nobody", b.cookie)).status, 404);
  const saved = await (await api.request("session", a.cookie, {})).json();
  assert.equal(saved.colony.stock.drone, 2);
  assert.equal(saved.version, 1);
});
test("scores cannot be posted, invalid actions do not spend a revision", async (t) => {
  const api = await serve();
  t.after(api.close);
  assert.equal((await api.request("board")).status, 401);
  const { cookie } = await joinGame(api.request);
  for (const action of [
    { type: "rename", name: "<script>" },
    { type: "rename", name: 2 },
    { type: "buy", id: "queen", order: 1 },
    { type: "ascend" },
    { type: "score", harvest: 100 },
    { type: "buy", id: "drone", order: "2" },
  ]) {
    assert.equal(
      (await api.request("action", cookie, { ...action, version: 0 })).status,
      400,
    );
  }
  assert.equal(
    (
      await api.request("action", cookie, {
        type: "buy",
        id: "drone",
        order: 1,
        version: 0,
      })
    ).status,
    200,
  );
});
test("polling never creates a player, ranks are compact and names are unique", async (t) => {
  const api = await serve();
  t.after(api.close);
  assert.equal((await api.request("session")).status, 401);
  const a = await joinGame(api.request);
  const b = await joinGame(api.request);
  assert.equal((await api.request("session", a.cookie)).status, 200);
  assert.equal(
    (
      await api.request("action", b.cookie, {
        type: "rename",
        name: a.player.name.toLowerCase(),
        version: 0,
      })
    ).status,
    400,
  );
  const board = await (await api.request("board", a.cookie)).json();
  assert.equal(board.total, 2);
  const session = await (await api.request("session", a.cookie)).json();
  assert.equal(session.rank, board.you.rank);
});
test("the board is paged, searchable and ranked by any metric on the server", async (t) => {
  const api = await serve();
  t.after(api.close);
  const players = [];
  for (let i = 0; i < 4; i++) players.push(await joinGame(api.request));
  const [first, , , last] = players;
  await api.request("action", first.cookie, {
    type: "rename",
    name: "Zephyr",
    version: 0,
  });
  await api.request("action", last.cookie, {
    type: "buy",
    id: "drone",
    order: 3,
    version: 0,
  });
  const page = await (
    await api.request("board?metric=size&limit=2", first.cookie)
  ).json();
  assert.equal(page.metric, "size");
  assert.equal(page.total, 4);
  assert.equal(page.rows.length, 2);
  assert.equal(page.rows[0].id, last.player.id);
  assert.equal(page.leader.id, last.player.id);
  assert.ok(page.you.rank >= 1);
  const found = await (
    await api.request("board?q=zeph&metric=bogus", last.cookie)
  ).json();
  assert.equal(found.metric, "harvest");
  assert.deepEqual(
    found.rows.map((r: { name: string }) => r.name),
    ["Zephyr"],
  );
});
test("standings refresh on a timer instead of on every purchase", async (t) => {
  const api = await serve(":memory:", { refreshMs: 60000 });
  t.after(api.close);
  const a = await joinGame(api.request);
  const b = await joinGame(api.request);
  const before = await (await api.request("board", a.cookie)).json();
  await api.request("action", b.cookie, {
    type: "buy",
    id: "drone",
    order: 3,
    version: 0,
  });
  const after = await (await api.request("board?metric=size", a.cookie)).json();
  assert.ok(after.rows.every((r: { size: number }) => r.size === 0));
  assert.equal(after.total, before.total);
});
test("new colonies are limited per network", async (t) => {
  const api = await serve(":memory:", { refreshMs: 0, signupsPerHour: 2 });
  t.after(api.close);
  await joinGame(api.request);
  await joinGame(api.request);
  const third = await api.request("session", "", {});
  assert.equal(third.status, 429);
  assert.equal(third.headers.get("set-cookie"), null);
});
test("unrecognized metric names consistently select lifetime biomass", async (t) => {
  const api = await serve();
  t.after(api.close);
  const { cookie } = await joinGame(api.request);
  for (const key of ["constructor", "toString", "unknown"]) {
    const res = await api.request("board?metric=" + key, cookie);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).metric, "harvest");
  }
});
test("oversized actions get a client error without changing the colony", async (t) => {
  const api = await serve();
  t.after(api.close);
  const { cookie } = await joinGame(api.request);
  const res = await api.request("action", cookie, {
    version: 0,
    type: "rename",
    name: "x".repeat(2100),
  });
  assert.equal(res.status, 413);
  assert.equal(
    (await (await api.request("session", cookie)).json()).version,
    0,
  );
});
test("an order from an old tab cannot spend another colony's matching revision", async (t) => {
  const api = await serve();
  t.after(api.close);
  const a = await joinGame(api.request),
    b = await joinGame(api.request);
  const order = {
    type: "buy",
    id: "drone",
    order: 1,
    version: 0,
    playerId: a.player.id,
  };
  const misplaced = await api.request("action", b.cookie, order);
  const saved = await (await api.request("session", b.cookie)).json();
  assert.equal(saved.colony.stock.drone, 0);
  assert.equal(saved.version, 0);
  assert.equal(misplaced.status, 409);
  assert.equal((await api.request("action", a.cookie, order)).status, 200);
});

test("a one-time code signs in a second browser without replacing either colony", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "devices-"));
  const file = join(dir, "test.sqlite");
  let api = await serve(file);
  t.after(() => {
    api.close();
    rmSync(dir, { recursive: true });
  });
  const a = await joinGame(api.request);
  const b = await joinGame(api.request);
  const playerId = a.player.id;
  const issue = await api.request("devices/code", a.cookie, { playerId });
  assert.equal(issue.status, 200);
  assert.equal(issue.headers.get("cache-control"), "no-store");
  const { code } = await issue.json();
  assert.match(code, /^[0-9A-F]{4}(-[0-9A-F]{4}){2}$/);
  const body = {
    playerId: b.player.id,
    code: code.toLowerCase().replaceAll("-", " "),
  };
  const attempts = await Promise.all(
    [1, 2].map(() => api.request("devices/signin", b.cookie, body)),
  );
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 400]);
  const cookie = attempts.find((r) => r.ok)!.headers.get("set-cookie")!;
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);
  const link = cookie.split(";")[0];
  const both = b.cookie + "; " + link;
  api.close();
  api = await serve(file);
  const signedIn = await (await api.request("session", both)).json();
  assert.equal(signedIn.id, playerId);
  assert.equal(signedIn.linked, true);
  assert.equal(
    (await api.request("devices/signin", both, { playerId, code })).status,
    409,
  );
  assert.equal(
    (await api.request("devices/revoke", both, { playerId })).status,
    409,
  );
  const order = { type: "buy", id: "drone", order: 2, version: 0, playerId };
  const purchase = await (await api.request("action", both, order)).json();
  assert.equal(purchase.linked, true);
  assert.equal((await api.request("action", a.cookie, order)).status, 409);
  const original = await (await api.request("session", a.cookie)).json();
  assert.equal(original.colony.stock.drone, 2);
  assert.equal(original.linked, false);
  assert.equal(
    (await (await api.request("board", both)).json()).you.id,
    playerId,
  );
  const logout = await api.request("devices/signout", both, { playerId });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get("set-cookie")!, /Expires=Thu, 01 Jan 1970/);
  assert.equal((await api.request("session", link)).status, 401);
  assert.equal(
    (await (await api.request("session", both)).json()).id,
    b.player.id,
  );
  assert.equal(
    (await api.request("devices/signin", b.cookie, body)).status,
    400,
  );
});

test("codes expire, rotate and are revoked together with linked sessions", async (t) => {
  const api = await serve();
  t.after(api.close);
  const a = await joinGame(api.request),
    b = await joinGame(api.request);
  const playerId = a.player.id;
  const issue = async () =>
    (await (await api.request("devices/code", a.cookie, { playerId })).json())
      .code;
  const signin = (code: unknown) =>
    api.request("devices/signin", b.cookie, { playerId: b.player.id, code });
  assert.equal(
    (await api.request("devices/code", "", { playerId })).status,
    401,
  );
  assert.equal(
    (await api.request("devices/code", b.cookie, { playerId })).status,
    409,
  );
  assert.equal(
    (await api.request("devices/signout", a.cookie, { playerId })).status,
    409,
  );
  const first = await issue();
  const second = await issue();
  for (const invalid of [first, null, {}, "bad"]) {
    const rejected = await signin(invalid);
    assert.equal(rejected.status, 400);
    assert.equal(rejected.headers.get("set-cookie"), null);
  }
  assert.equal(
    (await api.request("devices/signin", a.cookie, { playerId, code: second }))
      .status,
    400,
  );
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 300000);
  assert.equal((await signin(second)).status, 400);
  const code = await issue();
  assert.equal(
    (await api.request("devices/signin", b.cookie, { playerId, code })).status,
    409,
  );
  const joined = await signin(code);
  const cookie = joined.headers.get("set-cookie")!.split(";")[0];
  assert.equal((await api.request("session", cookie)).status, 200);
  const pending = await issue();
  assert.equal(
    (await api.request("devices/revoke", a.cookie, { playerId })).status,
    200,
  );
  assert.equal((await api.request("session", cookie)).status, 401);
  assert.equal((await signin(pending)).status, 400);
  assert.equal((await api.request("session", a.cookie)).status, 200);
});

test("linked sessions expire on the server and sign-in attempts are limited", async (t) => {
  const api = await serve();
  t.after(api.close);
  const a = await joinGame(api.request),
    b = await joinGame(api.request);
  const { code } = await (
    await api.request("devices/code", a.cookie, { playerId: a.player.id })
  ).json();
  const signin = () =>
    api.request("devices/signin", b.cookie, { playerId: b.player.id, code });
  const result = await signin();
  const link = result.headers.get("set-cookie")!.split(";")[0];
  for (let i = 1; i < 10; i++) assert.equal((await signin()).status, 400);
  const rejected = await signin();
  assert.equal(rejected.status, 429);
  assert.equal(rejected.headers.get("set-cookie"), null);
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 365 * 86400000);
  assert.equal((await api.request("session", link)).status, 401);
  assert.equal((await api.request("session", a.cookie)).status, 200);
  assert.equal((await api.request("devices/code", a.cookie)).status, 409);
});

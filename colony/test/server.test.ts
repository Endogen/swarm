import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openServer } from "../server/app.ts";
async function serve(file = ":memory:") {
  const { app, db } = openServer(file);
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
  assert.equal(board.length, 2);
  assert.equal(board[0].id, a.player.id);
  assert.equal(board[0].stock.drone, 2);
  assert.ok(board[0].harvest > 0);
  assert.equal(board[1].name, "Orion");
  assert.equal(board[1].stock.drone, 0);
  assert.ok(!JSON.stringify(board).includes(a.cookie.split("=")[1]));
  assert.ok(!("log" in board[0]));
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
  assert.equal(board.length, 2);
  const result = await (await api.request("rank", a.cookie)).json();
  assert.deepEqual(result, {
    rank: board.findIndex((r: { id: string }) => r.id === a.player.id) + 1,
  });
});

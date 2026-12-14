// @vitest-environment jsdom
// jsdom does not implement the native dialog method.
HTMLDialogElement.prototype.showModal ??= function () {
  this.open = true;
};
import { expect, it, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  within,
  waitFor,
} from "@testing-library/react";
import { App } from "../src/App.tsx";
import { Board } from "../src/Board.tsx";
import { Workshop } from "../src/Colony.tsx";
import { buy, start } from "../game/model.ts";
import { rank, stats, type Metric } from "../game/rank.ts";
import type { Standing } from "../game/protocol.ts";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const { log: _a, ...mine } = start(0);
const { log: _b, ...theirs } = buy(start(0), "drone", 2);
const me: Standing = { id: "a", name: "Orion", ...mine };
const other: Standing = { id: "b", name: "Lyra", ...theirs };
// A stand-in for the server's paged board and player lookup.
function backend(players: Standing[], path: string) {
  if (path.startsWith("/api/player/"))
    return stats(players.find((p) => path.endsWith("/" + p.id))!);
  const params = new URL(path, "http://test").searchParams;
  const metric = (params.get("metric") || "harvest") as Metric;
  const q = (params.get("q") || "").toLowerCase();
  const rows = rank(players, metric).map((p, i) => ({ ...p, rank: i + 1 }));
  return {
    metric,
    total: rows.length,
    leader: rows[0],
    you: rows.find((r) => r.id === "a"),
    rows: rows.filter((r) => r.name.toLowerCase().includes(q)),
  };
}
it("compares server players, searches without renumbering and changes rankings", async () => {
  const fetch = vi.fn(async (path: string) =>
    Response.json(backend([me, other], path)),
  );
  vi.stubGlobal("fetch", fetch);
  render(<Board id="a" />);
  expect(await screen.findByText("#1")).toBeTruthy();
  press("Swarm size");
  expect(await screen.findByText("#2")).toBeTruthy();
  expect(fetch).toHaveBeenCalledWith(
    expect.stringContaining("metric=size"),
    expect.anything(),
  );
  press("Lyra");
  const detail = within(await screen.findByRole("dialog"));
  expect(await detail.findByText("Drone")).toBeTruthy();
  expect(detail.getAllByText("2").length).toBeGreaterThan(0);
  press("Close");
  const search = screen.getByLabelText("Find a player");
  fireEvent.change(search, { target: { value: "orio" } });
  await waitFor(() => expect(screen.queryByText("Lyra")).toBeNull());
  expect(
    within(screen.getByRole("row", { name: /Orion/ })).getByText("2"),
  ).toBeTruthy();
  fireEvent.change(search, { target: { value: "none" } });
  expect(await screen.findByText(/No players/)).toBeTruthy();
});
it("previews batch costs, upgrades and structures", () => {
  const action = vi.fn();
  const c = start(0);
  c.stock.meat = 1500;
  c.stock.drone = 10;
  render(<Workshop c={c} act={action} busy={false} />);
  expect(screen.getByText("Needs 90 more drones")).toBeTruthy();
  expect(screen.getByText("Ready in ~9h")).toBeTruthy();
  expect(screen.getByText("Next goal")).toBeTruthy();
  press("×10");
  press("Hatch 10 Drones");
  expect(action).toHaveBeenCalledWith({ type: "buy", id: "drone", order: 10 });
  press("Upgrades");
  press("Upgrade 1 Metabolism");
  expect(action).toHaveBeenCalledWith({
    type: "buy",
    id: "metabolism",
    order: 1,
  });
  press("Structures");
  press("Build 1 Hatchery");
  expect(action).toHaveBeenCalledWith({
    type: "buy",
    id: "hatchery",
    order: 1,
  });
});
it("plays from a server session through hatching, navigation and settings", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  let colony = start(0);
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    if (path.startsWith("/api/board"))
      return Response.json(backend([me], path));
    if (path === "/api/action") {
      const action = JSON.parse(String(init.body));
      if (action.type === "buy") colony = buy(colony, action.id, action.order);
    }
    return Response.json({
      id: "a",
      name: "Orion",
      colony,
      version: 0,
      rank: 1,
    });
  });
  render(<App />);
  await screen.findByText("Vesper Prime");
  press("Expand scenery");
  press("Collapse scenery");
  press("Max");
  press("Hatch 3 Drones");
  expect(await screen.findByText("Hatched 3 drones")).toBeTruthy();
  press("Evolution");
  expect(
    screen.getByRole("button", { name: "Ascend" }).hasAttribute("disabled"),
  ).toBe(true);
  press("Leaderboard");
  expect(await screen.findByText(/first colony/)).toBeTruthy();
  press("Settings");
  press("Save name");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
it("limits GPU instance counts and moves the flock between frames", async () => {
  const { flock } = await import("../src/flight.ts");
  const {
    fly,
    meshes: [bodies, wings],
  } = flock();
  fly(0, 4, 0);
  const first = bodies.instanceMatrix.array.slice();
  expect(bodies.count).toBe(8);
  fly(1, 4, 1e100);
  expect(bodies.count).toBe(90);
  expect(wings.count).toBe(180);
  expect(bodies.instanceMatrix.array).not.toEqual(first);
  expect(wings.instanceMatrix.array.every(Number.isFinite)).toBe(true);
});
it("still supports play when WebGL is unavailable and reports a stale action", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const get = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(null);
  vi.stubGlobal("fetch", async (path: string) => {
    if (path === "/api/action") return new Response(null, { status: 409 });
    return Response.json({
      id: "a",
      name: "Orion",
      colony: start(1),
      version: 1,
      rank: 1,
    });
  });
  render(<App />);
  await waitFor(() => expect(get).toHaveBeenCalled());
  press("Hatch 1 Drone");
  expect((await screen.findByRole("alert")).textContent).toContain(
    "another tab",
  );
  expect(screen.getByRole("heading", { name: "Drone 0" })).toBeTruthy();
  get.mockRestore();
});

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
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const me = { id: "a", name: "Orion", ...start(0) };
const other = { id: "b", name: "Lyra", ...buy(start(0), "drone", 2) };
it("compares server players, searches without renumbering and changes rankings", () => {
  render(<Board players={[me, other]} id="a" />);
  press("Swarm size");
  expect(screen.getByText("#2")).toBeTruthy();
  press("Lyra");
  const detail = within(screen.getByRole("dialog"));
  expect(detail.getByText("Drone")).toBeTruthy();
  expect(detail.getAllByText("2").length).toBeGreaterThan(0);
  press("Close");
  const search = screen.getByLabelText("Find a player");
  fireEvent.change(search, { target: { value: "orio" } });
  expect(screen.queryByText("Lyra")).toBeNull();
  expect(
    within(screen.getByRole("row", { name: /Orion/ })).getByText("2"),
  ).toBeTruthy();
  fireEvent.change(search, { target: { value: "none" } });
  expect(screen.getByText(/No players/)).toBeTruthy();
});
it("previews batch costs, upgrades and structures", () => {
  const action = vi.fn();
  const c = start(0);
  c.stock.meat = 1500;
  render(<Workshop c={c} act={action} busy={false} />);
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
    if (path === "/api/rank") return Response.json({ rank: 1 });
    if (path === "/api/board") return Response.json([me]);
    if (path === "/api/action") {
      const action = JSON.parse(String(init.body));
      if (action.type === "buy") colony = buy(colony, action.id, action.order);
    }
    return Response.json({ id: "a", name: "Orion", colony, version: 0 });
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
    if (path === "/api/rank") return Response.json({ rank: 1 });
    if (path === "/api/action") return new Response(null, { status: 409 });
    return Response.json({
      id: "a",
      name: "Orion",
      colony: start(1),
      version: 1,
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

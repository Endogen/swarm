// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { App } from "../src/App.tsx";
import { exportSave, saveKey } from "../game/local.ts";
import { setLanguage } from "../src/i18n.ts";

vi.mock("../src/edition.ts", () => ({ solo: true }));
const network = vi.fn();
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  vi.stubGlobal("fetch", network);
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  setLanguage("en");
  expect(network).not.toHaveBeenCalled();
});
it("plays solo across reloads without any server or leaderboard", async () => {
  vi.spyOn(Date, "now").mockReturnValue(1000);
  const view = render(<App />);
  await screen.findByText("Vesper Prime");
  expect(screen.queryByText("Leaderboard")).toBeNull();
  expect(screen.queryByText("Server rank")).toBeNull();
  expect(screen.getByText("Saved in this browser")).toBeTruthy();
  press("Max");
  press("Hatch 3 Drones");
  await screen.findByText("Hatched 3 drones");
  press("Settings");
  expect(screen.getByText(/Clearing site data/)).toBeTruthy();
  expect(screen.queryByText("Cross-device sign-in")).toBeNull();
  fireEvent.change(screen.getByLabelText("Player name"), {
    target: { value: "Vega" },
  });
  press("Save name");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  view.unmount();
  vi.mocked(Date.now).mockReturnValue(11000);
  setLanguage("de");
  const { container } = render(<App />);
  await screen.findByText("Vega");
  expect(screen.getByText("In diesem Browser gespeichert")).toBeTruthy();
  expect(container.querySelector(".resource.meat strong")?.textContent).toBe(
    "35",
  );
  expect(screen.getByText("Gesamtbiomasse")).toBeTruthy();
  press("Evolution");
  expect(screen.getByText("Gründe eine neue Kolonie")).toBeTruthy();
});
it("preserves a broken save and explains why play cannot start", async () => {
  localStorage.setItem(saveKey, "broken");
  render(<App />);
  await screen.findByText(/could not be read/);
  expect(localStorage.getItem(saveKey)).toBe("broken");
});
it("warns when browser storage is blocked", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("blocked", "SecurityError");
  });
  render(<App />);
  await screen.findByText(/Enable browser storage/);
  expect(screen.queryByText("Saved in this browser")).toBeNull();
});
it("does not apply an order that cannot be saved", async () => {
  render(<App />);
  await screen.findByText("Vesper Prime");
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  press("Hatch 1 Drone");
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Could not save",
  );
  expect(screen.getByRole("heading", { name: "Drone 0" })).toBeTruthy();
});
it("updates the colony on a save in another tab and rejects a stale purchase", async () => {
  render(<App />);
  await screen.findByText("Vesper Prime");
  const original = JSON.parse(localStorage.getItem(saveKey)!);
  const updated = { ...original, version: 1, name: "Polaris" };
  localStorage.setItem(saveKey, JSON.stringify(updated));
  press("Hatch 1 Drone");
  await screen.findByText("Polaris");
  expect(screen.getByRole("alert").textContent).toContain("another tab");
  expect(localStorage.getItem(saveKey)).toBe(JSON.stringify(updated));
  localStorage.setItem(
    saveKey,
    JSON.stringify({ ...updated, name: "Vega", version: 2 }),
  );
  fireEvent(window, new StorageEvent("storage", { key: saveKey }));
  await screen.findByText("Vega");
  localStorage.clear();
  fireEvent(window, new StorageEvent("storage", { key: null }));
  await screen.findByText("Nova");
});
it("keeps local preferences separate from other sites on the same Pages domain", async () => {
  localStorage.setItem("guide", JSON.stringify({ off: true, done: [] }));
  render(<App />);
  await screen.findByText("Vesper Prime");
  expect(screen.queryByRole("note")).toBeTruthy();
  press("Settings");
  fireEvent.click(screen.getByLabelText("Beginner hints"));
  expect(localStorage.getItem("guide")).toBe(
    JSON.stringify({ off: true, done: [] }),
  );
  expect(screen.queryByRole("note")).toBeNull();
});
it("shows local production and keeps a name validation error in the dialog", async () => {
  render(<App />);
  await screen.findByText("Vesper Prime");
  press("Max");
  press("Hatch 3 Drones");
  await screen.findByText("Hatched 3 drones");
  await waitFor(() =>
    expect(
      document.querySelector(".resource.meat strong")?.textContent,
    ).not.toBe("5"),
  );
  press("Settings");
  fireEvent.change(screen.getByLabelText("Player name"), {
    target: { value: "!!!" },
  });
  press("Save name");
  expect((await screen.findByRole("alert")).textContent).toContain("letters");
  expect(screen.getByRole("dialog")).toBeTruthy();
});
it("waits for the local save lock before confirming a purchase", async () => {
  render(<App />);
  await screen.findByText("Vesper Prime");
  let release!: () => void;
  const waiting = new Promise<void>((done) => {
    release = done;
  });
  const request = vi.fn(async (_key: string, task: () => unknown) => {
    await waiting;
    return task();
  });
  vi.stubGlobal("navigator", { locks: { request } });
  press("Hatch 1 Drone");
  expect(screen.queryByText("Saving…")).toBeTruthy();
  expect(screen.queryByText("Hatched 1 drone")).toBeNull();
  release();
  await screen.findByText("Hatched 1 drone");
  expect(screen.getByText("Saved in this browser")).toBeTruthy();
});
it("distinguishes browser failures from a damaged save", async () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw Error("storage denied");
  });
  render(<App />);
  await screen.findByText(/Enable browser storage/);
});
function chooseFile(contents: string) {
  const file = new File([contents], "swarm.json", { type: "application/json" });
  fireEvent.change(screen.getByLabelText("Save file"), {
    target: { files: [file] },
  });
}
it("downloads a backup and previews it before replacing a different local colony", async () => {
  let download = "";
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    expect(this.download).toMatch(
      /^swarm-Vega-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.json$/,
    );
    download = decodeURIComponent(this.href.split(",")[1]);
  });
  const first = render(<App />);
  await screen.findByText("Vesper Prime");
  press("Hatch 1 Drone");
  await screen.findByText("Hatched 1 drone");
  press("Settings");
  fireEvent.change(screen.getByLabelText("Player name"), {
    target: { value: "Vega" },
  });
  press("Save name");
  await screen.findByText("Vega");
  press("Settings");
  press("Export save");
  first.unmount();
  localStorage.clear();
  const second = render(<App />);
  await screen.findByText("Vesper Prime");
  press("Settings");
  const original = localStorage.getItem(saveKey);
  chooseFile(download);
  expect(screen.getByText("Import save").hasAttribute("disabled")).toBe(true);
  await screen.findByText(/Vega/);
  expect(localStorage.getItem(saveKey)).toBe(original);
  press("Cancel");
  expect(screen.queryByText("Replace save")).toBeNull();
  expect(localStorage.getItem(saveKey)).toBe(original);
  chooseFile(download);
  await screen.findByText("Replace save");
  press("Replace save");
  await screen.findByText("Hatched 1 drone");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("Vega")).toBeTruthy();
  second.unmount();
  render(<App />);
  await screen.findByText("Hatched 1 drone");
  expect(screen.getByText("Vega")).toBeTruthy();
});
it("keeps the original save after invalid and oversized files", async () => {
  render(<App />);
  await screen.findByText("Vesper Prime");
  press("Settings");
  const original = localStorage.getItem(saveKey);
  press("Import save");
  fireEvent.change(screen.getByLabelText("Save file"), {
    target: { files: [] },
  });
  expect(screen.queryByRole("alert")).toBeNull();
  const valid = exportSave(JSON.parse(original!), Date.now());
  for (const raw of ["{}", valid.padEnd(65537)]) {
    chooseFile(raw);
    expect((await screen.findByRole("alert")).textContent).toContain(
      "valid Swarm",
    );
    expect(screen.queryByText("Replace save")).toBeNull();
    expect(localStorage.getItem(saveKey)).toBe(original);
  }
  fireEvent.change(screen.getByLabelText("Language"), {
    target: { value: "de" },
  });
  expect(
    screen.getByRole("button", { name: "Spielstand exportieren" }),
  ).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toContain("Spielstand");
});
it("retains a backup preview on write failure and discards it when another tab saves", async () => {
  render(<App />);
  await screen.findByText("Vesper Prime");
  press("Settings");
  const original = localStorage.getItem(saveKey)!;
  const player = JSON.parse(original);
  chooseFile(
    exportSave({ ...player, name: "Orion" }, Date.now()).padEnd(65536),
  );
  await screen.findByText("Orion");
  const write = vi
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
  press("Replace save");
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Could not save",
  );
  expect(localStorage.getItem(saveKey)).toBe(original);
  expect(screen.getByText("Replace save")).toBeTruthy();
  write.mockRestore();
  localStorage.setItem(saveKey, JSON.stringify({ ...player, version: 1 }));
  fireEvent(window, new StorageEvent("storage", { key: saveKey }));
  await screen.findByText("Import save");
  expect(screen.queryByText("Replace save")).toBeNull();
});
it("requires confirmation to reset, preserves preferences and returns to a new colony", async () => {
  const view = render(<App />);
  await screen.findByText("Vesper Prime");
  press("Hatch 1 Drone");
  await screen.findByText("Hatched 1 drone");
  press("Evolution");
  press("Settings");
  fireEvent.click(screen.getByLabelText("Beginner hints"));
  const original = localStorage.getItem(saveKey);
  expect(screen.queryByText("Delete and restart")).toBeNull();
  press("Reset save");
  expect(screen.getByText(/permanently delete/i).textContent).toContain("Nova");
  expect(document.activeElement).toBe(screen.getByText("Cancel"));
  expect(localStorage.getItem(saveKey)).toBe(original);
  press("Cancel");
  expect(screen.queryByText("Delete and restart")).toBeNull();
  expect(localStorage.getItem(saveKey)).toBe(original);
  press("Reset save");
  press("Close");
  expect(localStorage.getItem(saveKey)).toBe(original);
  press("Settings");
  press("Reset save");
  press("Delete and restart");
  await screen.findByRole("heading", { name: "Drone 0" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByText("Hatched 1 drone")).toBeNull();
  view.unmount();
  render(<App />);
  await screen.findByRole("heading", { name: "Drone 0" });
  press("Settings");
  expect(
    screen.getByLabelText<HTMLInputElement>("Beginner hints").checked,
  ).toBe(false);
});
it("withdraws a pending reset if another tab updates the save", async () => {
  setLanguage("de");
  render(<App />);
  await screen.findByText("Vesper Prime");
  press("Einstellungen");
  press("Spielstand zurücksetzen");
  expect(screen.getByText("Löschen und neu starten")).toBeTruthy();
  const updated = JSON.stringify({
    ...JSON.parse(localStorage.getItem(saveKey)!),
    version: 1,
  });
  localStorage.setItem(saveKey, updated);
  fireEvent(window, new StorageEvent("storage", { key: saveKey }));
  await screen.findByText("Spielstand zurücksetzen");
  expect(screen.queryByText("Löschen und neu starten")).toBeNull();
  expect(localStorage.getItem(saveKey)).toBe(updated);
});
it("keeps the existing game and settings open if reset fails", async () => {
  render(<App />);
  await screen.findByText("Vesper Prime");
  press("Settings");
  const original = localStorage.getItem(saveKey);
  press("Reset save");
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  press("Delete and restart");
  expect((await screen.findByRole("alert")).textContent).toContain(
    "Could not save",
  );
  expect(localStorage.getItem(saveKey)).toBe(original);
  expect(screen.getByText("Cancel")).toBeTruthy();
});

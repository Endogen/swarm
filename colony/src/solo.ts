import { useEffect, useState } from "react";
import {
  openSave,
  saveAction,
  saveKey,
  type Backup,
  type LocalAction,
} from "../game/local.ts";
import { advance } from "../game/model.ts";
import type { Player } from "../game/protocol.ts";
import { errorKey, t } from "./i18n.ts";
import type { Key } from "./locales/en.ts";

// Serialize the read, revision check and write across tabs on Pages.
async function locked(operation: () => Player) {
  return navigator.locks
    ? navigator.locks.request(saveKey, operation)
    : operation();
}

function useLocalPlayer() {
  const [player, setPlayer] = useState<Player>();
  const [problem, setProblem] = useState<Key>();
  async function load() {
    try {
      const current = await locked(() => openSave(localStorage, Date.now()));
      setPlayer(current);
      setProblem(undefined);
    } catch (e) {
      setProblem(
        e instanceof Error && e.message === "corrupt"
          ? "solo.corrupt"
          : "solo.unavailable",
      );
    }
  }
  useEffect(() => {
    void load();
    function changed(event: StorageEvent) {
      if (event.key === saveKey || event.key === null) void load();
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);
  return { player: problem ? undefined : player, setPlayer, load, problem };
}

function useProduction(player?: Player) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => {
      if (!document.hidden) setNow(Date.now());
    };
    const timer = setInterval(update, 250);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return player && advance(player.colony, now);
}

function actionError(e: unknown): Key {
  if (e instanceof Error && e.message === "stale") return "error.stale";
  const key = e instanceof Error ? errorKey(e.message) : "error.invalid";
  return key === "error.invalid" ? "solo.writeError" : key;
}

export function useSolo() {
  const { player, setPlayer, load, problem } = useLocalPlayer();
  const colony = useProduction(player);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key>();
  const clear = () => setError(undefined);
  async function send(action: LocalAction) {
    if (!player) return false;
    setBusy(true);
    clear();
    try {
      setPlayer(
        await locked(() =>
          saveAction(localStorage, player, action, Date.now()),
        ),
      );
      return true;
    } catch (e) {
      setError(actionError(e));
      await load();
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {
    player,
    colony,
    send,
    restore: (backup: Backup) => send({ type: "restore", backup }),
    reset: () => send({ type: "reset" }),
    busy,
    problem,
    clear,
    rank: 0,
    offline: false,
    error: error ? t(error) : "",
  };
}

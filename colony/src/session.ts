import { useEffect, useRef, useState } from "react";
import { advance } from "../game/model.ts";
import type { Action, Player, Standing } from "../game/protocol.ts";

async function request(path: string, body?: object) {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 400) throw Error((await response.json()).error);
  if (response.status === 409)
    throw Error("Colony updated in another tab. Please retry.");
  if (!response.ok) throw Error("Connection interrupted. Reconnecting…");
  return response.json();
}
export function useSession() {
  const [snapshot, setSnapshot] = useState<{
    player: Player;
    received: number;
  }>();
  const [board, setBoard] = useState<Standing[]>([]);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  const revision = useRef(-1);
  function accept(player: Player) {
    if (player.version < revision.current) return;
    revision.current = player.version;
    setSnapshot({ player, received: performance.now() });
  }
  async function refresh() {
    try {
      accept(await request("session", {}));
      setBoard(await request("board"));
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }
  useEffect(() => {
    void refresh();
    const poll = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 5000);
    const update = setInterval(() => {
      if (!document.hidden) tick((x) => x + 1);
    }, 250);
    const wake = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(poll);
      clearInterval(update);
      document.removeEventListener("visibilitychange", wake);
    };
  }, []);
  async function send(action: Action) {
    setBusy(true);
    setError("");
    try {
      accept(await request("action", { ...action, version: revision.current }));
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
      void refresh();
      return false;
    } finally {
      setBusy(false);
    }
  }
  const base = snapshot?.player.colony;
  const colony =
    base && snapshot
      ? advance(base, base.at + performance.now() - snapshot.received)
      : undefined;
  return {
    player: snapshot?.player,
    board,
    colony,
    send,
    error,
    offline,
    busy,
    clear: () => setError(""),
  };
}

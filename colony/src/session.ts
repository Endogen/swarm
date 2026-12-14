import { useEffect, useRef, useState } from "react";
import { advance } from "../game/model.ts";
import type { Action, Player, Session } from "../game/protocol.ts";
import { t, translateError } from "./i18n.ts";

export async function request(path: string, body?: object) {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 400)
    throw Error(translateError((await response.json()).error));
  if (response.status === 409) throw Error(t("error.stale"));
  if (!response.ok) throw Error(t("error.connection"));
  return response.json();
}
export function useSession(showBoard: boolean) {
  const [rank, setRank] = useState(0);
  const pending = useRef(false);
  const [snapshot, setSnapshot] = useState<{
    player: Player;
    received: number;
  }>();
  const [offline, setOffline] = useState(false);

  const [, tick] = useState(0);
  const revision = useRef(-1);
  function accept(player: Session) {
    if (player.version < revision.current) return;
    if (player.rank) setRank(player.rank);
    revision.current = player.version;
    setSnapshot({ player, received: performance.now() });
  }
  async function refresh() {
    if (pending.current) return;
    pending.current = true;
    try {
      // One request per poll: the session response carries the server rank.
      accept(await request("session", revision.current < 0 ? {} : undefined));
      setOffline(false);
    } catch {
      setOffline(true);
    } finally {
      pending.current = false;
    }
  }
  usePolling(showBoard, refresh, tick);
  const { send, busy, error, clear } = useOrders(revision, accept, refresh);
  const colony = snapshot && project(snapshot.player, snapshot.received);
  return {
    player: snapshot?.player,
    rank,
    colony,
    send,
    error,
    offline,
    busy,
    clear,
  };
}

function usePolling(
  showBoard: boolean,
  refresh: () => Promise<void>,
  tick: React.Dispatch<React.SetStateAction<number>>,
) {
  useEffect(() => {
    void refresh();

    const update = setInterval(() => {
      if (!document.hidden && !showBoard) tick((x) => x + 1);
    }, 250);
    const wake = () => {
      if (!document.hidden) void refresh();
    };
    const poll = setInterval(wake, 5000);
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(poll);
      clearInterval(update);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [showBoard]);
}
function useOrders(
  revision: React.RefObject<number>,
  accept: (p: Session) => void,
  refresh: () => Promise<void>,
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send(action: Action) {
    setBusy(true);
    setError("");
    try {
      accept(await request("action", { ...action, version: revision.current }));
      return true;
    } catch (e) {
      setError(String(e).replace(/^Error: /, ""));
      void refresh();
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { send, busy, error, clear: () => setError("") };
}

function project({ colony }: Player, received: number) {
  return advance(colony, colony.at + performance.now() - received);
}

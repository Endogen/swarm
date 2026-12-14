import { useEffect, useRef, useState } from "react";
import { advance } from "../game/model.ts";
import type { Action, Player, Session } from "../game/protocol.ts";
import { t, errorKey } from "./i18n.ts";
import type { Key } from "./locales/en.ts";

class RequestError extends Error {
  key: Key;
  constructor(key: Key) {
    super(key);
    this.key = key;
  }
}

export async function request(path: string, body?: object) {
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 400)
    throw new RequestError(errorKey((await response.json()).error));
  if (response.status === 401) throw new RequestError("error.session");
  if (response.status === 429) {
    const json = response.headers
      .get("content-type")
      ?.includes("application/json");
    throw new RequestError(
      json && path === "session" && body ? "error.signup" : "error.limit",
    );
  }
  if (response.status === 409) throw new RequestError("error.stale");
  if (!response.ok) throw new RequestError("error.connection");
  return response.json();
}
export function useSession(showBoard: boolean) {
  const [rank, setRank] = useState(0);
  const pending = useRef(false);
  const [snapshot, setSnapshot] = useState<{
    player: Player;
    received: number;
  }>();
  const [problem, setProblem] = useState<Key>();

  const [, tick] = useState(0);
  const latest = useRef<Session | undefined>(undefined);
  function accept(player: Session) {
    const previous = latest.current;
    if (previous && previous.id !== player.id)
      throw new RequestError("error.session");
    if (previous && player.version < previous.version) return;
    if (player.rank) setRank(player.rank);
    latest.current = player;
    setSnapshot({ player, received: performance.now() });
  }
  async function refresh() {
    if (pending.current) return;
    pending.current = true;
    try {
      // One request per poll: the session response carries the server rank.
      accept(await request("session", latest.current ? undefined : {}));
      setProblem(undefined);
    } catch (e) {
      setProblem(e instanceof RequestError ? e.key : "loading.offline");
    } finally {
      pending.current = false;
    }
  }
  usePolling(showBoard, refresh, tick);
  const { send, busy, error, clear } = useOrders(
    snapshot?.player,
    accept,
    refresh,
  );
  const colony = snapshot && project(snapshot.player, snapshot.received);
  return {
    player: snapshot?.player,
    rank,
    colony,
    send,
    error,
    problem,
    offline: !!problem,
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
  player: Player | undefined,
  accept: (p: Session) => void,
  refresh: () => Promise<void>,
) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key>();
  async function send(action: Action) {
    if (!player) return false;
    setBusy(true);
    setError(undefined);
    try {
      accept(
        await request("action", {
          ...action,
          playerId: player.id,
          version: player.version,
        }),
      );
      return true;
    } catch (e) {
      setError(e instanceof RequestError ? e.key : "error.connection");
      void refresh();
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {
    send,
    busy,
    error: error ? t(error) : "",
    clear: () => setError(undefined),
  };
}

function project({ colony }: Player, received: number) {
  return advance(colony, colony.at + performance.now() - received);
}

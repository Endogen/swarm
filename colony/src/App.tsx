import { useEffect, useState } from "react";

import { IconAlienFilled, IconHexagons } from "@tabler/icons-react";
import {
  ChevronDown,
  Settings2,
  Dna,
  Trophy,
  Volume2,
  VolumeX,
  ArrowUpRight,
  Check,
  Lock,
  Orbit,
} from "lucide-react";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import { useSession } from "./session.ts";
import { useGuide, type Guide } from "./guide.ts";
import { Overview, Workshop, Resources, type Controls } from "./Colony.tsx";
import { ascensionCost } from "../game/model.ts";
import type { Standing, Action } from "../game/protocol.ts";
import { size, format } from "../game/rank.ts";
import { Board } from "./Board.tsx";
import { Art, Modal } from "./common.tsx";
import "./style.css";

let sound: AudioContext | undefined;
function chime() {
  sound ??= new AudioContext();
  const osc = sound.createOscillator(),
    gain = sound.createGain(),
    now = sound.currentTime;
  osc.frequency.setValueAtTime(420, now);
  osc.frequency.exponentialRampToValueAtTime(850, now + 0.12);
  gain.gain.setValueAtTime(0.045, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
  osc.connect(gain).connect(sound.destination);
  osc.start();
  osc.stop(now + 0.33);
}
function preference(key: string, fallback: boolean) {
  return localStorage.getItem(key) === null
    ? fallback
    : localStorage.getItem(key) === "true";
}
function useSetting(key: string, fallback: boolean) {
  const [value, set] = useState(() => preference(key, fallback));
  return [
    value,
    () => {
      localStorage.setItem(key, String(!value));
      set(!value);
    },
  ] as const;
}
const tabs = { Colony: IconHexagons, Evolution: Dna, Leaderboard: Trophy };
type Page = keyof typeof tabs;
function Evolution({ c, act, busy }: Controls) {
  const [confirm, set] = useState(false);
  const ready = c.stock.energy >= ascensionCost && c.ascensions < 100;
  return (
    <div className="evolution">
      <h1>Evolution</h1>
      <Resources c={c} />
      <section className="panel">
        <Art id="adaptation" />
        <div>
          <div className="eyebrow">
            <Orbit />
            Ascension {c.ascensions}
          </div>
          <h2>Seed a new colony</h2>
          <p>
            Double production across your swarm forever. Ascending resets
            resources, units, structures and upgrades. You keep your name,
            lifetime biomass and ascension bonuses.
          </p>
          <strong>Current multiplier ×{format(2 ** c.ascensions)}</strong>
          <progress value={c.stock.energy} max={ascensionCost} />
          <p>
            {format(c.stock.energy, 2)} / {format(ascensionCost)} energy
          </p>
          <button
            className="primary"
            disabled={!ready || busy}
            onClick={() => set(true)}
          >
            {ready ? <ArrowUpRight /> : <Lock />} Ascend
          </button>
        </div>
      </section>
      <section className="panel">
        <Art id="nexus" />
        <div>
          <h2>Generate energy</h2>
          <p>
            Hatch swarmlings to gain territory. Build a nexus in Structures for
            1,000 biomass and 1 territory. Each nexus produces energy while you
            play or are away.
          </p>
        </div>
      </section>
      {confirm && (
        <Modal title="Ascend now?" close={() => set(false)}>
          <p>
            Your colony will reset immediately. Your production bonus will
            increase to ×{format(2 ** (c.ascensions + 1))}.
          </p>
          <button
            className="primary"
            onClick={() => {
              act({ type: "ascend" });
              set(false);
            }}
          >
            Reset and ascend
          </button>
        </Modal>
      )}
    </div>
  );
}
function Header({
  page,
  go,
  audio,
  toggleAudio,
  open,
  player,
  hinted,
}: {
  page: Page;
  go: (page: Page) => void;
  audio: boolean;
  toggleAudio: () => void;
  open: (value: boolean) => void;
  player: { name: string };
  hinted?: Page;
}) {
  return (
    <header>
      <div className="wrap">
        <button className="brand" onClick={() => go("Colony")}>
          <IconAlienFilled />
          SWARM
        </button>
        <nav>
          {(Object.keys(tabs) as Page[]).map((key) => {
            const Icon = tabs[key];
            return (
              <button
                key={key}
                aria-current={page === key ? "page" : undefined}
                onClick={() => go(key)}
              >
                <Icon />
                {key}
                {hinted === key && page !== key && (
                  <span className="dot" aria-label="Has a hint" />
                )}
              </button>
            );
          })}
        </nav>
        <div className="actions">
          <button
            className="icon"
            aria-label="Sound"
            aria-pressed={audio}
            onClick={() => {
              if (!audio) chime();
              toggleAudio();
            }}
          >
            {audio ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            className="icon"
            aria-label="Settings"
            onClick={() => open(true)}
          >
            <Settings2 />
          </button>
          <button
            className="profile"
            aria-label="Edit profile"
            onClick={() => open(true)}
          >
            <Art id="drone" />
            <span>{player.name}</span>
            <ChevronDown />
          </button>
        </div>
      </div>
    </header>
  );
}
function Alerts({
  offline,
  error,
  clear,
}: {
  offline: boolean;
  error: string;
  clear: () => void;
}) {
  return (
    <>
      {offline && (
        <div role="alert">
          Disconnected. Purchases paused until the server reconnects.
        </div>
      )}
      {error && (
        <button role="alert" onClick={clear}>
          {error} · Dismiss
        </button>
      )}
    </>
  );
}
function Status({ offline, busy }: { offline: boolean; busy: boolean }) {
  return (
    <footer>
      <span>
        <Check />{" "}
        {offline ? "Reconnecting" : busy ? "Saving…" : "Saved on server"}
      </span>
      <a href="https://github.com/Endogen/swarm">Swarm Simulator · GPLv3</a>
    </footer>
  );
}
function Content({
  page,
  me,
  controls,
  motion,
  rank,
  go,
  guide,
}: {
  page: Page;
  me: Standing;
  controls: Controls;
  motion: boolean;
  rank: number;
  go: (page: Page) => void;
  guide: Guide;
}) {
  const { c } = controls;
  return (
    <>
      {page === "Colony" && (
        <>
          <Overview
            c={c}
            population={size(me)}
            motion={motion}
            rank={rank}
            showBoard={() => go("Leaderboard")}
          />
          <Workshop
            {...controls}
            guide={guide}
            openEvolution={() => go("Evolution")}
          />
        </>
      )}
      {page === "Evolution" && <Evolution {...controls} />}
      {page === "Leaderboard" && <Board id={me.id} />}
    </>
  );
}
export function App() {
  const [page, go] = useState<Page>("Colony");
  const {
    player,
    colony: c,
    send,
    busy,
    error,
    offline,
    clear,
    rank,
  } = useSession(page === "Leaderboard");
  const guide = useGuide(c);
  // Seeing the Evolution page teaches what ascension is.
  useEffect(() => {
    if (page === "Evolution") guide.complete("evolution");
  }, [page]);
  const [modal, open] = useState(false);
  const [audio, toggleAudio] = useSetting("audio", false);
  const [motion, toggleMotion] = useSetting(
    "motion",
    !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  function close() {
    open(false);
    clear();
  }
  const act = createAction(send, close, audio);
  if (!player || !c)
    return (
      <div className="loading">
        <IconAlienFilled />
        {offline ? "Server unavailable. Retrying…" : "Connecting to colony…"}
      </div>
    );
  const me: Standing = { ...c, id: player.id, name: player.name };
  const controls = { c, busy: busy || offline, act };
  return (
    <div className={motion ? "" : "still"}>
      <Header
        {...{ page, go, audio, toggleAudio, open, player }}
        hinted={guide.lesson?.target === "Evolution" ? "Evolution" : undefined}
      />
      <main className="wrap">
        <Alerts offline={offline} error={modal ? "" : error} clear={clear} />
        <Content {...{ page, me, controls, motion, rank, go, guide }} />
        <Status offline={offline} busy={busy} />
      </main>
      {modal && (
        <Modal title="Colony settings" close={close}>
          <form
            className="rename"
            onSubmit={(e) => {
              e.preventDefault();
              void act({
                type: "rename",
                name: String(new FormData(e.currentTarget).get("name")),
              });
            }}
          >
            <label htmlFor="player-name">Player name</label>
            <div>
              <input
                id="player-name"
                name="name"
                required
                minLength={2}
                maxLength={20}
                defaultValue={player.name}
              />
              <button
                type="submit"
                className="primary"
                disabled={controls.busy}
              >
                Save name
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
            <p>
              Your name and colony stats are visible to everyone on this server.
              Your save is linked to this browser’s cookie. Clearing it loses
              access.
            </p>
          </form>
          <h3 className="preferences">Preferences · apply immediately</h3>
          <label className="setting">
            Sound effects
            <input type="checkbox" checked={audio} onChange={toggleAudio} />
          </label>
          <label className="setting">
            Animations
            <input type="checkbox" checked={motion} onChange={toggleMotion} />
          </label>
          <label className="setting">
            Beginner hints
            <input
              type="checkbox"
              checked={guide.enabled}
              onChange={guide.toggle}
            />
          </label>
        </Modal>
      )}
    </div>
  );
}

function createAction(
  send: (a: Action) => Promise<boolean>,
  close: () => void,
  audio: boolean,
) {
  return async function act(a: Action) {
    if (await send(a)) {
      if (a.type === "rename") close();
      if (audio) chime();
    }
  };
}

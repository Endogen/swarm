import { useEffect, useRef, useState } from "react";
import {
  Award,
  X,
  Check,
  ChevronRight,
  Clock3,
  Lock,
  Pause,
  Play,
} from "lucide-react";
import {
  complete,
  durations,
  meetsRate,
  minimumRate,
  earnedTitle,
  isProject,
  progress,
  projects,
  share,
  threshold,
  titles,
  type Project,
  type Title,
} from "../game/projects.ts";
import type { Colony } from "../game/model.ts";
import { biomassRate } from "../game/records.ts";
import { format } from "../game/rank.ts";
import { Art } from "./common.tsx";
import type { Controls } from "./Colony.tsx";
import { solo } from "./edition.ts";
import { Emblem, worldName } from "./Rewards.tsx";
import { t } from "./i18n.ts";

type Card = Controls & { id: Project };
const percent = share * 100;
function remaining(c: Colony, id: Project) {
  const seconds = Math.ceil((durations[id] - progress(c, id)) / 1000);
  return [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export function ProjectStatus({ c, open }: { c: Colony; open: () => void }) {
  const id = c.projects?.active;
  if (!id) return null;
  const name = t(`project.${id}`);
  return (
    <button className="projectStatus panel" aria-label={name} onClick={open}>
      <span>{name}</span>
      <progress aria-label={name} value={progress(c, id)} max={durations[id]} />
      <span>
        {meetsRate(c, id)
          ? t("project.funding", { percent })
          : t("project.needs", { rate: format(minimumRate[id]) })}{" "}
        · {remaining(c, id)}
      </span>
      <ChevronRight />
    </button>
  );
}
function Reward({ id, c, act, busy }: Card) {
  if (id === "orbit")
    return (
      <button
        className="secondary"
        disabled={busy}
        onClick={() => act({ type: "emblem", enabled: !c.emblem })}
      >
        {t(c.emblem ? "reward.hide" : "reward.show")}
      </button>
    );
  const equipped = c.world === id;
  return (
    <button
      className="secondary"
      disabled={busy}
      onClick={() => act({ type: "world", id: equipped ? null : id })}
    >
      {equipped
        ? t("reward.restore")
        : t("reward.apply", { name: worldName(id) })}
    </button>
  );
}
function Funding({ id, c, act, busy }: Card) {
  const active = c.projects?.active;
  const running = active === id;
  const action = running
    ? "pause"
    : active
      ? "switch"
      : progress(c, id)
        ? "resume"
        : "start";
  return (
    <button
      className={running ? "secondary" : "primary"}
      disabled={busy || (!running && !meetsRate(c, id))}
      onClick={() => act({ type: "project", id: running ? null : id })}
      aria-label={t(`project.${action}`, { name: t(`project.${id}`) })}
    >
      {running ? <Pause /> : <Play />}
      {t(`button.${action}`)}
    </button>
  );
}
function fundingStatus(c: Colony, id: Project, active: boolean) {
  if (!meetsRate(c, id)) return t(active ? "project.waiting" : "project.low");
  if (active) return t("project.active");
  return t(progress(c, id) ? "project.paused" : "project.ready");
}
function ProjectTime({
  c,
  id,
  active,
}: {
  c: Colony;
  id: Project;
  active: boolean;
}) {
  const name = t(`project.${id}`);
  return (
    <>
      <div className="projectTime">
        <span>{fundingStatus(c, id, active)}</span>
        <time>{remaining(c, id)}</time>
      </div>
      <progress aria-label={name} value={progress(c, id)} max={durations[id]} />
    </>
  );
}
function ProjectCard(props: Card) {
  const { id, c } = props;
  const done = complete(c, id),
    locked = c.harvest < threshold,
    active = c.projects?.active === id;
  const name = t(`project.${id}`);
  const duration =
    durations[id] < 3600000
      ? t("time.m", { n: durations[id] / 60000 })
      : t("time.h", { n: durations[id] / 3600000 });
  return (
    <article className="panel projectCard" data-active={active}>
      <div className="projectScene" data-world={id}>
        {id === "orbit" && <Emblem />}
        <span>
          {done ? (
            <>
              <Check />
              {t("project.done")}
            </>
          ) : (
            <>
              <Clock3 />
              {duration}
            </>
          )}
        </span>
        <h2>{name}</h2>
      </div>
      <div className="projectBody">
        <p>{t(`reward.${id}`)}</p>
        <p>
          <Award />
          {t(`title.${id}`)}
        </p>
        {!done && (
          <div className="rateRequirement" data-met={meetsRate(c, id)}>
            {meetsRate(c, id) ? <Check /> : <Lock />}
            {t("project.minimum", { rate: format(minimumRate[id]) })}
          </div>
        )}
        {!locked && (
          <div className="projectControls">
            {done ? (
              <Reward {...props} />
            ) : (
              <>
                <ProjectTime c={c} id={id} active={active} />
                <Funding {...props} />
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

const art = {
  pioneer: "drone",
  royal: "queen",
  explorer: "territory",
  reborn: "adaptation",
  architect: "pantheon",
  eternal: "overmind6",
  titan: "meat",
  hive: "hive",
  stellar: "nexus",
  galactic: "goddess",
};
function Achievement({ c, act, busy, id }: Controls & { id: Title }) {
  const earned = earnedTitle(c, id),
    equipped = c.title === id;
  const name = t(`title.${id}`);
  return (
    <article
      className="achievement panel"
      data-earned={earned}
      data-active={equipped}
    >
      {id === "orbit" ? <Emblem /> : <Art id={art[id]} />}
      <div>
        <h3>{name}</h3>
        <p>
          {isProject(id)
            ? t("goal.project", { name: t(`project.${id}`) })
            : t(`goal.${id}`, { n: format(threshold) })}
        </p>
      </div>
      {earned ? (
        <button
          className="secondary"
          disabled={busy}
          aria-label={t(equipped ? "achievement.remove" : "achievement.equip", {
            name,
          })}
          onClick={() => act({ type: "title", id: equipped ? null : id })}
        >
          {equipped && <Check />}
          {t(equipped ? "button.remove" : "button.equip")}
        </button>
      ) : (
        <Lock aria-label={t("project.locked")} />
      )}
    </article>
  );
}
export function CollectionLink({ c, open }: { c: Colony; open: () => void }) {
  return (
    <button
      className="collectionLink"
      aria-label={t("achievement.label")}
      onClick={open}
    >
      <Award />
      {t("achievement.label")}{" "}
      <span>
        {titles.filter((id) => earnedTitle(c, id)).length} / {titles.length}
      </span>
      <ChevronRight />
    </button>
  );
}

export function Projects({
  collection,
  go,
  ...controls
}: Controls & {
  collection: boolean;
  go: (page: "Projects" | "Achievements") => void;
}) {
  const { c } = controls;
  return (
    <section className="projects">
      <div className="projectHeader">
        <h1>{t(collection ? "achievement.label" : "project.label")}</h1>
        {collection ? (
          <button className="collectionLink" onClick={() => go("Projects")}>
            {t("project.label")}
            <ChevronRight />
          </button>
        ) : (
          <CollectionLink c={c} open={() => go("Achievements")} />
        )}
      </div>
      {collection ? (
        <>
          <p>{t(solo ? "achievement.solo" : "achievement.ranked")}</p>
          <div className="achievementGrid">
            {titles.map((id) => (
              <Achievement key={id} id={id} {...controls} />
            ))}
          </div>
        </>
      ) : (
        <>
          {c.harvest < threshold && (
            <div className="lockedProjects">
              <Lock />
              {t("project.requirement", {
                n: format(threshold),
                have: format(c.harvest),
              })}
            </div>
          )}
          <p>{t("project.body", { percent })}</p>
          <div className="grossRate">
            <Art id="meat" />
            {t("project.gross", { rate: format(biomassRate(c), 2) })}
          </div>
          <div className="projectGrid">
            {projects.map((id) => (
              <ProjectCard key={id} id={id} {...controls} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

// Compare consecutive views of the same colony. A returning player already
// owns their earlier rewards and should never get a burst of old notices.
export function UnlockNotice({ c, open }: { c: Colony; open: () => void }) {
  const previous = useRef(c);
  const [reward, set] = useState<Title>();
  useEffect(() => {
    const before = previous.current;
    previous.current = c;
    const earned = titles.findLast(
      (id) => earnedTitle(c, id) && !earnedTitle(before, id),
    );
    if (earned) set(earned);
  }, [c]);
  useEffect(() => {
    if (!reward) return;
    const timer = setTimeout(() => set(undefined), 8000);
    return () => clearTimeout(timer);
  }, [reward]);
  if (!reward) return null;
  return (
    <div role="status" className="unlockNotice panel">
      <button onClick={open}>
        <Award />
        {t("achievement.unlocked", { name: t(`title.${reward}`) })}
      </button>
      <button
        className="icon"
        aria-label={t("achievement.dismiss")}
        onClick={() => set(undefined)}
      >
        <X />
      </button>
    </div>
  );
}

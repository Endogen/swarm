import { Clock3, Timer, Trophy } from "lucide-react";
import { workers } from "../game/catalog.ts";
import { limit, type Colony } from "../game/model.ts";
import { brief, format } from "../game/rank.ts";
import { withRecords } from "../game/records.ts";
import { Art } from "./common.tsx";
import { t, name } from "./i18n.ts";

function elapsed(ms: number) {
  const units = [
    ["d", 86400],
    ["h", 3600],
    ["m", 60],
    ["s", 1],
  ] as const;
  let remaining = Math.floor(ms / 1000);
  const parts: string[] = [];
  for (const [unit, span] of units) {
    const n = Math.floor(remaining / span);
    if (n) parts.push(t(`time.${unit}`, { n }));
    remaining %= span;
  }
  return parts.slice(0, 2).join(" ") || t("time.s", { n: 0 });
}

export function Statistics({ c, player }: { c: Colony; player: string }) {
  const r = withRecords(c).records!;
  const worker = workers[r.highest - 1];
  const items = [
    {
      label: t("records.peak"),
      value: format(r.peak, 2) + "/s",
      icon: <Art id="meat" />,
    },
    {
      label: t("records.fastest"),
      value: r.fastest === undefined ? "–" : elapsed(r.fastest),
      icon: <Timer />,
    },
    {
      label: t("records.age"),
      value: elapsed(c.at - r.started),
      icon: <Clock3 />,
    },
    {
      label: t("records.hatched"),
      value: format(r.hatched),
      icon: <Art id="larva" />,
    },
    {
      label: t("records.highest"),
      value: worker
        ? t("records.tier", { tier: worker.tier, name: name(worker.id) })
        : "–",
      icon: <Art id={worker?.id ?? "drone"} />,
    },
    {
      label: t("records.territory"),
      value: brief(r.territory),
      icon: <Art id="territory" />,
    },
  ];
  return (
    <section className="records">
      <h1>{t("records.title")}</h1>
      <div className="panel recordsHero">
        <div className="eyebrow">{player} · Vesper Prime</div>
        <strong>{format(c.harvest)}</strong>
        <span>{t("metric.harvest")}</span>
        {c.harvest >= limit && (
          <b>
            <Trophy />
            {t("records.milestone")}
          </b>
        )}
      </div>
      <dl className="panel recordList">
        {items.map(({ label, value, icon }) => (
          <div key={label}>
            <dt>
              <span aria-hidden="true">{icon}</span>
              {label}
            </dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p>{t("records.note")}</p>
      {r.partial && <p>{t("records.partial")}</p>}
    </section>
  );
}

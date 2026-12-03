"use client";

import type { ReactNode } from "react";
import type { Evidence, PlayerId, Stat } from "../../../lib/redesign/mock/types";
import { formatEvidence, statDisplay } from "../../../lib/redesign/format";
import { useAlmanac } from "./store";
import { tr } from "./copy";
import s from "./shell.module.css";
import r from "./report.module.css";

/** An evidence reference. Activating it moves the shared playhead and opens the Evidence timeline. */
export function Evi({ e }: { e: Evidence }) {
  const { setFrame, setScreen } = useAlmanac();
  return (
    <button className={r.evi} onClick={() => { setFrame(e.frame); setScreen("evidence"); }} title={formatEvidence(e)}>
      {formatEvidence(e)}
    </button>
  );
}

/** Player 1 is a filled circle in vermilion, Player 2 a square in ultramarine: shape and letter, not colour alone. */
/** Circle, square, triangle, diamond: each player has a shape, so colour is never the only cue. */
export function PlayerShape({ id, cx = 6, cy = 6, r = 5, className }: { id: PlayerId; cx?: number; cy?: number; r?: number; className?: string }) {
  const fill = className ? undefined : "currentColor";
  if (id === "P1") return <circle cx={cx} cy={cy} r={r} fill={fill} className={className} />;
  if (id === "P2") return <rect x={cx - r} y={cy - r} width={r * 2} height={r * 2} fill={fill} className={className} />;
  if (id === "P3") return <polygon points={`${cx},${cy - r} ${cx + r},${cy + r} ${cx - r},${cy + r}`} fill={fill} className={className} />;
  return <polygon points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`} fill={fill} className={className} />;
}

export function PlayerMark({ id }: { id: PlayerId }) {
  const lang = useAlmanac((x) => x.lang);
  return (
    <span className={r.player} data-p={id}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
        <PlayerShape id={id} />
      </svg>
      {tr(lang, id.toLowerCase())}
    </span>
  );
}

const STAT_LABEL: Record<string, string> = {
  rallies: "statRallies", shots: "statShots", longestRally: "statLongestRally",
  peakImageMotion: "statPeakImageMotion", racketContact: "statRacketContact", shuttleSpeed: "statShuttleSpeed",
};

export function Figure({ stat }: { stat: Stat }) {
  const lang = useAlmanac((x) => x.lang);
  const words = { unavailable: tr(lang, "unavailable"), notEvaluated: tr(lang, "notEvaluated") };
  const missing = stat.value == null;
  return (
    <div className={r.figure} data-missing={missing}>
      <dt>{tr(lang, STAT_LABEL[stat.key] ?? stat.key)}</dt>
      <dd>
        <span className={r.num}>{statDisplay(stat, words)}</span>
        {!missing && stat.unit && <span className={r.unit}>{stat.unit === "shots" ? tr(lang, "unitShots") : stat.unit}</span>}
      </dd>
      <div className={r.figMeta}>
        {stat.evidence ? <Evi e={stat.evidence} /> : <span className={s.mono}>—</span>}
        {!missing && stat.status === "estimate" && stat.key !== "rallies" && stat.key !== "shots" && stat.key !== "longestRally" && (
          <span className={s.tag}>{tr(lang, "estimateTag")}</span>
        )}
        {stat.basis === "p99_step" && stat.largest && (
          <span className={s.note}>{tr(lang, "peakBasis").replace("{v}", `${stat.largest.value.toLocaleString(lang)} ${stat.unit}`)} <Evi e={stat.largest.evidence} /></span>
        )}
      </div>
    </div>
  );
}

export function Section({ id, title, note, children, aside }: { id: string; title: string; note?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section aria-labelledby={id} className={r.section}>
      <div>
        <h2 id={id} className={s.h2}>{title}</h2>
        {note && <p className={s.note}>{note}</p>}
        {children}
      </div>
      {aside && <aside className={s.margin}>{aside}</aside>}
    </section>
  );
}

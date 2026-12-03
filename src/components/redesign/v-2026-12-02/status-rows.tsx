"use client";

import { memo } from "react";
import { IDENTITY_STATUSES, statusShares, type IdentityStatus, type StatusRun } from "../../../lib/redesign/live/segments";
import type { Lang } from "../../../lib/redesign/format";
import type { PlayerId } from "../../../lib/redesign/mock/types";
import { tr } from "./copy";
import { PLAYER_VAR, PlayerBadge } from "./parts";
import w from "./watch.module.css";

const W = 1000;
/** How each status is drawn: full height for a held identity, low bars for lost or not started, a hatch for uncertain. */
function look(status: IdentityStatus, player: PlayerId): { fill: string; y: number; h: number; opacity: number } {
  switch (status) {
    case "matched": return { fill: `var(${PLAYER_VAR[player]})`, y: 0, h: 10, opacity: 1 };
    case "manual": return { fill: "url(#cs-dots)", y: 0, h: 10, opacity: 1 };
    case "recovered": return { fill: `var(${PLAYER_VAR[player]})`, y: 0, h: 10, opacity: 0.55 };
    case "uncertain": return { fill: "url(#cs-hatch)", y: 0, h: 10, opacity: 1 };
    case "lost": return { fill: "var(--error)", y: 7, h: 3, opacity: 1 };
    default: return { fill: "var(--line-strong)", y: 8, h: 2, opacity: 1 };
  }
}

/**
 * One strip per player with the matcher's status runs (identity_events.json `segments`): held (matched, recovered,
 * manual), uncertain (hatched) and lost (low red bar). Shape and pattern carry the status, not colour alone, and each
 * strip's label lists the shares.
 */
const StatusRows = memo(function StatusRows({ runs, roster, frameCount, lang }: {
  runs: Partial<Record<PlayerId, StatusRun[]>>; roster: string; frameCount: number; lang: Lang;
}) {
  const t = (k: string) => tr(lang, k);
  const x = (f: number) => (f / Math.max(1, frameCount)) * W;
  return (
    <>
      <svg width="0" height="0" className={w.defs} aria-hidden focusable="false">
        <defs>
          <pattern id="cs-hatch" patternUnits="userSpaceOnUse" width="8" height="10" patternTransform="skewX(-30)">
            <rect width="8" height="10" fill="var(--surface-2)" />
            <rect width="4" height="10" fill="var(--warn)" />
          </pattern>
          <pattern id="cs-dots" patternUnits="userSpaceOnUse" width="10" height="10">
            <rect width="10" height="10" fill="var(--ink)" />
            <circle cx="5" cy="5" r="2.2" fill="var(--surface)" />
          </pattern>
        </defs>
      </svg>
      {roster.split(",").map((key) => {
        const p = key as PlayerId;
        const list = runs[p] ?? [];
        const shares = statusShares(list, frameCount);
        const label = IDENTITY_STATUSES.filter((s) => shares[s] > 0).map((s) => `${t(`status_${s}`)} ${Math.round(shares[s] * 100)} %`).join(", ");
        const held = shares.matched + shares.recovered + shares.manual;
        return (
          <div key={p} className={w.densityRow}>
            <span className={w.densityLabel}><PlayerBadge player={p} small /><span className={w.densityName}>{t(`p${p.slice(1)}`)}</span></span>
            <svg className={w.densitySvg} viewBox={`0 0 ${W} 10`} preserveAspectRatio="none" role="img" aria-label={`${t(`p${p.slice(1)}`)}: ${label || t("statusNone")}`}>
              {list.map((r) => {
                const l = look(r.status, p);
                return <rect key={`${r.start}-${r.status}`} x={x(r.start)} y={l.y} width={Math.max(0.8, x(r.end + 1) - x(r.start))} height={l.h} fill={l.fill} opacity={l.opacity} />;
              })}
            </svg>
            <span className={w.densityPct} title={t("statusHeldHint")}>{Math.round(held * 100)}%</span>
          </div>
        );
      })}
    </>
  );
});

export default StatusRows;

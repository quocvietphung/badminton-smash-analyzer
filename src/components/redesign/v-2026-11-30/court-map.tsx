"use client";

import type { Shot } from "../../../lib/redesign/mock/types";
import { formatEvidence } from "../../../lib/redesign/format";
import { useAlmanac } from "./store";
import { tr } from "./copy";
import v from "./viz.module.css";

/** Doubles court in units of 10 cm: 61 wide, 134 long. Net at y = 67. */
export const COURT = { w: 61, h: 134 };

export function CourtLines() {
  const L = COURT;
  return (
    <g className={v.lines} fill="none">
      <rect x="0" y="0" width={L.w} height={L.h} />
      <line x1="4.6" y1="0" x2="4.6" y2={L.h} />
      <line x1={L.w - 4.6} y1="0" x2={L.w - 4.6} y2={L.h} />
      <line x1="0" y1="7.6" x2={L.w} y2="7.6" />
      <line x1="0" y1={L.h - 7.6} x2={L.w} y2={L.h - 7.6} />
      <line x1="0" y1="47.2" x2={L.w} y2="47.2" />
      <line x1="0" y1="86.8" x2={L.w} y2="86.8" />
      <line x1={L.w / 2} y1="0" x2={L.w / 2} y2="47.2" />
      <line x1={L.w / 2} y1="86.8" x2={L.w / 2} y2={L.h} />
      <line className={v.net} x1="-3" y1={L.h / 2} x2={L.w + 3} y2={L.h / 2} />
    </g>
  );
}

export default function CourtMap({ shots }: { shots: Shot[] }) {
  const lang = useAlmanac((x) => x.lang);
  const label = `${tr(lang, "courtTitle")}: ${shots.length}`;
  return (
    <figure className={v.fig}>
      <svg viewBox={`-6 -6 ${COURT.w + 12} ${COURT.h + 12}`} role="img" aria-label={label} className={v.court}>
        <CourtLines />
        {shots.map((sh) => {
          const cx = sh.at.x * COURT.w;
          const cy = sh.at.y * COURT.h;
          return sh.player === "P1" ? (
            <circle key={sh.id} cx={cx} cy={cy} r="2.6" className={v.p1}>
              <title>{`${tr(lang, "p1")} · ${formatEvidence(sh.evidence)}`}</title>
            </circle>
          ) : (
            <rect key={sh.id} x={cx - 2.4} y={cy - 2.4} width="4.8" height="4.8" className={v.p2}>
              <title>{`${tr(lang, "p2")} · ${formatEvidence(sh.evidence)}`}</title>
            </rect>
          );
        })}
      </svg>
      <figcaption className={v.cap}>
        <span><svg width="10" height="10" aria-hidden><circle cx="5" cy="5" r="4.5" className={v.p1} /></svg> {tr(lang, "p1")}</span>
        <span><svg width="10" height="10" aria-hidden><rect x="0.5" y="0.5" width="9" height="9" className={v.p2} /></svg> {tr(lang, "p2")}</span>
      </figcaption>
    </figure>
  );
}

"use client";

import { useMemo } from "react";
import { useRoom } from "./store";
import { tr } from "./copy";
import { rallyDuration, rallySparkline, sparkPeak, sparkPoints } from "./logic";
import { Ev } from "./parts";
import s from "./cutting-room.module.css";
import o from "./overview.module.css";

const W = 160, H = 44;

/** Small multiples: one sparkline per rally, all on one shared scale so the heights compare. */
export default function Multiples() {
  const lang = useRoom((x) => x.lang);
  const match = useRoom((x) => x.match);
  const t = (k: string) => tr(lang, k);
  // A local analysis stores the bins as fractions of its 95th-percentile step; the mock bins are already px/frame.
  const scale = match.activityScalePxPerFrame ?? 1;
  const rows = useMemo(() => {
    const items = match.rallies.map((r) => ({ r, values: rallySparkline(match, r) }));
    const max = Math.max(1, ...items.flatMap((i) => i.values));
    return { items, max };
  }, [match]);
  if (rows.items.length === 0) return <p className={o.sparkEmpty}>{t("multiplesNoData")}</p>;
  return (
    <ul className={o.multiples}>
      {rows.items.map(({ r, values }) => {
        const peak = sparkPeak(values);
        const pts = sparkPoints(values, W, H, rows.max);
        const peakPx = peak ? peak.value * scale : null;
        const label = peakPx != null ? `R${r.index}: ${t("multiplesPeak")} ${peakPx.toFixed(1)} ${t("unitPxFrame")}` : `R${r.index}: ${t("multiplesNoData")}`;
        return (
          <li key={r.index} className={o.multiple}>
            <div className={o.multipleHead}><span className={s.mono}>R{r.index}</span><span className={s.mono}>{Math.round(rallyDuration(r))} s · {r.shots == null ? t("notEvaluated") : `${r.shots} ${t("unitShots")}`}</span></div>
            {peak ? (
              <svg viewBox={`0 0 ${W} ${H}`} className={o.spark} role="img" aria-label={label}>
                <polyline points={`2,${H - 2} ${pts} ${W - 2},${H - 2}`} className={o.sparkArea} />
                <polyline points={pts} className={o.sparkLine} fill="none" />
                <circle cx={2 + (peak.index * (W - 4)) / Math.max(1, values.length - 1)} cy={H - 2 - (peak.value / rows.max) * (H - 4)} r={2.6} className={o.sparkPeak} />
              </svg>
            ) : <p className={o.sparkEmpty}>{t("multiplesNoData")}</p>}
            <div className={o.multipleFoot}><span className={s.mono}>{peakPx != null ? `${t("multiplesPeak")} ${peakPx.toFixed(1)}` : t("unavailable")}</span><Ev e={r.start} /></div>
          </li>
        );
      })}
    </ul>
  );
}

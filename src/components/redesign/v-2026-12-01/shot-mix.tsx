"use client";

import { useMemo } from "react";
import { useRoom } from "./store";
import { tr } from "./copy";
import { shotMix } from "./logic";
import { Ev, PlayerTag } from "./parts";
import s from "./cutting-room.module.css";
import o from "./overview.module.css";

const LABEL_KEY = { net_shot_suggested: "labelNet", long_path_suggested: "labelLong", short_path_suggested: "labelShort", unknown: "labelUnknown" } as const;

/** Faceted bars: one facet per player, one shared scale. Each bar shows its count as a number and links to its first shot. */
export default function ShotMix() {
  const lang = useRoom((x) => x.lang);
  const match = useRoom((x) => x.match);
  const { facets, max } = useMemo(() => shotMix(match), [match]);
  // A local analysis has no shot detection: say so instead of drawing empty bars.
  if (match.shots.length === 0) return <p className={s.note} style={{ marginTop: 0 }}>{tr(lang, "liveNoShots")}</p>;
  return (
    <div>
      <div className={o.mixGrid}>
        {facets.map((f) => (
          <figure key={f.player} className={o.mixFacet}>
            <figcaption className={o.mixHead}><PlayerTag id={f.player} /><span className={s.mono}>{f.total} {tr(lang, "shotMixTotal")}</span></figcaption>
            <ul className={o.mixList}>
              {f.bars.map((b) => (
                <li key={b.label} className={o.mixRow}>
                  <span className={o.mixLabel}>{tr(lang, LABEL_KEY[b.label])}</span>
                  <span className={o.mixTrack} role="img" aria-label={`${b.count} / ${max}`}>
                    <span className={o.mixFill} data-player={f.player} style={{ width: `${b.frac * 100}%` }} />
                  </span>
                  <span className={s.mono}>{b.count}</span>
                  {b.first ? <Ev e={b.first} /> : <span className={s.mono}>—</span>}
                </li>
              ))}
            </ul>
          </figure>
        ))}
      </div>
      <p className={s.note}>{tr(lang, "shotMixScale")} {max}. {tr(lang, "tileShotMixNote")}</p>
    </div>
  );
}

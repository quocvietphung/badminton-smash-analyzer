"use client";

import { useMemo } from "react";
import { Tabs } from "radix-ui";
import type { PlayerId } from "../../../lib/redesign/mock/types";
import { useRoom } from "./store";
import { tr } from "./copy";
import { CONTOUR_LEVELS, contourPaths, smoothedDensity } from "./contour-logic";
import { CourtLines } from "./court";
import Density from "./density";
import { rosterOf } from "./logic";
import { PLAYER_KEY, PLAYER_VAR } from "./players";
import s from "./cutting-room.module.css";
import o from "./overview.module.css";

const WIDTHS = [0.6, 1, 1.6, 2.4];

function ContourFig({ player }: { player: PlayerId }) {
  const lang = useRoom((x) => x.lang);
  const match = useRoom((x) => x.match);
  const color = PLAYER_VAR[player];
  const name = tr(lang, PLAYER_KEY[player]);
  const paths = useMemo(() => contourPaths(match, player), [match, player]);
  const n = useMemo(() => smoothedDensity(match, player, 24, 40).n, [match, player]);
  return (
    <figure className={o.densityFig}>
      <svg viewBox="-3 -3 67 140" className={o.densityCourt} role="img" aria-label={`${name}: ${tr(lang, "tileDensity")}, ${tr(lang, "densityTabContours")}`}>
        {paths.map((p, i) => (
          <path key={p.level} d={p.d} fill={color} fillOpacity={0.12 + i * 0.1} stroke={color} strokeWidth={WIDTHS[i]} strokeLinejoin="round" fillRule="evenodd" />
        ))}
        <CourtLines />
      </svg>
      <figcaption>
        <span className={o.densityName}>{name}</span>
        <ol className={o.legend}>
          {CONTOUR_LEVELS.map((l, i) => (
            <li key={l}><svg width="18" height="8" aria-hidden><line x1="0" y1="4" x2="18" y2="4" stroke={color} strokeWidth={WIDTHS[i]} /></svg>{Math.round(l * 100)} %</li>
          ))}
        </ol>
        <span className={s.mono}>{n} {tr(lang, "contourDetections")}</span>
      </figcaption>
    </figure>
  );
}

/** Two views of the same detections: binned counts and smoothed contours. Radix Tabs gives roving focus and tab semantics. */
export default function DensityTabs() {
  const lang = useRoom((x) => x.lang);
  const roster = rosterOf(useRoom((x) => x.match));
  return (
    <Tabs.Root defaultValue="bins" className={o.tabs}>
      <Tabs.List className={s.seg} aria-label={tr(lang, "densityViews")}>
        <Tabs.Trigger value="bins" className={s.segBtn}>{tr(lang, "densityTabBins")}</Tabs.Trigger>
        <Tabs.Trigger value="contours" className={s.segBtn}>{tr(lang, "densityTabContours")}</Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="bins" className={o.tabBody}>
        <div className={o.densityPair} data-count={roster.length}>{roster.map((p) => <Density key={p} player={p} />)}</div>
        <p className={s.note}>{tr(lang, "tileDensityNote")}</p>
      </Tabs.Content>
      <Tabs.Content value="contours" className={o.tabBody}>
        <div className={o.densityPair} data-count={roster.length}>{roster.map((p) => <ContourFig key={p} player={p} />)}</div>
        <p className={s.note}>{tr(lang, "contourNote")}</p>
      </Tabs.Content>
    </Tabs.Root>
  );
}

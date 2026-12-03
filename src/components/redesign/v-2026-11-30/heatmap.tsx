"use client";

import { contourDensity } from "d3-contour";
import { scaleLinear, scaleQuantize } from "d3-scale";
import { extent } from "d3-array";
import { useMemo } from "react";
import type { Detection, PlayerId } from "../../../lib/redesign/mock/types";
import { CourtLines, COURT } from "./court-map";
import { useAlmanac } from "./store";
import { tr } from "./copy";
import v from "./viz.module.css";

const BANDS = 5;
const W = COURT.w * 4;
const H = COURT.h * 4;

type Ring = number[][];
function ringPath(ring: Ring): string {
  return ring.map(([x, y], i) => `${i ? "L" : "M"}${(x / 4).toFixed(2)} ${(y / 4).toFixed(2)}`).join("") + "Z";
}

/** Density bands for one player's court positions, computed with d3-contour and a d3-scale quantiser. */
export function densityBands(points: Detection[]) {
  const sx = scaleLinear().domain([0, 1]).range([0, W]);
  const sy = scaleLinear().domain([0, 1]).range([0, H]);
  const contours = contourDensity<Detection>()
    .x((d) => sx(d.x))
    .y((d) => sy(d.y))
    .size([W, H])
    .bandwidth(14)
    .thresholds(BANDS + 1)(points);
  const [lo = 0, hi = 1] = extent(contours, (c) => c.value) as [number, number];
  const klass = scaleQuantize<number>().domain([lo, hi]).range(Array.from({ length: BANDS }, (_, i) => i));
  return contours.map((c) => ({
    cls: klass(c.value),
    d: c.coordinates.map((poly) => poly.map(ringPath).join("")).join(""),
  }));
}

export default function Heatmap({ points, player }: { points: Detection[]; player: PlayerId }) {
  const lang = useAlmanac((x) => x.lang);
  const bands = useMemo(() => densityBands(points), [points]);
  const name = tr(lang, player.toLowerCase());
  return (
    <figure className={v.fig}>
      <svg viewBox={`-6 -6 ${COURT.w + 12} ${COURT.h + 12}`} role="img" aria-label={`${tr(lang, "heatTitle")}: ${name}`} className={v.court}>
        {bands.map((b, i) => <path key={i} d={b.d} fillRule="evenodd" className={v[`band${b.cls}` as "band0"]} />)}
        <CourtLines />
      </svg>
      <figcaption className={v.cap}>
        <strong>{name}</strong>
        <span className={v.legend} aria-label={`${tr(lang, "heatLow")} → ${tr(lang, "heatHigh")}`}>
          {tr(lang, "heatLow")}
          {[0, 1, 2, 3, 4].map((i) => <i key={i} className={v[`band${i}` as "band0"]} data-n={i + 1}>{i + 1}</i>)}
          {tr(lang, "heatHigh")}
        </span>
      </figcaption>
    </figure>
  );
}

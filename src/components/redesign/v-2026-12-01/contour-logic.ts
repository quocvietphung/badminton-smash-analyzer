// Smoothed position density drawn as nested contour lines. Contour tracing uses d3-contour (ISC, https://github.com/d3/d3-contour).
import { contours } from "d3-contour";
import type { MockMatch, PlayerId } from "../../../lib/redesign/mock/types.ts";

export const CONTOUR_LEVELS = [0.15, 0.35, 0.6, 0.85] as const;
const COURT_W = 61;
const COURT_H = 134;

/** Gaussian-smoothed detection density on a `cols` x `rows` grid, scaled so the peak is 1 (0 when there are no detections). */
export function smoothedDensity(match: MockMatch, player: PlayerId, cols: number, rows: number, sigma = 1.3): { values: Float64Array; peak: number; n: number } {
  const values = new Float64Array(cols * rows);
  let n = 0;
  const reach = Math.ceil(sigma * 3);
  for (const d of match.detections) {
    if (d.player !== player) continue;
    n++;
    const cx = d.x * (cols - 1);
    const cy = d.y * (rows - 1);
    for (let r = Math.max(0, Math.floor(cy) - reach); r <= Math.min(rows - 1, Math.ceil(cy) + reach); r++) {
      for (let c = Math.max(0, Math.floor(cx) - reach); c <= Math.min(cols - 1, Math.ceil(cx) + reach); c++) {
        const dd = (c - cx) ** 2 + (r - cy) ** 2;
        values[r * cols + c] += Math.exp(-dd / (2 * sigma * sigma));
      }
    }
  }
  let peak = 0;
  for (const v of values) if (v > peak) peak = v;
  if (peak > 0) for (let i = 0; i < values.length; i++) values[i] /= peak;
  return { values, peak, n };
}

export interface ContourPath { level: number; d: string; rings: number }

/** SVG path data for each level, in the 61 x 134 court drawing. Levels are fractions of the peak, not detection counts. */
export function contourPaths(match: MockMatch, player: PlayerId, cols = 24, rows = 40, levels: readonly number[] = CONTOUR_LEVELS): ContourPath[] {
  const { values, peak } = smoothedDensity(match, player, cols, rows);
  if (peak === 0) return [];
  const gen = contours().size([cols, rows]).thresholds([...levels]);
  const sx = COURT_W / (cols - 1);
  const sy = COURT_H / (rows - 1);
  return gen(Array.from(values)).map((mp) => {
    let rings = 0;
    const d = mp.coordinates
      .map((poly) => poly.map((ring) => {
        rings++;
        // d3-contour places grid point (c, r) at (c + 0.5, r + 0.5); shift back so the extent matches the court.
        return ring.map(([x, y], i) => `${i ? "L" : "M"}${((x - 0.5) * sx).toFixed(2)} ${((y - 0.5) * sy).toFixed(2)}`).join("") + "Z";
      }).join(""))
      .join("");
    return { level: mp.value, d, rings };
  });
}

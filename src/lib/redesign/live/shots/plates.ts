// Shuttle-path "plates" for the shot atlas: the shuttle detections around each contact candidate, drawn relative to the
// detection at the contact on one shared scale, so plates can be compared. Image space only (pixels of the source video);
// refined (interpolated) points are never used and a missing path stays missing. No distance or speed in metres.
import type { ShuttlePoint } from "../overlay.ts";
import { CONTACT_SNAP, WINDOW_AFTER, WINDOW_BEFORE } from "./features.ts";

export interface PlatePoint { frame: number; dx: number; dy: number }
export interface Plate {
  /** Detections before the contact (frames −WINDOW_BEFORE..0) and after it, relative to the contact detection. */
  before: PlatePoint[];
  after: PlatePoint[];
  /** The contact's own detection, always (0, 0). */
  extent: number;
}

/** The plate of one contact frame, or null when no detection lies within CONTACT_SNAP frames of it (never filled in). */
export function plateOf(frame: number, detections: readonly ShuttlePoint[]): Plate | null {
  const real = detections.filter((p) => !p.refined);
  let anchor: ShuttlePoint | null = null;
  for (const p of real) if (Math.abs(p.frame - frame) <= CONTACT_SNAP && (!anchor || Math.abs(p.frame - frame) < Math.abs(anchor.frame - frame))) anchor = p;
  if (!anchor) return null;
  const a = anchor;
  const rel = (p: ShuttlePoint): PlatePoint => ({ frame: p.frame, dx: p.x - a.x, dy: p.y - a.y });
  const before = real.filter((p) => p.frame >= frame - WINDOW_BEFORE && p.frame <= a.frame).map(rel);
  const after = real.filter((p) => p.frame > a.frame && p.frame <= frame + WINDOW_AFTER).map(rel);
  const extent = Math.max(0, ...[...before, ...after].map((p) => Math.max(Math.abs(p.dx), Math.abs(p.dy))));
  return { before, after, extent };
}

/** One scale for every plate of an analysis: the 95th percentile of the plates' extents, so one outlier does not shrink all. */
export function sharedExtent(plates: ReadonlyArray<Plate | null>): number | null {
  const e = plates.flatMap((p) => (p && p.extent > 0 ? [p.extent] : [])).sort((a, b) => a - b);
  if (e.length === 0) return null;
  return e[Math.min(e.length - 1, Math.floor(0.95 * (e.length - 1) + 0.5))];
}

/** SVG polyline points ("x,y x,y") of a plate part in a size×size box, the contact at the centre; clipped to the box. */
export function platePolyline(points: readonly PlatePoint[], extent: number, size: number): string {
  if (extent <= 0) return "";
  const half = size / 2, k = (half * 0.92) / extent;
  const c = (v: number) => Math.min(size, Math.max(0, half + v * k));
  return points.map((p) => `${c(p.dx).toFixed(1)},${c(p.dy).toFixed(1)}`).join(" ");
}

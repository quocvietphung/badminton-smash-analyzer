// Image-space overlay index for any design version: the player boxes (player_tracks.json) and shuttle detections
// (shuttle_trajectory.json) of one local analysis, looked up by frame, so a design can draw its own labels over the
// source video. Read-only and pure: no fetch, no DOM, so it runs under `node --test`.
//
// Coordinates stay in source pixels (image space). A box without a logical identity stays "unassigned"; a box whose
// identity status is "uncertain" is drawn as uncertain. Nothing is interpolated, smoothed or reassigned: a frame with
// no observation has no box, and refined (interpolated) shuttle points are kept apart from detections.
//
// The data-density strips follow an idea of Rerun's time panel (crates/panels/re_time_panel/src/data_density_graph.rs,
// MIT OR Apache-2.0, https://github.com/rerun-io/rerun): show per stream where data exists over time. Own code.
import type { PlayerId } from "../mock/types.ts";

type Num = number | null | undefined;
const num = (v: Num): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const isPlayer = (v: unknown): v is PlayerId => v === "P1" || v === "P2" || v === "P3" || v === "P4";

export interface OverlayTracksFile {
  source_width?: Num;
  source_height?: Num;
  tracks?: Array<{
    track_id: number;
    observations?: Array<{
      frame: number; x1?: Num; y1?: Num; x2?: Num; y2?: Num; score?: Num; confirmed?: boolean | null;
      identity?: string | null; identity_status?: string | null; identity_confidence?: Num;
    }> | null;
  }> | null;
}
export interface OverlayShuttleFile {
  source_width?: Num;
  source_height?: Num;
  frames?: Array<{ frame: number; x: Num; y: Num; visible: boolean; refined?: boolean | null; confidence?: Num }> | null;
}

/** Identity status from the backend matcher: matched | recovered | uncertain | lost | manual | not_initialised. */
export type BoxStatus = "matched" | "recovered" | "uncertain" | "lost" | "manual" | "not_initialised" | "other";

export interface OverlayBox {
  trackId: number;
  /** Logical player, or null when the tracker box has no identity (unassigned). */
  player: PlayerId | null;
  status: BoxStatus | null;
  /** Identity confidence 0..1, when reported. */
  confidence: number | null;
  /** Detector score 0..1, when reported. */
  score: number | null;
  /** False for a tentative tracker box (not yet confirmed by the tracker); true or unknown otherwise. */
  confirmed: boolean;
  x1: number; y1: number; x2: number; y2: number;
}

export interface ShuttlePoint { frame: number; x: number; y: number; refined: boolean }

export interface OverlayIndex {
  /** Source size in pixels; null when the files do not say (then nothing can be placed). */
  width: number | null;
  height: number | null;
  frameCount: number;
  boxes: Map<number, OverlayBox[]>;
  /** Shuttle points by frame, detections and refined points both, sorted by frame. */
  shuttle: ShuttlePoint[];
}

const STATUSES: BoxStatus[] = ["matched", "recovered", "uncertain", "lost", "manual", "not_initialised"];
const toStatus = (s: string | null | undefined): BoxStatus | null => (s == null ? null : (STATUSES as string[]).includes(s) ? (s as BoxStatus) : "other");

export function buildOverlayIndex(tracks: OverlayTracksFile | null, shuttle: OverlayShuttleFile | null, frameCount: number): OverlayIndex {
  const boxes = new Map<number, OverlayBox[]>();
  for (const t of tracks?.tracks ?? []) {
    for (const o of t.observations ?? []) {
      const x1 = num(o.x1), y1 = num(o.y1), x2 = num(o.x2), y2 = num(o.y2);
      if (x1 == null || y1 == null || x2 == null || y2 == null || x2 <= x1 || y2 <= y1) continue;
      const box: OverlayBox = {
        trackId: t.track_id,
        player: isPlayer(o.identity) ? o.identity : null,
        status: toStatus(o.identity_status),
        confidence: num(o.identity_confidence),
        score: num(o.score),
        confirmed: o.confirmed !== false,
        x1, y1, x2, y2,
      };
      const list = boxes.get(o.frame);
      if (list) list.push(box); else boxes.set(o.frame, [box]);
    }
  }
  const points: ShuttlePoint[] = [];
  for (const f of shuttle?.frames ?? []) {
    const x = num(f.x), y = num(f.y);
    if (!f.visible || x == null || y == null) continue;
    points.push({ frame: f.frame, x, y, refined: Boolean(f.refined) });
  }
  points.sort((a, b) => a.frame - b.frame);
  return {
    width: num(tracks?.source_width) ?? num(shuttle?.source_width),
    height: num(tracks?.source_height) ?? num(shuttle?.source_height),
    frameCount,
    boxes,
    shuttle: points,
  };
}

/** The boxes observed in exactly this frame. A frame without observations returns an empty list. */
export function boxesAt(index: OverlayIndex, frame: number): OverlayBox[] {
  return index.boxes.get(frame) ?? [];
}

/** True when a box should be drawn as uncertain: no identity, or the matcher marked it uncertain or lost. */
export function isUncertainBox(b: OverlayBox): boolean {
  return b.player == null || b.status === "uncertain" || b.status === "lost";
}

/** Index of the last shuttle point at or before `frame`, or -1. Binary search over the sorted points. */
function lastAtOrBefore(points: readonly ShuttlePoint[], frame: number): number {
  let lo = 0, hi = points.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].frame <= frame) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

/**
 * The shuttle trail ending at `frame`: points within the last `span` frames, oldest first. The trail breaks at a gap
 * of more than `maxGap` frames, so two separate detections are never joined across a missing stretch. Refined
 * points are included only when `withRefined` is true.
 */
export function trailAt(index: OverlayIndex, frame: number, span = 12, maxGap = 3, withRefined = false): ShuttlePoint[] {
  const out: ShuttlePoint[] = [];
  let i = lastAtOrBefore(index.shuttle, frame);
  let next = frame;
  while (i >= 0) {
    const p = index.shuttle[i];
    if (frame - p.frame > span) break;
    if (next - p.frame > maxGap) break;
    if (withRefined || !p.refined) { out.push(p); next = p.frame; }
    i--;
  }
  return out.reverse();
}

/** Maps a source-pixel point into a box of size (w, h) that shows the video with object-fit: contain. */
export interface Fit { scale: number; dx: number; dy: number }
export function containFit(srcW: number, srcH: number, w: number, h: number): Fit {
  if (!(srcW > 0 && srcH > 0 && w > 0 && h > 0)) return { scale: 0, dx: 0, dy: 0 };
  const scale = Math.min(w / srcW, h / srcH);
  return { scale, dx: (w - srcW * scale) / 2, dy: (h - srcH * scale) / 2 };
}

export type DensityStream = PlayerId | "shuttle";

/**
 * Data density per stream (Rerun idea): for each of `bins` equal stretches of the clip, the share (0..1) of its frames
 * that hold an observation of that player, or a shuttle detection (refined points excluded). A 0 is a real gap.
 */
export function densityStrips(index: OverlayIndex, roster: readonly PlayerId[], bins = 120): Record<DensityStream, number[]> {
  const n = Math.max(1, Math.min(bins, index.frameCount || 1));
  const per = Math.max(1, index.frameCount) / n;
  const binOf = (f: number) => Math.min(n - 1, Math.max(0, Math.floor(f / per)));
  const frames: Record<string, Set<number>> = Object.fromEntries([...roster, "shuttle"].map((k) => [k, new Set<number>()]));
  for (const [frame, list] of index.boxes) for (const b of list) if (b.player && frames[b.player]) frames[b.player].add(frame);
  for (const p of index.shuttle) if (!p.refined) frames.shuttle.add(p.frame);
  const out = {} as Record<DensityStream, number[]>;
  for (const key of Object.keys(frames) as DensityStream[]) {
    const counts = new Array<number>(n).fill(0);
    for (const f of frames[key]) if (f >= 0 && f < index.frameCount) counts[binOf(f)]++;
    out[key] = counts.map((c, i) => {
      const size = Math.min(index.frameCount, Math.floor((i + 1) * per)) - Math.floor(i * per);
      return size > 0 ? Math.min(1, c / size) : 0;
    });
  }
  return out;
}

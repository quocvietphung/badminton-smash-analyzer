import { clamp } from "../../../lib/redesign/format.ts";
import type { MockMatch, PlayerId } from "../../../lib/redesign/mock/types.ts";

/** Timeline view window, in seconds. */
export interface Win { start: number; end: number }

/** Timecode "mm:ss:ff" as used in editing tools (ff = frame within the second). */
export function timecode(frame: number, fps: number): string {
  const f = Math.max(0, Math.round(frame));
  const totalSec = Math.floor(f / fps);
  const ff = f - totalSec * fps;
  const m = Math.floor(totalSec / 60);
  const s = totalSec - m * 60;
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(m)}:${p(s)}:${p(ff)}`;
}

/** Zoom a window around an anchor time. factor < 1 zooms in. Keeps the anchor at the same screen fraction. */
export function zoomWindow(win: Win, factor: number, anchorSec: number, total: number, minSpan = 4): Win {
  const span = win.end - win.start;
  const next = clamp(span * factor, minSpan, total);
  const frac = span > 0 ? (anchorSec - win.start) / span : 0.5;
  let start = anchorSec - frac * next;
  start = clamp(start, 0, total - next);
  return { start, end: start + next };
}

/** Pan a window by a number of seconds, clamped to the clip. */
export function panWindow(win: Win, deltaSec: number, total: number): Win {
  const span = win.end - win.start;
  const start = clamp(win.start + deltaSec, 0, total - span);
  return { start, end: start + span };
}

export function timeToX(t: number, win: Win, width: number): number {
  return ((t - win.start) / (win.end - win.start)) * width;
}
export function xToTime(x: number, win: Win, width: number): number {
  return win.start + (clamp(x, 0, width) / Math.max(1, width)) * (win.end - win.start);
}

/** The identities of a match: Player 1 and 2, plus 3 and 4 in doubles. */
export const rosterOf = (match: Pick<MockMatch, "roster">): PlayerId[] => match.roster ?? ["P1", "P2"];
export type PlayerLaneKey = "p1" | "p2" | "p3" | "p4";
export const laneKeyOf = (p: PlayerId): PlayerLaneKey => p.toLowerCase() as PlayerLaneKey;

export interface Segment { startSec: number; endSec: number; label: string; player?: PlayerId; frame: number }
export interface LaneModel {
  key: "rallies" | PlayerLaneKey | "identity" | "tracking";
  segments: Segment[];
}

/** Lane model for the multitrack timeline. Every segment keeps its start frame, so each one is evidence-linked. */
export function buildLanes(match: MockMatch): LaneModel[] {
  const rallies: Segment[] = match.rallies.map((r) => ({
    startSec: r.start.timeSec, endSec: r.end.timeSec, label: `R${r.index}`, frame: r.start.frame,
  }));
  const shotLane = (p: PlayerId): Segment[] =>
    match.shots.filter((s) => s.player === p).map((s) => ({
      startSec: s.evidence.timeSec, endSec: s.evidence.timeSec + 0.25, label: s.id, player: p, frame: s.evidence.frame,
    }));
  const identity: Segment[] = match.identityEvents.map((e) => ({
    startSec: e.evidence.timeSec, endSec: e.evidence.timeSec + 0.6, label: e.kind, player: e.player, frame: e.evidence.frame,
  }));
  return [
    { key: "rallies", segments: rallies },
    ...rosterOf(match).map((p) => ({ key: laneKeyOf(p), segments: shotLane(p) })),
    { key: "identity", segments: identity },
    { key: "tracking", segments: trackingRuns(match) },
  ];
}

/** Runs of consecutive low-confidence detections (< threshold) for either player, merged when closer than `gapSec`. */
export function trackingRuns(match: MockMatch, threshold = 0.6, gapSec = 0.4): Segment[] {
  const runs: Segment[] = [];
  for (const d of match.detections) {
    if (d.confidence >= threshold) continue;
    const last = runs[runs.length - 1];
    if (last && d.timeSec - last.endSec <= gapSec) {
      last.endSec = d.timeSec + 0.2;
    } else {
      runs.push({ startSec: d.timeSec, endSec: d.timeSec + 0.2, label: "low", frame: d.frame });
    }
  }
  return runs;
}

/** Segments overlapping the window, so only visible ones are drawn. */
export function visibleSegments(segs: Segment[], win: Win): Segment[] {
  return segs.filter((s) => s.endSec >= win.start && s.startSec <= win.end);
}

/** Segment under a time, or null. Binary-search-free (lanes are small) but stable for overlapping runs. */
export function segmentAt(segs: Segment[], t: number): Segment | null {
  for (const s of segs) if (t >= s.startSec && t <= s.endSec) return s;
  return null;
}

/**
 * Lateral court position over time for the linked chart: one point per `stepSec`, taken from the nearest
 * detection at or before it. Position is a court-plane estimate in 0..1, not a physical measurement.
 */
export function lateralSeries(match: MockMatch, stepSec: number): { t: number[]; p1: number[]; p2: number[]; by: Partial<Record<PlayerId, number[]>> } {
  const t: number[] = [];
  const roster = rosterOf(match);
  const pos: Partial<Record<PlayerId, { timeSec: number; x: number }[]>> = {};
  const out: Partial<Record<PlayerId, number[]>> = {};
  const idx: Partial<Record<PlayerId, number>> = {};
  for (const p of roster) { pos[p] = []; out[p] = []; idx[p] = 0; }
  for (const d of match.detections) pos[d.player]?.push({ timeSec: d.timeSec, x: d.x });
  for (let s = 0; s <= match.durationSec; s += stepSec) {
    t.push(s);
    for (const p of roster) {
      const arr = pos[p]!;
      let i = idx[p]!;
      while (i + 1 < arr.length && arr[i + 1].timeSec <= s) i++;
      idx[p] = i;
      out[p]!.push(arr[i]?.x ?? 0.5);
    }
  }
  return { t, p1: out.P1 ?? [], p2: out.P2 ?? [], by: out };
}

/** Bento tile spans on a 12-column grid, by container width. Never exceeds the column count. */
export function bentoSpan(base: number, columns: number): number {
  return clamp(Math.round(base), 1, columns);
}

export function nextPlaybackRate(current: number, rates = [0.25, 0.5, 1]): number {
  const i = rates.indexOf(current);
  if (i < 0) return 1;
  return rates[(i + 1) % rates.length];
}

/**
 * Counts of a player's detections per court cell (a 2D histogram), for the stepped density grid.
 * `cols` runs across the court width, `rows` along its length; both from normalised 0..1 positions (estimates).
 */
export function densityGrid(match: MockMatch, player: PlayerId, cols: number, rows: number): { cells: number[]; max: number } {
  const cells = new Array<number>(cols * rows).fill(0);
  for (const d of match.detections) {
    if (d.player !== player) continue;
    const c = clamp(Math.floor(d.x * cols), 0, cols - 1);
    const r = clamp(Math.floor(d.y * rows), 0, rows - 1);
    cells[r * cols + c]++;
  }
  return { cells, max: cells.reduce((a, b) => Math.max(a, b), 0) };
}

/** Step 0 means no detections; 1..steps split the range 1..max evenly. */
export function densityStep(count: number, max: number, steps = 4): number {
  if (count <= 0 || max <= 0) return 0;
  return clamp(Math.ceil((count / max) * steps), 1, steps);
}

/** Inclusive count ranges of each step, for the legend, so the scale is stated in numbers. */
export function stepRanges(max: number, steps = 4): { step: number; from: number; to: number }[] {
  const out: { step: number; from: number; to: number }[] = [];
  for (let s = 1; s <= steps; s++) {
    const from = s === 1 ? 1 : Math.floor(((s - 1) / steps) * max) + 1;
    const to = Math.floor((s / steps) * max);
    out.push({ step: s, from, to: Math.max(from, s === steps ? max : to) });
  }
  return out;
}

/** Position on the 61 x 134 court drawing (decimetres) from normalised 0..1 coordinates. */
export function courtPoint(x: number, y: number): { x: number; y: number } {
  return { x: clamp(x, 0, 1) * 61, y: clamp(y, 0, 1) * 134 };
}

/** Rally duration in seconds, from its evidence times. */
export function rallyDuration(r: { start: { timeSec: number }; end: { timeSec: number } }): number {
  return Math.max(0, r.end.timeSec - r.start.timeSec);
}

/** If `t` is outside the window, pan the window (keeping its span) so that `t` is visible with a small margin. */
export function ensureVisible(win: Win, t: number, total: number): Win {
  const span = win.end - win.start;
  if (t >= win.start && t <= win.end) return win;
  const start = clamp(t < win.start ? t - span * 0.1 : t - span * 0.9, 0, total - span);
  return { start, end: start + span };
}

/** Each player's last detection at or before `frame` (court-plane estimate), or null before the first one. */
export function positionsAt(match: MockMatch, frame: number): Partial<Record<PlayerId, { x: number; y: number; confidence: number; frame: number } | null>> {
  const out: Partial<Record<PlayerId, { x: number; y: number; confidence: number; frame: number } | null>> = {};
  for (const p of rosterOf(match)) {
    out[p] = null;
    const arr = match.detections.filter((d) => d.player === p);
    let lo = 0;
    let hi = arr.length - 1;
    let best = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid].frame <= frame) { best = mid; lo = mid + 1; } else hi = mid - 1;
    }
    if (best >= 0) out[p] = { x: arr[best].x, y: arr[best].y, confidence: arr[best].confidence, frame: arr[best].frame };
  }
  return out;
}

/** Every event frame (rally starts, shots, identity events), sorted and de-duplicated, for previous/next jumps. */
export function eventFrames(match: MockMatch): number[] {
  const set = new Set<number>();
  for (const r of match.rallies) set.add(r.start.frame);
  for (const s of match.shots) set.add(s.evidence.frame);
  for (const e of match.identityEvents) set.add(e.evidence.frame);
  return [...set].sort((a, b) => a - b);
}

/** Shuttle image-motion bins that fall inside a rally, resampled to `points` values (px/frame, image space). */
export function rallySparkline(match: MockMatch, rally: { start: { timeSec: number }; end: { timeSec: number } }, points = 24): number[] {
  const bins = match.activityBins;
  const binSec = match.durationSec / bins.length;
  const a = Math.max(0, Math.floor(rally.start.timeSec / binSec));
  const b = Math.min(bins.length, Math.max(a + 1, Math.ceil(rally.end.timeSec / binSec)));
  const slice = bins.slice(a, b);
  if (slice.length === 0) return [];
  const out: number[] = [];
  for (let i = 0; i < points; i++) {
    const from = Math.floor((i * slice.length) / points);
    const to = Math.max(from + 1, Math.floor(((i + 1) * slice.length) / points));
    let m = 0;
    for (let j = from; j < Math.min(to, slice.length); j++) m = Math.max(m, slice[j]);
    out.push(m);
  }
  return out;
}

/** SVG polyline points for a sparkline. `max` is shared across small multiples so the heights compare. */
export function sparkPoints(values: number[], width: number, height: number, max: number, pad = 2): string {
  if (values.length === 0) return "";
  const step = values.length > 1 ? (width - pad * 2) / (values.length - 1) : 0;
  return values.map((v, i) => `${(pad + i * step).toFixed(1)},${(height - pad - (max > 0 ? (v / max) * (height - pad * 2) : 0)).toFixed(1)}`).join(" ");
}

export function sparkPeak(values: number[]): { index: number; value: number } | null {
  if (values.length === 0) return null;
  let index = 0;
  for (let i = 1; i < values.length; i++) if (values[i] > values[index]) index = i;
  return { index, value: values[index] };
}

export const SHOT_LABELS = ["net_shot_suggested", "long_path_suggested", "short_path_suggested", "unknown"] as const;
export interface ShotMixFacet { player: PlayerId; total: number; bars: { label: (typeof SHOT_LABELS)[number]; count: number; frac: number; first: { timeSec: number; frame: number } | null }[] }

/**
 * Facets by player with one shared scale (the largest count in any facet), so bar lengths compare across players.
 * Idea from Observable Plot's facets (ISC). Each bar keeps its first shot, so it links to a time and a frame.
 */
export function shotMix(match: MockMatch): { facets: ShotMixFacet[]; max: number } {
  const players = rosterOf(match);
  const raw = players.map((player) => {
    const mine = match.shots.filter((s) => s.player === player);
    return { player, mine, counts: SHOT_LABELS.map((label) => mine.filter((s) => s.label === label)) };
  });
  const max = Math.max(1, ...raw.flatMap((r) => r.counts.map((c) => c.length)));
  const facets = raw.map((r) => ({
    player: r.player,
    total: r.mine.length,
    bars: SHOT_LABELS.map((label, i) => ({
      label, count: r.counts[i].length, frac: r.counts[i].length / max,
      first: r.counts[i][0] ? { timeSec: r.counts[i][0].evidence.timeSec, frame: r.counts[i][0].evidence.frame } : null,
    })),
  }));
  return { facets, max };
}

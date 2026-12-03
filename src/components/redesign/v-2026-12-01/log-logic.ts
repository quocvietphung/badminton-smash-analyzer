import type { Detection, MockMatch, PlayerId, Shot } from "../../../lib/redesign/mock/types.ts";

export type LogTab = "shots" | "detections";
export type PlayerFilter = "all" | PlayerId;
/** Detections below this confidence are marked as low confidence. */
export const LOW_CONFIDENCE = 0.6;

export interface LogFilter { player: PlayerFilter; lowOnly: boolean }

export function filterShots(match: MockMatch, f: LogFilter): Shot[] {
  return match.shots.filter((x) => f.player === "all" || x.player === f.player);
}

export function filterDetections(match: MockMatch, f: LogFilter): Detection[] {
  return match.detections.filter((d) => (f.player === "all" || d.player === f.player) && (!f.lowOnly || d.confidence < LOW_CONFIDENCE));
}

/** Index of the row to focus after an arrow, Home, End or page key. Clamped to the list. */
export function nextRowIndex(current: number, key: string, count: number, page = 10): number {
  if (count <= 0) return -1;
  const last = count - 1;
  switch (key) {
    case "ArrowDown": return Math.min(current + 1, last);
    case "ArrowUp": return Math.max(current - 1, 0);
    case "PageDown": return Math.min(current + page, last);
    case "PageUp": return Math.max(current - page, 0);
    case "Home": return 0;
    case "End": return last;
    default: return current;
  }
}

/** Row index closest to a playhead frame, so the log can scroll to the shared playhead. */
export function rowNearFrame(frames: number[], frame: number): number {
  if (frames.length === 0) return -1;
  let lo = 0, hi = frames.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (frames[mid] < frame) lo = mid + 1; else hi = mid;
  }
  if (lo > 0 && Math.abs(frames[lo - 1] - frame) <= Math.abs(frames[lo] - frame)) return lo - 1;
  return lo;
}

export function lowConfidenceShare(rows: Detection[]): number | null {
  if (rows.length === 0) return null;
  return rows.filter((d) => d.confidence < LOW_CONFIDENCE).length / rows.length;
}

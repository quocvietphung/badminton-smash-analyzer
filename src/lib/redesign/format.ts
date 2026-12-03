import type { Evidence, Stat } from "./mock/types.ts";

export type Lang = "en" | "vi" | "de";
export const LANGS: Lang[] = ["en", "vi", "de"];

/** mm:ss.mmm clock for evidence references. */
export function formatClock(timeSec: number): string {
  const safe = Math.max(0, timeSec);
  const m = Math.floor(safe / 60);
  const s = safe - m * 60;
  return `${String(m).padStart(2, "0")}:${s.toFixed(3).padStart(6, "0")}`;
}

export function formatEvidence(e: Evidence): string {
  return `${formatClock(e.timeSec)} · f${e.frame}`;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function timeToFrame(timeSec: number, fps: number, frameCount: number): number {
  return clamp(Math.round(timeSec * fps), 0, frameCount - 1);
}

export function frameToTime(frame: number, fps: number): number {
  return Math.round((frame / fps) * 1000) / 1000;
}

/** Maps a pointer x within [0,width] to a frame, as a scrubber does. */
export function pointerToFrame(x: number, width: number, frameCount: number): number {
  if (width <= 0) return 0;
  return clamp(Math.round((x / width) * (frameCount - 1)), 0, frameCount - 1);
}

/**
 * Reduce a series to `columns` min/max pairs for canvas drawing.
 * Technique from wavesurfer.js (peaks per pixel column); own code.
 */
export function toPeaks(series: number[], columns: number): { min: number; max: number }[] {
  if (columns <= 0 || series.length === 0) return [];
  const out: { min: number; max: number }[] = [];
  const per = series.length / columns;
  for (let c = 0; c < columns; c++) {
    const a = Math.floor(c * per);
    const b = Math.max(a + 1, Math.floor((c + 1) * per));
    let min = Infinity;
    let max = -Infinity;
    for (let i = a; i < b && i < series.length; i++) {
      min = Math.min(min, series[i]);
      max = Math.max(max, series[i]);
    }
    out.push({ min, max });
  }
  return out;
}

/** Display text for a stat value: never fabricates; missing values name their state. */
export function statDisplay(stat: Stat, words: { unavailable: string; notEvaluated: string }): string {
  if (stat.value == null) return stat.status === "not_evaluated" ? words.notEvaluated : words.unavailable;
  return Number.isInteger(stat.value) ? String(stat.value) : stat.value.toFixed(1);
}

/** Linear colour step 0..1 into n discrete classes (for a legend that does not rely on hue alone). */
export function densityClass(v: number, classes: number): number {
  return clamp(Math.floor(clamp(v, 0, 1) * classes), 0, classes - 1);
}

/** Court aspect: doubles court 6.1 m x 13.4 m. */
export const COURT_ASPECT = 6.1 / 13.4;

/** Previous or next event frame relative to `current`; stays put when there is none. */
export function adjacentEvent(frames: number[], current: number, dir: -1 | 1): number {
  const sorted = [...frames].sort((a, b) => a - b);
  if (dir === 1) return sorted.find((f) => f > current) ?? current;
  for (let i = sorted.length - 1; i >= 0; i--) if (sorted[i] < current) return sorted[i];
  return current;
}

/** Events whose frame lies within `windowFrames` of `frame`, nearest first. */
export function eventsNear<T extends { frame: number }>(events: T[], frame: number, windowFrames: number): T[] {
  return events.filter((e) => Math.abs(e.frame - frame) <= windowFrames).sort((a, b) => Math.abs(a.frame - frame) - Math.abs(b.frame - frame));
}

/** Copy key for a heuristic shot suggestion. Always a suggestion, never a result. */
export function shotLabelKey(label: string): string {
  switch (label) {
    case "net_shot_suggested": return "labelNet";
    case "long_path_suggested": return "labelLong";
    case "short_path_suggested": return "labelShort";
    default: return "labelUnknown";
  }
}

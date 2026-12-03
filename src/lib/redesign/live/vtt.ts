// WebVTT tracks and chapter segments built from a local analysis, for any design version. Pure: no DOM, so it runs
// under `node --test`. The browser attaches the text as <track> elements through a Blob URL (see use-vtt-tracks.ts).
//
// Rally candidates become chapters (kind="chapters"); identity events become metadata cues (kind="metadata") whose
// payload is JSON. Both are derived results with their frame index; nothing is added that the files do not contain.
//
// `chapterSegments` and `segmentFill` are adapted from Vidstack Player's time-slider chapters
// (packages/vidstack/src/components/ui/sliders/time-slider/slider-chapters.ts: #fillGaps, #calcPercent),
// MIT License, Copyright (c) 2023 Rahim Alwer, https://github.com/vidstack/player. Rewritten for plain data.
import type { IdentityEvent, PlayerId, Rally } from "../mock/types.ts";

/** HH:MM:SS.mmm, the WebVTT timestamp form. Negative input is clamped to zero. */
export function vttTime(sec: number): string {
  const ms = Math.round(Math.max(0, sec) * 1000);
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const r = ms % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(r).padStart(3, "0")}`;
}

/** Cue text may not contain "-->" or a blank line; both are replaced so a label can never break the file. */
const cueText = (t: string) => t.replace(/-->/g, "→").replace(/\n\s*\n/g, "\n").trim();

/**
 * One chapter cue per rally candidate, in time order. A rally's end is its last frame, so the cue ends one frame
 * later (the end of that frame). Cue ids are `rally-<index>` so a player can link a cue back to its rally.
 */
export function chaptersVtt(rallies: readonly Rally[], fps: number, label: (r: Rally) => string): string {
  const lines = ["WEBVTT", "Kind: chapters", ""];
  // Times come from frame indices (frame / fps), as the playhead does; the files' rounded seconds can disagree by a frame.
  const startOf = (r: Rally) => (fps > 0 ? r.start.frame / fps : r.start.timeSec);
  const sorted = [...rallies].sort((a, b) => a.start.frame - b.start.frame);
  for (const r of sorted) {
    const end = fps > 0 ? (r.end.frame + 1) / fps : r.end.timeSec;
    if (!(end > startOf(r))) continue;
    lines.push(`rally-${r.index}`, `${vttTime(startOf(r))} --> ${vttTime(end)}`, cueText(label(r)), "");
  }
  return lines.join("\n");
}

/** Payload of an identity metadata cue. `frame` is the event's frame index in the analysis. */
export interface EventCuePayload { id: string; frame: number; player: PlayerId; kind: IdentityEvent["kind"]; confidence: number }

/**
 * One metadata cue per identity event, lasting `holdSec` from the event (so a caption can stay readable), JSON payload.
 * Events are sorted by frame; ties keep file order.
 */
export function eventsVtt(events: readonly IdentityEvent[], holdSec = 1.5): string {
  const lines = ["WEBVTT", "Kind: metadata", ""];
  const sorted = events.map((e, i) => ({ e, i })).sort((a, b) => a.e.evidence.frame - b.e.evidence.frame || a.i - b.i);
  for (const { e } of sorted) {
    const payload: EventCuePayload = { id: e.id, frame: e.evidence.frame, player: e.player, kind: e.kind, confidence: e.confidence };
    lines.push(e.id, `${vttTime(e.evidence.timeSec)} --> ${vttTime(e.evidence.timeSec + holdSec)}`, JSON.stringify(payload), "");
  }
  return lines.join("\n");
}

/** Reads a metadata cue's payload; returns null for text that is not a payload this module wrote. */
export function parseEventCue(text: string): EventCuePayload | null {
  try {
    const v = JSON.parse(text) as Partial<EventCuePayload>;
    if (typeof v.id !== "string" || typeof v.frame !== "number" || typeof v.player !== "string" || typeof v.kind !== "string" || typeof v.confidence !== "number") return null;
    return v as EventCuePayload;
  } catch {
    return null;
  }
}

/** A stretch of the scrubber: a rally candidate, or the time between rallies (a gap). Times in seconds. */
export interface ChapterSegment {
  kind: "rally" | "gap";
  /** The rally's index, or null for a gap. */
  rally: number | null;
  start: number;
  end: number;
  /** Share of the scrubber's width, in percent; the segments add up to 100. */
  widthPct: number;
}

/**
 * Splits [0, duration] into rally segments and the gaps between them, so a scrubber can draw one block per rally
 * (Vidstack fills the gaps the same way). Rallies outside the clip are dropped and overlaps are cut at the
 * previous end. The last segment takes the remaining width, so rounding never leaves a hole.
 */
export function chapterSegments(rallies: readonly Rally[], durationSec: number, fps: number): ChapterSegment[] {
  if (!(durationSec > 0)) return [];
  const spans = [...rallies]
    .map((r) => ({ rally: r.index, start: Math.max(0, fps > 0 ? r.start.frame / fps : r.start.timeSec), end: Math.min(durationSec, fps > 0 ? (r.end.frame + 1) / fps : r.end.timeSec) }))
    .filter((r) => r.end > r.start && r.start < durationSec)
    .sort((a, b) => a.start - b.start);
  const raw: Omit<ChapterSegment, "widthPct">[] = [];
  let cursor = 0;
  for (const s of spans) {
    const start = Math.max(cursor, s.start);
    if (s.end <= start) continue;
    if (start > cursor) raw.push({ kind: "gap", rally: null, start: cursor, end: start });
    raw.push({ kind: "rally", rally: s.rally, start, end: s.end });
    cursor = s.end;
  }
  if (cursor < durationSec) raw.push({ kind: "gap", rally: null, start: cursor, end: durationSec });
  let remaining = 100;
  return raw.map((s, i) => {
    const w = i === raw.length - 1 ? remaining : Math.round(((s.end - s.start) / durationSec) * 100_000) / 1000;
    remaining -= w;
    return { ...s, widthPct: Math.max(0, w) };
  });
}

/** How much of a segment lies before time `t`, in percent (0 before it, 100 after it). */
export function segmentFill(seg: Pick<ChapterSegment, "start" | "end">, t: number): number {
  if (t <= seg.start) return 0;
  if (t >= seg.end) return 100;
  return Math.round(((t - seg.start) / (seg.end - seg.start)) * 100_000) / 1000;
}

/** The segment that contains time `t` (the last one at the very end), or -1 without segments. */
export function segmentAt(segs: readonly ChapterSegment[], t: number): number {
  if (segs.length === 0) return -1;
  for (let i = 0; i < segs.length; i++) if (t < segs[i].end) return i;
  return segs.length - 1;
}

// Pure logic of the Courtside Watch channel: the evidence rail's items, which one is "now", and the scorebug's rally.
// No DOM, so it runs under `node --test`. Every item carries the frame index and time it comes from.
import type { Evidence, IdentityEvent, MockMatch, PlayerId, Rally } from "../../../lib/redesign/mock/types.ts";
import type { ContactRow } from "../../../lib/redesign/live/contacts.ts";

export type FeedItem =
  | { kind: "rally_start" | "rally_end"; key: string; evidence: Evidence; rally: number }
  | { kind: "identity"; key: string; evidence: Evidence; event: IdentityEvent }
  /** A contact candidate (or a contact a person confirmed or added) from the match document; never a rejected one. */
  | { kind: "contact"; key: string; evidence: Evidence; contact: ContactRow };

/** Kinds that ask a person to look: the identity is uncertain or may have switched. */
export const NEEDS_REVIEW: ReadonlySet<IdentityEvent["kind"]> = new Set(["uncertain", "swap_candidate"]);

/**
 * Rally starts and ends, every identity event and the counted contacts (rejected candidates left out), by frame; at
 * the same frame a rally start comes first and a rally end last.
 */
export function feedItems(m: Pick<MockMatch, "rallies" | "identityEvents">, contacts: readonly ContactRow[] = []): FeedItem[] {
  const items: FeedItem[] = [];
  for (const r of m.rallies) {
    items.push({ kind: "rally_start", key: `rs${r.index}`, evidence: r.start, rally: r.index });
    items.push({ kind: "rally_end", key: `re${r.index}`, evidence: r.end, rally: r.index });
  }
  for (const e of m.identityEvents) items.push({ kind: "identity", key: e.id, evidence: e.evidence, event: e });
  for (const c of contacts) {
    if (c.status === "rejected") continue;
    items.push({ kind: "contact", key: `ct-${c.id}`, evidence: { frame: c.frame, timeSec: c.timeSec }, contact: c });
  }
  const order = { rally_start: 0, identity: 1, contact: 2, rally_end: 3 } as const;
  return items
    .map((it, i) => ({ it, i }))
    .sort((a, b) => a.it.evidence.frame - b.it.evidence.frame || order[a.it.kind] - order[b.it.kind] || a.i - b.i)
    .map(({ it }) => it);
}

/** Index of the last item at or before the frame (the "now" item), or -1 before the first. Binary search. */
export function nowIndex(items: readonly FeedItem[], frame: number): number {
  let lo = 0, hi = items.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (items[mid].evidence.frame <= frame) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

/** Keeps only the items a filter allows: everything, rallies only, contacts only, or identity events that need review. */
export type FeedFilter = "all" | "rallies" | "contacts" | "review";
export function filterFeed(items: readonly FeedItem[], f: FeedFilter): FeedItem[] {
  if (f === "all") return [...items];
  if (f === "rallies") return items.filter((i) => i.kind === "rally_start" || i.kind === "rally_end");
  if (f === "contacts") return items.filter((i) => i.kind === "contact");
  return items.filter((i) => i.kind === "identity" && NEEDS_REVIEW.has(i.event.kind));
}

/** The rally candidate that contains the frame, with its position (1-based), or null between rallies. */
export function rallyAt(rallies: readonly Rally[], frame: number): { rally: Rally; ordinal: number } | null {
  const sorted = [...rallies].sort((a, b) => a.start.frame - b.start.frame);
  for (let i = 0; i < sorted.length; i++) {
    const r = sorted[i];
    if (frame >= r.start.frame && frame <= r.end.frame) return { rally: r, ordinal: i + 1 };
  }
  return null;
}

/** The next and previous rally starts from a frame, for chapter skipping. Null when there is none. */
export function adjacentRallyStart(rallies: readonly Rally[], frame: number, dir: 1 | -1): number | null {
  const starts = rallies.map((r) => r.start.frame).sort((a, b) => a - b);
  if (dir === 1) return starts.find((f) => f > frame) ?? null;
  // Going back from inside a rally first returns to that rally's start (as a media player's "previous chapter").
  const before = starts.filter((f) => f < frame);
  return before.length ? before[before.length - 1] : null;
}

/** Players with a box in the frame, in roster order, for the scorebug's "on screen" readout. */
export function playersOnScreen(roster: readonly PlayerId[], present: Iterable<PlayerId | null>): PlayerId[] {
  const set = new Set(present);
  return roster.filter((p) => set.has(p));
}

/**
 * Data density without the overlay files (the offline example, or before they load): per player the share of frames
 * per bin with a court detection, and for the shuttle the share of motion bins with a detected step. Same scale (0..1)
 * as `densityStrips` in the shared overlay module.
 */
export function densityFromMatch(m: Pick<MockMatch, "frameCount" | "detections" | "activityBins" | "roster">, bins = 120): Record<string, number[]> {
  const n = Math.max(1, Math.min(bins, m.frameCount || 1));
  const per = Math.max(1, m.frameCount) / n;
  const size = (i: number) => Math.min(m.frameCount, Math.floor((i + 1) * per)) - Math.floor(i * per);
  const roster = m.roster ?? ["P1", "P2"];
  const out: Record<string, number[]> = {};
  for (const p of roster) {
    const frames = new Set<number>();
    for (const d of m.detections) if (d.player === p && d.frame >= 0 && d.frame < m.frameCount) frames.add(d.frame);
    const counts = new Array<number>(n).fill(0);
    for (const f of frames) counts[Math.min(n - 1, Math.floor(f / per))]++;
    out[p] = counts.map((c, i) => (size(i) > 0 ? Math.min(1, c / size(i)) : 0));
  }
  const a = m.activityBins;
  out.shuttle = Array.from({ length: n }, (_, i) => {
    const lo = Math.floor((i / n) * a.length), hi = Math.max(lo + 1, Math.floor(((i + 1) / n) * a.length));
    let hit = 0;
    for (let j = lo; j < hi && j < a.length; j++) if (a[j] > 0) hit++;
    return a.length ? hit / (hi - lo) : 0;
  });
  return out;
}

/** One row of the rundown: a rally candidate with its length, shuttle detection share and identity events inside it. */
/** Copy key for what a chapter is: a pipeline or match-document candidate, or a rally a person set. */
export const rallyKindKey = (r: Pick<Rally, "origin"> | null | undefined): string => (r?.origin === "person" ? "setByPerson" : "candidate");

export interface RundownRow {
  rally: Rally;
  ordinal: number;
  frames: number;
  seconds: number;
  /** Share of the rally's frames with a shuttle detection (from rallies.json or the match document), 0..1; null when unknown. */
  shuttleShare: number | null;
  events: number;
  toReview: number;
}

export function rundown(m: Pick<MockMatch, "rallies" | "identityEvents" | "fps">): RundownRow[] {
  return [...m.rallies].sort((a, b) => a.start.frame - b.start.frame).map((r, i) => {
    const inside = m.identityEvents.filter((e) => e.evidence.frame >= r.start.frame && e.evidence.frame <= r.end.frame);
    const frames = r.end.frame - r.start.frame + 1;
    return {
      rally: r, ordinal: i + 1, frames, seconds: m.fps > 0 ? frames / m.fps : 0,
      shuttleShare: r.coverageUnknown ? null : r.shuttleCoverage, events: inside.length, toReview: inside.filter((e) => NEEDS_REVIEW.has(e.kind)).length,
    };
  });
}

/** How playback treats the end of the rally it started in. */
export type PlayMode = "through" | "stop" | "loop";

/**
 * What to do when the playhead passes the end of the rally playback started in. "through" never stops; "stop" pauses
 * on the rally's last frame; "loop" returns to its first frame. Null rally (playback started between rallies): nothing.
 */
/** The rally playback starting at this frame belongs to: none when it starts on a rally's last frame (play on past it). */
export function rallyForPlayback(rallies: readonly Rally[], frame: number): Rally | null {
  const at = rallyAt(rallies, frame);
  return at && frame < at.rally.end.frame ? at.rally : null;
}

export function atRallyEnd(mode: PlayMode, rally: Pick<Rally, "start" | "end"> | null, frame: number): { kind: "none" } | { kind: "stop"; frame: number } | { kind: "loop"; frame: number } {
  if (mode === "through" || !rally || frame <= rally.end.frame) return { kind: "none" };
  return mode === "stop" ? { kind: "stop", frame: rally.end.frame } : { kind: "loop", frame: rally.start.frame };
}

/** RFC 4180 quoting: a field with a comma, quote or line break is wrapped and its quotes doubled. */
export const csvCell = (v: string | number | null): string => {
  const s = v == null ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * The rundown as CSV, made in the browser: one row per rally candidate with frames and times (the evidence), its
 * length, shuttle detection share and identity events. Every row says the segmentation is unvalidated.
 */
/** Where a tick sits on the chapter bar, in percent: on the same time scale as the chapter segments (frame / fps). */
export function tickPct(frame: number, fps: number, durationSec: number): number {
  if (!(fps > 0) || !(durationSec > 0)) return 0;
  return Math.max(0, Math.min(100, (frame / fps / durationSec) * 100));
}

export function rundownCsv(rows: readonly RundownRow[], jobId: string, source: "pipeline" | "match" = "pipeline"): string {
  const header = ["job_id", "rally_ordinal", "rally_index", "start_frame", "start_s", "end_frame", "end_s", "length_frames", "length_s",
    "shuttle_detected_share", "identity_events", "identity_events_to_review", "set_by", "segmentation_status", "chapter_source"];
  const lines = rows.map((r) => [jobId, r.ordinal, r.rally.index, r.rally.start.frame, r.rally.start.timeSec.toFixed(3), r.rally.end.frame,
    r.rally.end.timeSec.toFixed(3), r.frames, r.seconds.toFixed(3), r.shuttleShare == null ? "" : r.shuttleShare.toFixed(3), r.events, r.toReview,
    r.rally.origin === "person" ? "person" : "automatic", r.rally.origin === "person" ? "set_by_person" : "unvalidated", source === "match" ? "match_document" : "rallies_json"]);
  return [header, ...lines].map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** The backend's files for one analysis, by role. Raw outputs are never edited; derived files are rebuilt. */
export { EXPORT_GROUPS } from "../../../lib/redesign/live/files.ts";

/**
 * The question "Ask about this moment" prepares: it names the time, the frame and the rally candidate (or "between
 * rallies"), so the coach can answer from the derived data at that point. The template comes from the copy.
 */
export function momentQuestion(template: string, clock: string, frame: number, rallyLabel: string): string {
  return template.replace("{time}", clock).replace("{frame}", String(frame)).replace("{rally}", rallyLabel);
}

/**
 * The question "Ask about this contact" prepares: time, frame, who (or that no player was near), the status and the
 * label with its source, all as the panel shows them. The template comes from the copy; nothing asks for a speed.
 */
export function contactQuestion(template: string, v: { clock: string; frame: number; who: string; status: string; label: string }): string {
  return template.replace("{time}", v.clock).replace("{frame}", String(v.frame)).replace("{who}", v.who).replace("{status}", v.status).replace("{label}", v.label);
}

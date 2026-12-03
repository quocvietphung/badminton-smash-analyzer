// Rally boundaries a person sets, shaped exactly as the backend accepts them (backend/app/services/corrections.py,
// type "rally_boundary") and read back from the match document (GET /api/v1/analyses/{id}/match, schema
// smashlab.match/v1). Pure: no fetch, no DOM, so it runs under `node --test`.
//
// How the backend applies them (backend/app/analytics/rallies.py, merge_with_human_boundaries): every saved boundary
// becomes a confirmed rally with source "manual"; an automatic candidate that a person's boundary covers by more than
// half is superseded and left out. A boundary is stored in corrections.json (append-only, no delete); the raw output
// is never touched and rallies.json (the pipeline's candidates) is not rebuilt. So the match document, not
// rallies.json, is where a saved boundary shows up.
import type { OverlayIndex } from "./overlay.ts";
import type { Rally } from "../mock/types.ts";

/** How the match document labels a rally. Candidates and uncertain rallies are automatic and unvalidated. */
export type RallyStatus = "candidate" | "uncertain" | "confirmed";
export type RallySource = "contact_sequence" | "shuttle_runs" | "manual";

/** The fields of one match-document rally the lab reads. */
export interface MatchRallyLite {
  index: number;
  startFrame: number;
  endFrame: number;
  status: RallyStatus;
  source: RallySource;
  validated: boolean;
  /** Share of frames with a shuttle detection, as the backend computed it; null for a person's boundary. */
  shuttleCoverage: number | null;
  /** How many counted contacts the backend found inside; null when it did not count them. */
  contacts: number | null;
}

/** The rally block of the match document: how the list was made, and its items. */
export interface MatchRallies {
  method: string | null;
  items: MatchRallyLite[];
}

const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Reads the rally block of a match document. Items with missing or inconsistent frames are dropped, never repaired;
 * an unknown status or source is read as the most cautious value (uncertain, automatic). Null when there is no block.
 */
export function parseMatchRallies(raw: unknown): MatchRallies | null {
  if (!raw || typeof raw !== "object") return null;
  const block = (raw as { rallies?: unknown }).rallies;
  if (!block || typeof block !== "object") return null;
  const items = (block as { items?: unknown }).items;
  if (!Array.isArray(items)) return null;
  const out: MatchRallyLite[] = [];
  for (const it of items) {
    if (!it || typeof it !== "object") continue;
    const r = it as Record<string, unknown>;
    if (!isInt(r.start_frame) || !isInt(r.end_frame) || r.start_frame < 0 || r.end_frame < r.start_frame) continue;
    const status: RallyStatus = r.status === "candidate" || r.status === "confirmed" ? r.status : "uncertain";
    const source: RallySource = r.source === "manual" || r.source === "contact_sequence" ? r.source : "shuttle_runs";
    const evidence = (r.evidence && typeof r.evidence === "object" ? r.evidence : {}) as Record<string, unknown>;
    out.push({
      index: isInt(r.index) ? r.index : out.length + 1,
      startFrame: r.start_frame,
      endFrame: r.end_frame,
      // A confirmed rally counts as a person's only when the backend says so (source "manual").
      status: status === "confirmed" && source !== "manual" ? "uncertain" : status,
      source,
      validated: r.validated === true && source === "manual",
      shuttleCoverage: isNum(evidence.shuttle_coverage) ? Math.max(0, Math.min(1, evidence.shuttle_coverage)) : null,
      contacts: isInt(r.contacts) ? r.contacts : isInt(evidence.contacts) ? evidence.contacts : null,
    });
  }
  out.sort((a, b) => a.startFrame - b.startFrame || a.endFrame - b.endFrame);
  const method = (block as { method?: unknown }).method;
  return { method: typeof method === "string" ? method : null, items: out };
}

/** Who set a rally's boundaries: the backend's heuristic (unvalidated) or a person. */
export const rallyOrigin = (r: Pick<MatchRallyLite, "source">): "automatic" | "person" => (r.source === "manual" ? "person" : "automatic");

export interface RallyBoundaryPayload {
  type: "rally_boundary";
  /** The rally being corrected (its index in the match document when the person edited it); omitted to add a rally. */
  rally_index?: number;
  start_frame: number;
  end_frame: number;
  note?: string;
}

export type BoundaryProblem = "interval" | "note" | "index";
/** Backend limit on the note field. */
export const BOUNDARY_NOTE_LIMIT = 280;

/**
 * Mirrors the backend's validation (start before end, both inside the video, a positive rally index or none) so the
 * person hears early; the backend validates again.
 */
export function buildBoundaryPayload(
  draft: { rallyIndex: number | null; start: number; end: number; note: string },
  frameCount: number,
): { ok: true; payload: RallyBoundaryPayload } | { ok: false; problem: BoundaryProblem } {
  const { start, end, rallyIndex } = draft;
  if (rallyIndex != null && (!isInt(rallyIndex) || rallyIndex < 1)) return { ok: false, problem: "index" };
  if (!isInt(start) || !isInt(end) || start < 0 || start >= end || end >= frameCount) return { ok: false, problem: "interval" };
  const note = draft.note.trim();
  if (note.length > BOUNDARY_NOTE_LIMIT) return { ok: false, problem: "note" };
  return {
    ok: true,
    payload: { type: "rally_boundary", ...(rallyIndex != null ? { rally_index: rallyIndex } : {}), start_frame: start, end_frame: end, ...(note ? { note } : {}) },
  };
}

/** Saved rally boundaries from GET /corrections, in the order they were saved. */
export function savedBoundaries<T extends { type: string; start_frame?: number | null; end_frame?: number | null }>(entries: readonly T[]): T[] {
  return entries.filter((e) => e.type === "rally_boundary" && isInt(e.start_frame) && isInt(e.end_frame));
}

/** Fraction of an automatic candidate a boundary covers, as the backend measures it (inclusive frames). */
export function coverShare(candidate: { startFrame: number; endFrame: number }, boundary: { startFrame: number; endFrame: number }): number {
  const span = candidate.endFrame - candidate.startFrame + 1;
  if (span <= 0) return 0;
  const overlap = Math.max(0, Math.min(candidate.endFrame, boundary.endFrame) - Math.max(candidate.startFrame, boundary.startFrame) + 1);
  return overlap / span;
}

/** The backend's rule: a candidate covered by more than half by a person's boundary is superseded (SUPERSEDE_OVERLAP). */
export const SUPERSEDE_OVERLAP = 0.5;

/** The automatic candidates a draft boundary would replace when saved, so the person sees the effect first. */
export function wouldSupersede(items: readonly MatchRallyLite[], draft: { start: number; end: number }): MatchRallyLite[] {
  if (!(draft.end > draft.start)) return [];
  return items.filter((r) => rallyOrigin(r) === "automatic" && coverShare(r, { startFrame: draft.start, endFrame: draft.end }) > SUPERSEDE_OVERLAP);
}

/**
 * Share of frames in [start, end] with a shuttle detection, counted from the detected (not refined) frames the lab
 * loaded from shuttle_trajectory.json. Null when the frames are not loaded: the value is then shown as Unavailable.
 */
export function detectedShare(detectedFrames: ReadonlySet<number> | null, start: number, end: number): number | null {
  if (!detectedFrames || end < start) return null;
  let n = 0;
  for (let f = start; f <= end; f++) if (detectedFrames.has(f)) n++;
  return n / (end - start + 1);
}

/**
 * The frame to edit from: a draft starts at the rally's frames, or for a new rally at the playhead plus one second
 * (clamped inside the video, at least one frame long). Null when the video is shorter than two frames.
 */
export function newRallyDraft(playhead: number, fps: number, frameCount: number): { start: number; end: number } | null {
  if (frameCount < 2) return null;
  const start = Math.max(0, Math.min(frameCount - 2, Math.round(playhead)));
  const end = Math.max(start + 1, Math.min(frameCount - 1, start + Math.max(1, Math.round(fps))));
  return { start, end };
}

/** The frames with a detected (not refined) shuttle point in the overlay index, for `detectedShare`. */
export function detectedFrameSet(index: Pick<OverlayIndex, "shuttle"> | null): Set<number> | null {
  if (!index) return null;
  return new Set(index.shuttle.filter((p) => !p.refined).map((p) => p.frame));
}

/**
 * The match document's rally list as chapters (the view model's Rally), so Watch can show the rallies with a person's
 * boundaries applied instead of the pipeline's candidates in rallies.json. Times are frame / fps, as the backend's
 * own times. A person's rally has no shuttle share from the backend: it is marked unknown, never filled in.
 */
export function chapterRallies(items: readonly MatchRallyLite[], fps: number): Rally[] {
  const t = (f: number) => (fps > 0 ? f / fps : 0);
  return [...items]
    .sort((a, b) => a.startFrame - b.startFrame || a.endFrame - b.endFrame)
    .map((r, i) => ({
      index: i + 1,
      start: { frame: r.startFrame, timeSec: t(r.startFrame) },
      end: { frame: r.endFrame, timeSec: t(r.endFrame) },
      shots: r.contacts,
      winner: null,
      shuttleCoverage: r.shuttleCoverage ?? 0,
      origin: rallyOrigin(r),
      ...(r.shuttleCoverage == null ? { coverageUnknown: true } : {}),
    }));
}

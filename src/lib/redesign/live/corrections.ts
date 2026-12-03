// Manual identity corrections for a real analysis, shaped exactly as the backend accepts them
// (backend/app/services/corrections.py). Pure: no fetch, no DOM, so it runs under `node --test`.
// The backend stores each correction in corrections.json next to the raw output, never edits the raw files, and
// rebuilds the derived files from raw + corrections. For the same track and frame, a later correction overrides an
// earlier one (forced_identities). There is no delete: a correction is undone by a later one.

/** Backend limit on the note field. */
export const NOTE_LIMIT = 280;
/** Identities the backend accepts per analysis size (IDENTITY_KEYS). */
export const IDENTITIES: Record<number, readonly string[]> = { 2: ["P1", "P2"], 4: ["P1", "P2", "P3", "P4"] };

export const identitiesFor = (players: number): readonly string[] => IDENTITIES[players] ?? IDENTITIES[2];

/** One entry of GET /api/v1/analyses/{id}/corrections. Unknown fields are ignored. */
export interface CorrectionEntry {
  id: string;
  type: string;
  created_at?: number | null;
  track_id?: number | null;
  identity?: string | null;
  start_frame?: number | null;
  end_frame?: number | null;
  mode?: string | null;
  corners_px?: Array<[number, number]> | null;
  note?: string | null;
  frame?: number | null;
  /** rally_boundary: the rally a person corrected; absent when they added one. */
  rally_index?: number | null;
  /** contact_review: confirmed, rejected or added. */
  decision?: string | null;
  /** shot_label: the label a person set. */
  shot_type?: string | null;
  /** contact_review and shot_label: the player a person named. */
  player?: string | null;
  /** hit_frame: the frame a person marked as the hit, next to the candidate at `frame`. */
  hit_frame?: number | null;
}

export interface IdentityPayload {
  type: "identity";
  track_id: number;
  identity: string;
  start_frame: number;
  end_frame: number;
  note?: string;
}

/** Half a second either side of a frame, inside the video: the studio's default interval (intervalAround). */
export function defaultInterval(frame: number, fps: number, frameCount: number): { start: number; end: number } {
  const radius = Math.max(1, Math.round(fps / 2));
  const start = Math.max(0, Math.min(frameCount - 1, frame - radius));
  const end = Math.max(start, Math.min(frameCount - 1, frame + radius));
  return { start, end };
}

export type DraftProblem = "track" | "identity" | "interval" | "note";

/** Mirrors the backend's validation so the user hears early; the backend validates again. */
export function buildIdentityPayload(
  draft: { trackId: number | null | undefined; identity: string; start: number; end: number; note: string },
  players: number,
  frameCount: number,
): { ok: true; payload: IdentityPayload } | { ok: false; problem: DraftProblem } {
  if (draft.trackId == null || !Number.isInteger(draft.trackId) || draft.trackId < 0) return { ok: false, problem: "track" };
  if (!identitiesFor(players).includes(draft.identity)) return { ok: false, problem: "identity" };
  const { start, end } = draft;
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start || end >= frameCount) return { ok: false, problem: "interval" };
  const note = draft.note.trim();
  if (note.length > NOTE_LIMIT) return { ok: false, problem: "note" };
  return { ok: true, payload: { type: "identity", track_id: draft.trackId, identity: draft.identity, start_frame: start, end_frame: end, ...(note ? { note } : {}) } };
}

/** The latest saved identity correction for this track that covers the frame, as the backend applies it. */
export function coveringCorrection(entries: readonly CorrectionEntry[], trackId: number | null | undefined, frame: number): CorrectionEntry | null {
  if (trackId == null) return null;
  let found: CorrectionEntry | null = null;
  for (const e of entries) {
    if (e.type !== "identity" || e.track_id !== trackId || e.start_frame == null || e.end_frame == null) continue;
    if (frame < e.start_frame || frame > e.end_frame) continue;
    found = e; // file order is append order, so the last match wins, as in forced_identities
  }
  return found;
}

/** Entries in the order they were saved (created_at, then file order). */
export function sortEntries(entries: readonly CorrectionEntry[]): CorrectionEntry[] {
  return entries.map((e, i) => ({ e, i })).sort((a, b) => (a.e.created_at ?? 0) - (b.e.created_at ?? 0) || a.i - b.i).map(({ e }) => e);
}

/** Backend error codes on a correction, mapped to lab copy keys. */
export const SAVE_ERROR_KEY: Record<string, string> = {
  not_ready: "corrErrNotReady",
  not_recomputable: "corrErrNotRecomputable",
  invalid_correction: "corrErrInvalid",
  recompute_failed: "corrErrRecompute",
  dataset_rebuild_failed: "corrErrRecompute",
  backend_offline: "ingErrOffline",
};

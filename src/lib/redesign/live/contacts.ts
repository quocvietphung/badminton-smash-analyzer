// Contact candidates and shot labels of the match document (GET /api/v1/analyses/{id}/match, schema
// smashlab.match/v1), and the two corrections a person makes on them, shaped exactly as the backend accepts them
// (backend/app/services/corrections.py: "contact_review", "shot_label" and "hit_frame"). Pure: no fetch, no DOM.
//
// A contact candidate is a frame where the image-space shuttle path turns near a player (a heuristic). It is not a
// racket-contact measurement. It stays a candidate until a person confirms or rejects it; a rejected candidate stays
// listed but is not counted. A shot label from the trajectory rules is an unverified estimate; a person's label
// replaces it in the shot list and the estimate is kept beside it (backend/app/analytics/match.py).
//
// A hit frame is a person's annotation: the frame where they see racket and shuttle meet, stored next to the shot
// built on the candidate (ground truth for timing). It is what a person marked, never a measurement by SmashLab.

import { parseMatchRallies } from "./rally-boundaries.ts";

export type ContactStatus = "candidate" | "confirmed" | "rejected";
export type ContactDecision = "confirmed" | "rejected" | "added";
/** Who gave a shot its type: a person, the unverified trajectory estimate, or nobody. */
export type LabelSource = "manual" | "trajectory_estimate" | "none";

export interface ContactEvidenceLite {
  turnDeg: number | null;
  stepBeforePx: number | null;
  stepAfterPx: number | null;
  distanceToPlayerPx: number | null;
  shuttleConfidence: number | null;
}

export interface ContactRow {
  id: string;
  frame: number;
  /** Time as the backend reports it for this frame. */
  timeSec: number;
  player: string | null;
  /** The tracker id of the player box nearest the turn, when the backend found one. */
  trackId: number | null;
  status: ContactStatus;
  /** "manual" for a contact a person added. */
  source: "heuristic" | "manual";
  evidence: ContactEvidenceLite | null;
  /** The shot built on this contact, when the backend built one. */
  shot: { type: string; source: LabelSource; estimate: string | null; flags: string[]; rallyId: string | null; hitFrame: number | null } | null;
}

export interface MatchContacts {
  /** The identities of the analysis ("P1".."P4"). */
  players: string[];
  /** The shot types the backend accepts for a label. */
  types: string[];
  /** Frames within which a correction finds its contact or shot (the backend's dedupe window). */
  window: number;
  rows: ContactRow[];
}

const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** The six product classes plus unknown, as the backend lists them; used when the document does not list them. */
export const DEFAULT_SHOT_TYPES = ["smash", "clear", "drop", "drive", "net_shot", "lift", "unknown"] as const;

/** Reads contacts and their shots. Items without a whole frame are dropped, never repaired. Null without a contact block. */
export function parseMatchContacts(raw: unknown): MatchContacts | null {
  const doc = obj(raw);
  const block = obj(doc?.contacts);
  if (!doc || !block || !Array.isArray(block.items)) return null;
  const fps = num(doc.fps) ?? 0;
  const shotsBlock = obj(doc.shots);
  const shotItems = Array.isArray(shotsBlock?.items) ? (shotsBlock!.items as unknown[]) : [];
  const shotByContact = new Map<string, Record<string, unknown>>();
  for (const s of shotItems) {
    const o = obj(s);
    const id = str(o?.contact_id);
    if (o && id) shotByContact.set(id, o);
  }
  const rows: ContactRow[] = [];
  for (const it of block.items as unknown[]) {
    const c = obj(it);
    if (!c || !isInt(c.frame) || c.frame < 0) continue;
    const id = str(c.id) ?? `f${c.frame}`;
    const status: ContactStatus = c.status === "confirmed" || c.status === "rejected" ? c.status : "candidate";
    const ev = obj(c.evidence);
    const shot = shotByContact.get(id);
    const traj = obj(shot?.trajectory);
    const typeSource = shot?.type_source;
    rows.push({
      id,
      frame: c.frame,
      timeSec: num(c.time_s) ?? (fps > 0 ? c.frame / fps : 0),
      player: str(c.player),
      trackId: isInt(c.track_id) ? c.track_id : null,
      status,
      source: c.source === "manual" ? "manual" : "heuristic",
      evidence: ev ? {
        turnDeg: num(ev.turn_deg), stepBeforePx: num(ev.step_before_px), stepAfterPx: num(ev.step_after_px),
        distanceToPlayerPx: num(ev.distance_to_player_px), shuttleConfidence: num(ev.shuttle_confidence),
      } : null,
      shot: shot ? {
        type: str(shot.type) ?? "unknown",
        source: typeSource === "manual" || typeSource === "trajectory_estimate" ? typeSource : "none",
        estimate: str(traj?.best_guess_label),
        flags: Array.isArray(shot.flags) ? (shot.flags as unknown[]).filter((f): f is string => typeof f === "string") : [],
        rallyId: str(shot.rally_id),
        hitFrame: isInt(shot.hit_frame) && shot.hit_frame >= 0 ? shot.hit_frame : null,
      } : null,
    });
  }
  rows.sort((a, b) => a.frame - b.frame);
  const players = Array.isArray(doc.players) ? (doc.players as unknown[]).filter((p): p is string => typeof p === "string") : [];
  const listed = Array.isArray(shotsBlock?.types) ? (shotsBlock!.types as unknown[]).filter((t): t is string => typeof t === "string") : [];
  return {
    players: players.length ? players : ["P1", "P2"],
    types: listed.length ? listed : [...DEFAULT_SHOT_TYPES],
    window: isInt(block.dedupe_window_frames) && block.dedupe_window_frames > 0 ? block.dedupe_window_frames : 1,
    rows,
  };
}

export type ContactFilter = "all" | "open" | "confirmed" | "rejected";
export const CONTACT_FILTERS: ContactFilter[] = ["all", "open", "confirmed", "rejected"];

export function filterContacts(rows: readonly ContactRow[], f: ContactFilter): ContactRow[] {
  if (f === "all") return [...rows];
  if (f === "open") return rows.filter((r) => r.status === "candidate");
  return rows.filter((r) => r.status === f);
}

export function contactCounts(rows: readonly ContactRow[]): Record<ContactFilter, number> {
  return {
    all: rows.length,
    open: rows.filter((r) => r.status === "candidate").length,
    confirmed: rows.filter((r) => r.status === "confirmed").length,
    rejected: rows.filter((r) => r.status === "rejected").length,
  };
}

/** The next candidate a person has not decided, after the given frame (wrapping to the first); null when none is left. */
export function nextOpen(rows: readonly ContactRow[], afterFrame: number): ContactRow | null {
  const open = rows.filter((r) => r.status === "candidate");
  return open.find((r) => r.frame > afterFrame) ?? open[0] ?? null;
}

export interface ContactReviewPayload { type: "contact_review"; frame: number; decision: ContactDecision; player?: string; note?: string }
export interface ShotLabelPayload { type: "shot_label"; frame: number; shot_type: string; player?: string; note?: string }
export interface HitFramePayload { type: "hit_frame"; frame: number; hit_frame: number; note?: string }
export type ContactProblem = "frame" | "player" | "decision" | "type" | "note" | "hit";
const NOTE_LIMIT = 280;

/** Mirrors the backend's checks: a frame inside the video, a player of this analysis, an added contact needs a player. */
export function buildContactReview(
  d: { frame: number; decision: ContactDecision; player: string | null; note?: string },
  frameCount: number,
  players: readonly string[],
): { ok: true; payload: ContactReviewPayload } | { ok: false; problem: ContactProblem } {
  if (!isInt(d.frame) || d.frame < 0 || d.frame >= frameCount) return { ok: false, problem: "frame" };
  if (!["confirmed", "rejected", "added"].includes(d.decision)) return { ok: false, problem: "decision" };
  if (d.player != null && !players.includes(d.player)) return { ok: false, problem: "player" };
  if (d.decision === "added" && d.player == null) return { ok: false, problem: "player" };
  const note = (d.note ?? "").trim();
  if (note.length > NOTE_LIMIT) return { ok: false, problem: "note" };
  return {
    ok: true,
    payload: { type: "contact_review", frame: d.frame, decision: d.decision, ...(d.player != null && d.decision !== "rejected" ? { player: d.player } : {}), ...(note ? { note } : {}) },
  };
}

export function buildShotLabel(
  d: { frame: number; shotType: string; player: string | null; note?: string },
  frameCount: number,
  players: readonly string[],
  types: readonly string[],
): { ok: true; payload: ShotLabelPayload } | { ok: false; problem: ContactProblem } {
  if (!isInt(d.frame) || d.frame < 0 || d.frame >= frameCount) return { ok: false, problem: "frame" };
  if (!types.includes(d.shotType)) return { ok: false, problem: "type" };
  if (d.player != null && !players.includes(d.player)) return { ok: false, problem: "player" };
  const note = (d.note ?? "").trim();
  if (note.length > NOTE_LIMIT) return { ok: false, problem: "note" };
  return { ok: true, payload: { type: "shot_label", frame: d.frame, shot_type: d.shotType, ...(d.player != null ? { player: d.player } : {}), ...(note ? { note } : {}) } };
}

/**
 * Whether a frame already has a contact within the backend's window: an "added" contact there would sit beside an
 * existing one, so the editor offers to confirm that one instead.
 */
export function contactNear(rows: readonly ContactRow[], frame: number, window: number): ContactRow | null {
  let best: ContactRow | null = null;
  for (const r of rows) {
    const d = Math.abs(r.frame - frame);
    if (d <= window && (!best || d < Math.abs(best.frame - frame))) best = r;
  }
  return best;
}

/**
 * A person's hit frame for the shot at `frame`, shaped as the backend accepts it: both frames whole and inside the
 * video. The backend attaches it to the shot nearest `frame` within its window, so the row must have a shot.
 */
export function buildHitFrame(
  d: { frame: number; hitFrame: number; note?: string },
  frameCount: number,
): { ok: true; payload: HitFramePayload } | { ok: false; problem: ContactProblem } {
  if (!isInt(d.frame) || d.frame < 0 || d.frame >= frameCount) return { ok: false, problem: "frame" };
  if (!isInt(d.hitFrame) || d.hitFrame < 0 || d.hitFrame >= frameCount) return { ok: false, problem: "hit" };
  const note = (d.note ?? "").trim();
  if (note.length > NOTE_LIMIT) return { ok: false, problem: "note" };
  return { ok: true, payload: { type: "hit_frame", frame: d.frame, hit_frame: d.hitFrame, ...(note ? { note } : {}) } };
}

/** Signed distance of a hit frame from its candidate, in frames and seconds (negative: before the candidate). */
export function hitOffset(candidateFrame: number, hitFrame: number, fps: number): { frames: number; seconds: number | null } {
  const frames = hitFrame - candidateFrame;
  return { frames, seconds: fps > 0 ? frames / fps : null };
}

export interface HitTiming {
  /** How many candidates carry a person's hit frame. */
  n: number;
  /** Signed distance hit − candidate in frames: median, smallest and largest. */
  medianFrames: number;
  minFrames: number;
  maxFrames: number;
  /** The median in seconds; null without a frame rate. */
  medianSec: number | null;
  /** The candidate frames the marks belong to, for evidence links. */
  frames: number[];
}

/**
 * How far a person's hit frames lie from the heuristic's candidate frames, over the candidates a person marked (not
 * rejected). It compares the heuristic with that person's marks only: a description, not a validation. Null when no
 * candidate has a mark.
 */
export function hitTiming(rows: readonly ContactRow[], fps: number): HitTiming | null {
  const marked = rows.filter((r) => r.status !== "rejected" && r.shot?.hitFrame != null);
  if (marked.length === 0) return null;
  const d = marked.map((r) => (r.shot!.hitFrame as number) - r.frame).sort((a, b) => a - b);
  const mid = d.length >> 1;
  const median = d.length % 2 ? d[mid] : (d[mid - 1] + d[mid]) / 2;
  return { n: d.length, medianFrames: median, minFrames: d[0], maxFrames: d[d.length - 1], medianSec: fps > 0 ? median / fps : null, frames: marked.map((r) => r.frame) };
}

/**
 * The counted contacts (rejected ones left out) whose caption is on screen at `frame`: from the contact's frame for
 * `holdFrames` frames, so a caption stays readable. Sorted by frame; at most `max`, the latest kept.
 */
export function contactsAt(rows: readonly ContactRow[], frame: number, holdFrames: number, max = 1): ContactRow[] {
  const on = rows.filter((r) => r.status !== "rejected" && frame >= r.frame && frame < r.frame + Math.max(1, holdFrames));
  return on.sort((a, b) => a.frame - b.frame).slice(-max);
}

export interface ReviewSummary {
  /** Contact candidates a person decided (confirmed, rejected or added), and all listed. */
  decided: number;
  all: number;
  /** Rallies whose boundaries a person set. */
  personRallies: number;
}

/** What a person has reviewed in one analysis, from its match document; null when the document has no contact block. */
export function reviewSummary(raw: unknown): ReviewSummary | null {
  const c = parseMatchContacts(raw);
  if (!c) return null;
  const rallies = parseMatchRallies(raw);
  const personRallies = rallies ? rallies.items.filter((r) => r.source === "manual").length : 0;
  return { decided: c.rows.filter((r) => r.status !== "candidate").length, all: c.rows.length, personRallies };
}

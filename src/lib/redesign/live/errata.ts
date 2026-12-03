// The review ledger of one analysis, as plain data: which identity events still ask for a person, which a saved
// correction already covers, and what each saved correction says. Pure (no fetch, no DOM), so it runs under
// `node --test` and every version can read the same ledger. Corrections are read from the backend's
// corrections.json (GET /api/v1/analyses/{id}/corrections); the raw output is never touched.
import type { IdentityEvent, PlayerId } from "../mock/types.ts";
import { coveringCorrection, sortEntries, type CorrectionEntry } from "./corrections.ts";

/** Identity event kinds that ask a person to look: the matcher was unsure, or suspects a switch. */
export const REVIEW_KINDS: ReadonlySet<IdentityEvent["kind"]> = new Set(["uncertain", "swap_candidate"]);

export interface LedgerItem {
  event: IdentityEvent;
  /** The latest saved identity correction for the event's track that covers its frame, as the backend applies it. */
  correction: CorrectionEntry | null;
}

export interface Ledger {
  /** Events that ask for a person and no saved correction covers, by frame. */
  open: LedgerItem[];
  /** Events that asked for a person and a saved correction now covers, by frame. */
  resolved: LedgerItem[];
  /** Events that ask for a person but have no tracker id, so no identity correction can name them. */
  uncorrectable: LedgerItem[];
}

export function buildLedger(events: readonly IdentityEvent[], entries: readonly CorrectionEntry[]): Ledger {
  const ledger: Ledger = { open: [], resolved: [], uncorrectable: [] };
  const asking = events.filter((e) => REVIEW_KINDS.has(e.kind)).sort((a, b) => a.evidence.frame - b.evidence.frame);
  for (const event of asking) {
    const correction = coveringCorrection(entries, event.trackId, event.evidence.frame);
    if (correction) ledger.resolved.push({ event, correction });
    else if (event.trackId == null) ledger.uncorrectable.push({ event, correction: null });
    else ledger.open.push({ event, correction: null });
  }
  return ledger;
}

/** What a saved correction is about, in the order the lab lists them. */
export type ErratumKind = "identity" | "rally" | "contact" | "label" | "hit" | "mode" | "court" | "other";

export interface Erratum {
  id: string;
  kind: ErratumKind;
  /** The frame the entry points at (first frame of an interval), or null when it names none. */
  frame: number | null;
  /** Last frame of an interval (identity, rally boundary), else null. */
  last: number | null;
  /** Player named by the entry (identity, or who hit), when it is one of Player 1 to 4. */
  player: PlayerId | null;
  /** rallyIndex is the backend's 1-based rally number. Copy-free details for the version's own words: decision, shot type, track, hit frame, mode, rally index. */
  detail: { decision?: string; shotType?: string; track?: number; hitFrame?: number; mode?: string; rallyIndex?: number; type: string };
  note: string | null;
  /** Position in save order, from 1. */
  order: number;
}

const PLAYER_IDS = new Set(["P1", "P2", "P3", "P4"]);
const asPlayer = (v: unknown): PlayerId | null => (typeof v === "string" && PLAYER_IDS.has(v) ? (v as PlayerId) : null);
const asFrame = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);

/** One saved correction as a ledger line. Unknown types are kept as "other" with their type name, never dropped. */
export function describeCorrection(e: CorrectionEntry, order: number): Erratum {
  const base = { id: e.id, note: e.note?.trim() ? e.note.trim() : null, order };
  switch (e.type) {
    case "identity":
      return { ...base, kind: "identity", frame: asFrame(e.start_frame), last: asFrame(e.end_frame), player: asPlayer(e.identity), detail: { type: e.type, ...(e.track_id != null ? { track: e.track_id } : {}) } };
    case "rally_boundary":
      return { ...base, kind: "rally", frame: asFrame(e.start_frame), last: asFrame(e.end_frame), player: null, detail: { type: e.type, ...(e.rally_index != null ? { rallyIndex: e.rally_index } : {}) } };
    case "contact_review":
      return { ...base, kind: "contact", frame: asFrame(e.frame), last: null, player: asPlayer(e.player), detail: { type: e.type, ...(e.decision ? { decision: e.decision } : {}) } };
    case "shot_label":
      return { ...base, kind: "label", frame: asFrame(e.frame), last: null, player: asPlayer(e.player), detail: { type: e.type, ...(e.shot_type ? { shotType: e.shot_type } : {}) } };
    case "hit_frame":
      return { ...base, kind: "hit", frame: asFrame(e.frame), last: null, player: null, detail: { type: e.type, ...(asFrame(e.hit_frame) != null ? { hitFrame: e.hit_frame as number } : {}) } };
    case "mode":
      return { ...base, kind: "mode", frame: null, last: null, player: null, detail: { type: e.type, ...(e.mode ? { mode: e.mode } : {}) } };
    case "court_calibration":
      return { ...base, kind: "court", frame: null, last: null, player: null, detail: { type: e.type } };
    default:
      return { ...base, kind: "other", frame: asFrame(e.frame ?? e.start_frame), last: null, player: null, detail: { type: e.type } };
  }
}

/** Every saved correction in save order, described. */
export function describeAll(entries: readonly CorrectionEntry[]): Erratum[] {
  return sortEntries(entries).map((e, i) => describeCorrection(e, i + 1));
}

/** How many saved corrections of each kind; kinds without an entry are left out. */
export function countByKind(errata: readonly Erratum[]): Partial<Record<ErratumKind, number>> {
  const out: Partial<Record<ErratumKind, number>> = {};
  for (const e of errata) out[e.kind] = (out[e.kind] ?? 0) + 1;
  return out;
}

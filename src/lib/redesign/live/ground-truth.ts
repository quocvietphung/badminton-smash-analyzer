// Ground-truth export of a person's decisions on one analysis, built by the studio's own `buildGroundTruth`
// (src/lib/match/analytics.ts, schema smashlab.ground-truth/v1), so the lab writes the same file as the studio's match
// dashboard. Only human decisions become labels; automatic candidates keep their source. Pure: no fetch, no DOM.
import { buildGroundTruth, parseMatchDocument } from "../../match/analytics.ts";

export interface GroundTruthSummary {
  /** Rally boundaries a person set. */
  rallies: number;
  /** Shots whose contact a person confirmed, or left as a candidate. */
  confirmed: number;
  candidates: number;
  /**
   * Candidates a person rejected, counted from the document's contact list: the backend builds no shot on a rejected
   * contact, so the file (like the studio's) holds no row for them.
   */
  rejected: number;
  /** Shots a person labelled, and hit frames a person marked. */
  labels: number;
  hitFrames: number;
}

export type GroundTruth = ReturnType<typeof buildGroundTruth>;

/**
 * The export and a summary of what it holds, or null when the match document is not well formed (the studio's own
 * check) — then the lab shows the export as Unavailable instead of writing a partial file.
 */
export function groundTruthFrom(raw: unknown, jobId: string, exportedAt: string): { payload: GroundTruth; summary: GroundTruthSummary } | null {
  const parsed = parseMatchDocument(raw);
  if (!parsed) return null;
  // Older documents may lack the annotations block; the export then lists none rather than failing.
  const a = (parsed.annotations ?? {}) as Partial<typeof parsed.annotations>;
  const doc = {
    ...parsed,
    annotations: {
      rule: typeof a.rule === "string" ? a.rule : "",
      unmatched: Array.isArray(a.unmatched) ? a.unmatched : [],
      transferred: Array.isArray(a.transferred) ? a.transferred : [],
    },
  };
  const payload = buildGroundTruth(doc, jobId, exportedAt);
  const shots = payload.shots;
  return {
    payload,
    summary: {
      rallies: payload.confirmed_rally_boundaries.length,
      confirmed: shots.filter((s) => s.contact_status === "confirmed").length,
      rejected: rejectedContacts(raw),
      candidates: shots.filter((s) => s.contact_status === "candidate").length,
      labels: shots.filter((s) => s.label_source === "manual").length,
      hitFrames: shots.filter((s) => s.hit_frame != null).length,
    },
  };
}

function rejectedContacts(raw: unknown): number {
  const items = (raw as { contacts?: { items?: unknown } })?.contacts?.items;
  if (!Array.isArray(items)) return 0;
  return items.filter((c) => c && typeof c === "object" && (c as { status?: unknown }).status === "rejected").length;
}

/** File name of the export, as the studio names it. */
export const groundTruthName = (jobId: string): string => `smashlab-ground-truth-${jobId}.json`;

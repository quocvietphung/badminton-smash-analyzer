// Identity status runs per logical player, from the `segments` block of identity_events.json (backend
// derive.identity_segments): consecutive frames with the same matcher status. Pure: no fetch, no DOM.
// The runs are shown as they are; frames without a run stay empty (no state is assumed for them).
import type { PlayerId } from "../mock/types.ts";

export type IdentityStatus = "matched" | "recovered" | "uncertain" | "lost" | "manual" | "not_initialised" | "other";
export const IDENTITY_STATUSES: IdentityStatus[] = ["matched", "recovered", "manual", "uncertain", "lost", "not_initialised", "other"];

type Num = number | null | undefined;
export interface SegmentsFile {
  segments?: Record<string, Array<{ status?: string | null; start_frame?: Num; end_frame?: Num }> | null> | null;
}

export interface StatusRun { status: IdentityStatus; start: number; end: number }

const KNOWN = new Set<string>(IDENTITY_STATUSES);
const toStatus = (s: string | null | undefined): IdentityStatus => (s && KNOWN.has(s) ? (s as IdentityStatus) : "other");
const isInt = (v: Num): v is number => typeof v === "number" && Number.isFinite(v);

/** Runs of each roster player, clamped to [0, frameCount - 1], sorted by start; broken runs are dropped. */
export function mapSegments(file: SegmentsFile | null, roster: readonly PlayerId[], frameCount: number): Record<PlayerId, StatusRun[]> {
  const out = Object.fromEntries(roster.map((p) => [p, [] as StatusRun[]])) as Record<PlayerId, StatusRun[]>;
  const last = Math.max(0, frameCount - 1);
  for (const p of roster) {
    for (const r of file?.segments?.[p] ?? []) {
      if (!isInt(r.start_frame) || !isInt(r.end_frame) || r.end_frame < r.start_frame) continue;
      const start = Math.max(0, Math.round(r.start_frame));
      const end = Math.min(last, Math.round(r.end_frame));
      if (end < start) continue;
      out[p].push({ status: toStatus(r.status), start, end });
    }
    out[p].sort((a, b) => a.start - b.start || a.end - b.end);
  }
  return out;
}

/** Share of all frames (0..1) per status for one player; frames without a run are counted as "none". */
export function statusShares(runs: readonly StatusRun[], frameCount: number): Record<IdentityStatus | "none", number> {
  const shares = Object.fromEntries([...IDENTITY_STATUSES, "none"].map((k) => [k, 0])) as Record<IdentityStatus | "none", number>;
  if (frameCount <= 0) return shares;
  let covered = 0;
  for (const r of runs) { const n = r.end - r.start + 1; shares[r.status] += n; covered += n; }
  shares.none = Math.max(0, frameCount - covered);
  for (const k of Object.keys(shares) as (IdentityStatus | "none")[]) shares[k] /= frameCount;
  return shares;
}

/** The player's status in this frame, or null when no run covers it. Binary search over the sorted runs. */
export function statusAt(runs: readonly StatusRun[], frame: number): IdentityStatus | null {
  let lo = 0, hi = runs.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = runs[mid];
    if (frame < r.start) hi = mid - 1;
    else if (frame > r.end) lo = mid + 1;
    else return r.status;
  }
  return null;
}

/** Runs that ask a person to look (uncertain or lost), in frame order, for a "next problem" jump. */
export function problemRuns(byPlayer: Partial<Record<PlayerId, StatusRun[]>>): { player: PlayerId; run: StatusRun }[] {
  const out: { player: PlayerId; run: StatusRun }[] = [];
  for (const [p, runs] of Object.entries(byPlayer) as [PlayerId, StatusRun[]][]) {
    for (const run of runs ?? []) if (run.status === "uncertain" || run.status === "lost") out.push({ player: p, run });
  }
  return out.sort((a, b) => a.run.start - b.run.start || (a.player < b.player ? -1 : 1));
}

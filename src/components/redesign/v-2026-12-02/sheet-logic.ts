// The match sheet: a printable summary of the analysis on screen, every row with its frame and time, built only from
// values the lab has already read (the view model, the match document's contacts). Nothing is computed that the
// screens do not show; a missing value is "Unavailable", never filled in. Pure, so it is tested.
import type { MockMatch } from "../../../lib/redesign/mock/types.ts";
import type { ContactRow } from "../../../lib/redesign/live/contacts.ts";
import { NEEDS_REVIEW } from "./feed-logic.ts";

export interface SheetRally { ordinal: number; startFrame: number; startSec: number; endFrame: number; endSec: number; lengthSec: number; setBy: "person" | "automatic"; shuttleShare: number | null }
export interface SheetContact { frame: number; timeSec: number; player: string | null; status: ContactRow["status"]; manual: boolean; label: string | null; labelSource: "manual" | "trajectory_estimate" | "none"; hitFrame: number | null }
export interface SheetEvent { frame: number; timeSec: number; player: string; kind: string }

export interface MatchSheet {
  fps: number;
  frameCount: number;
  durationSec: number;
  rallies: SheetRally[];
  /** Null when the match document was not read: the contact section then says Unavailable. */
  contacts: SheetContact[] | null;
  /** Identity events that ask for a person (uncertain, possible switch). */
  toReview: SheetEvent[];
}

export function buildSheet(m: Pick<MockMatch, "fps" | "frameCount" | "durationSec" | "rallies" | "identityEvents">, contacts: readonly ContactRow[] | null): MatchSheet {
  const t = (f: number) => (m.fps > 0 ? f / m.fps : 0);
  const rallies = [...m.rallies].sort((a, b) => a.start.frame - b.start.frame).map((r, i) => ({
    ordinal: i + 1,
    startFrame: r.start.frame, startSec: t(r.start.frame),
    endFrame: r.end.frame, endSec: t(r.end.frame),
    lengthSec: m.fps > 0 ? (r.end.frame - r.start.frame + 1) / m.fps : 0,
    setBy: r.origin === "person" ? "person" as const : "automatic" as const,
    shuttleShare: r.coverageUnknown ? null : r.shuttleCoverage,
  }));
  return {
    fps: m.fps,
    frameCount: m.frameCount,
    durationSec: m.durationSec,
    rallies,
    contacts: contacts == null ? null : contacts.map((c) => ({
      frame: c.frame, timeSec: c.timeSec, player: c.player, status: c.status, manual: c.source === "manual",
      label: c.shot && c.shot.source !== "none" ? c.shot.type : null, labelSource: c.shot?.source ?? "none", hitFrame: c.shot?.hitFrame ?? null,
    })),
    toReview: m.identityEvents.filter((e) => NEEDS_REVIEW.has(e.kind)).sort((a, b) => a.evidence.frame - b.evidence.frame)
      .map((e) => ({ frame: e.evidence.frame, timeSec: e.evidence.timeSec, player: e.player, kind: e.kind })),
  };
}

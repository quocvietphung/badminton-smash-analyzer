// The Atlas's own export: one CSV row per counted contact candidate with the person's label and the AI suggestion side
// by side, so the two can be compared outside the lab. Pure: no fetch, no DOM. A missing value stays an empty cell and is
// never filled in; the AI columns are named "unvalidated" in the header row and the last column of every row.
import type { ContactRow } from "../../../lib/redesign/live/contacts.ts";
import type { ShotClassification } from "../../../lib/match/shot-classification.ts";
import type { Suggestion } from "../../../lib/redesign/live/shots/suggest.ts";
import { personLabel } from "./logic.ts";

export const CSV_COLUMNS = [
  "job_id", "contact_id", "frame", "time_s", "player", "contact_status", "person_label", "ai_label", "ai_source", "ai_confidence_share", "ai_note",
] as const;
export const AI_NOTE = "AI suggestion, unvalidated; the contact is a shuttle-path heuristic candidate";

/** RFC 4180 quoting; a text cell that starts with = + - or @ gets a leading apostrophe so a spreadsheet reads it as text. */
export function csvCell(v: string | number | null | undefined): string {
  if (v == null) return "";
  let s = String(v);
  if (/^[=+@]/.test(s) || (/^-/.test(s) && typeof v === "string")) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function shotCsv(jobId: string, rows: readonly ContactRow[], suggestionFor: (id: string) => Suggestion | null, estimateFor?: (id: string, frame: number) => ShotClassification | null): string {
  const lines = [CSV_COLUMNS.join(",")];
  for (const r of rows) {
    const estimate = estimateFor?.(r.id, r.frame);
    const sg = estimate ? null : suggestionFor(r.id);
    lines.push([
      jobId, r.id, r.frame, Number.isFinite(r.timeSec) ? r.timeSec.toFixed(3) : null, r.player, r.status,
      personLabel(r), estimate?.best_guess_label ?? sg?.label ?? null, estimate?.source ?? (sg?.label ? sg.source : null), sg?.label && sg.confidence != null ? sg.confidence.toFixed(3) : null, AI_NOTE,
    ].map(csvCell).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

export const shotCsvName = (jobId: string): string => `smashlab-atlas-shots-${jobId}.csv`;

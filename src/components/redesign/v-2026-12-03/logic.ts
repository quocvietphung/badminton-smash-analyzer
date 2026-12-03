// Pure helpers of the Shot Atlas: which plates a filter shows, and the words of a contact's state. Tested.
import type { ContactRow } from "../../../lib/redesign/live/contacts.ts";
import type { StatusFilter } from "./store.ts";

/** A label a person set (a shot_label correction); the estimate and an AI suggestion are never "labelled". */
export const personLabel = (r: ContactRow): string | null => (r.shot && r.shot.source === "manual" && r.shot.type ? r.shot.type : null);

/** Counted contacts first: a person's rejection removes the contact from the wall. */
export const wallRows = (rows: readonly ContactRow[]): ContactRow[] => rows.filter((r) => r.status !== "rejected").sort((a, b) => a.frame - b.frame);

export function filterPlates(rows: readonly ContactRow[], status: StatusFilter, label: string, aiLabelOf: (id: string) => string | null): ContactRow[] {
  return rows.filter((r) => {
    if (status === "open" && (personLabel(r) != null || r.status === "confirmed")) return false;
    if (status === "person" && personLabel(r) == null) return false;
    if (label === "all") return true;
    const ai = aiLabelOf(r.id);
    return label === "none" ? ai == null : ai === label;
  });
}

/** Counts of AI labels over the rows ("none" = no suggestion), so each filter chip says how many plates it shows. */
export function labelCounts(rows: readonly ContactRow[], aiLabelOf: (id: string) => string | null): Record<string, number> {
  const out: Record<string, number> = { all: rows.length, none: 0 };
  for (const r of rows) { const l = aiLabelOf(r.id); out[l ?? "none"] = (out[l ?? "none"] ?? 0) + 1; }
  return out;
}

/** The next plate to look at after `id` in `rows` that has no label of a person; wraps once; null when none is left. */
export function nextUnlabelled(rows: readonly ContactRow[], id: string | null): ContactRow | null {
  const open = (r: ContactRow) => personLabel(r) == null;
  const i = id ? rows.findIndex((r) => r.id === id) : -1;
  for (let k = 1; k <= rows.length; k++) { const r = rows[(i + k + rows.length) % rows.length]; if (r && r.id !== id && open(r)) return r; }
  return null;
}

/** The backend's start-error codes in this version's copy keys. An unknown code is named, never hidden. */
export const RUN_ERROR_KEY: Record<string, string> = {
  analysis_running: "errRunning", sample_missing: "errSampleMissing", unknown_sample: "errSampleMissing", backend_offline: "errOffline",
};
export const runErrorKey = (code: string | null): { key: string; withCode: boolean } =>
  code && RUN_ERROR_KEY[code] ? { key: RUN_ERROR_KEY[code], withCode: false } : code ? { key: "errOther", withCode: true } : { key: "errStart", withCode: false };

// Start-up for every design version: open real data when the local backend answers, mock data only when it does
// not. Browser-only (it fetches through the studio's same-origin proxy); the decision itself is in select.ts.
import { getLiveJob, listLiveSessions, loadLiveAnalysis } from "./load";
import type { LiveJobState } from "./select";
import { chooseStartFromSessions, sessionOfJob } from "./sessions";
import type { MockMatch } from "../mock/types";
import type { LiveSource } from "./adapter";

export type BootNote =
  | { kind: "requested_not_ready"; jobId: string; status: LiveJobState }
  | { kind: "requested_unknown"; jobId: string }
  | { kind: "load_failed"; jobId: string };

export type BootResult =
  | { kind: "live"; source: LiveSource; match: MockMatch; note: BootNote | null }
  /** The backend answers but has no completed analysis that could be opened. */
  | { kind: "empty"; note: BootNote | null }
  /** The backend does not answer: the mock fallback is shown. */
  | { kind: "offline" };

export async function bootLive(requested: string | null, signal?: AbortSignal): Promise<BootResult> {
  // One analysis per video: the backend's sessions, not a list of every run. The default is the active analysis of the
  // newest session; an older run opens only when a link names it and it is completed.
  let sessions;
  try {
    sessions = await listLiveSessions(signal);
  } catch {
    return { kind: "offline" };
  }
  let choice = chooseStartFromSessions(sessions, requested);
  let named: string | null = null;
  if (choice.kind === "requested_unknown") {
    const older = await getLiveJob(choice.jobId, signal);
    if (older?.status === "completed") { choice = { kind: "open", jobId: older.jobId, requested: true }; named = older.name; }
    else if (older) choice = { kind: "requested_not_ready", jobId: older.jobId, status: older.status, fallback: choice.fallback };
  }
  let note: BootNote | null = null;
  let target: string | null = null;
  if (choice.kind === "open") target = choice.jobId;
  else if (choice.kind === "requested_not_ready") { note = { kind: "requested_not_ready", jobId: choice.jobId, status: choice.status }; target = choice.fallback; }
  else if (choice.kind === "requested_unknown") { note = { kind: "requested_unknown", jobId: choice.jobId }; target = choice.fallback; }
  if (!target) return { kind: "empty", note };
  const owner = target ? sessionOfJob(sessions, target) : null;
  const name = named ?? owner?.active?.name ?? owner?.name ?? target;
  const loaded = await loadLiveAnalysis(target, name).catch(() => null);
  if (!loaded) return { kind: "offline" };
  if (!loaded.ok) return { kind: "empty", note: note ?? { kind: "load_failed", jobId: target } };
  return { kind: "live", source: loaded.source, match: loaded.match, note };
}

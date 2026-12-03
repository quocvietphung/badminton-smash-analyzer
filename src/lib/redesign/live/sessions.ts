// One analysis per video. Pure logic over the backend's GET /api/v1/sessions (backend/app/services/sessions.py): one
// session per video, keyed by the SHA-256 of the video content (session_id "video:<sha256>"; a sample and an upload of
// the same file share one). The lab never groups analyses by name in the browser. No fetch, no DOM: `node --test`.
import type { LiveJobState, StartChoice } from "./select";

type Num = number | null | undefined;

/** One job summary as the backend writes it (`_job_summary` in backend/app/api/routes.py). */
export interface SessionJobBody {
  job_id: string;
  status: LiveJobState;
  stage?: string | null;
  progress?: Num;
  created_at?: Num;
  finished_at?: Num;
  source?: { kind?: string | null; name?: string | null; sample_id?: string | null } | null;
  counts?: { shots?: Num; labelled_by_person?: Num; rally_candidates?: Num; rally_confirmed?: Num } | null;
}

export interface SessionsBody {
  sessions?: Array<{
    session_id: string;
    source?: { kind?: string | null; name?: string | null; sample_id?: string | null } | null;
    analyses_total?: Num;
    failed_since_success?: Num;
    running?: SessionJobBody | null;
    active?: SessionJobBody | null;
  }> | null;
}

export interface SessionJob {
  jobId: string;
  status: LiveJobState;
  stage: string | null;
  /** 0..1 or null. */
  progress: number | null;
  createdAt: number | null;
  finishedAt: number | null;
  name: string;
}

export interface LiveSession {
  sessionId: string;
  /** "sample", "upload" or another kind the backend adds; shown as given. */
  kind: string;
  name: string;
  sampleId: string | null;
  /** All non-hidden runs of this video, any status. */
  analysesTotal: number;
  failedSinceSuccess: number;
  /** The queued or running job of this video, if any. */
  running: SessionJob | null;
  /** The newest successful run: the analysis the lab opens. */
  active: SessionJob | null;
  /** Shot labels a person set in the active analysis, from the backend's counts; null when it gives none. */
  labelsByPerson: number | null;
}

const num = (v: Num): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

function job(b: SessionJobBody | null | undefined, fallbackName: string): SessionJob | null {
  if (!b || typeof b.job_id !== "string") return null;
  const p = num(b.progress);
  return {
    jobId: b.job_id,
    status: b.status,
    stage: b.stage ?? null,
    progress: p == null ? null : Math.min(1, Math.max(0, p)),
    createdAt: num(b.created_at),
    finishedAt: num(b.finished_at),
    name: b.source?.name || fallbackName,
  };
}

/** Reads the backend's session list. Order is kept as the backend sends it (newest first); `newestSession` does not rely on it. */
export function mapSessions(body: SessionsBody | null | undefined): LiveSession[] {
  const out: LiveSession[] = [];
  for (const s of body?.sessions ?? []) {
    if (typeof s?.session_id !== "string") continue;
    const name = s.source?.name || s.session_id;
    out.push({
      sessionId: s.session_id,
      kind: s.source?.kind || "unknown",
      name,
      sampleId: s.source?.sample_id || null,
      analysesTotal: Math.max(0, Math.round(num(s.analyses_total) ?? 0)),
      failedSinceSuccess: Math.max(0, Math.round(num(s.failed_since_success) ?? 0)),
      running: job(s.running, name),
      active: job(s.active, name),
      labelsByPerson: num(s.active?.counts?.labelled_by_person),
    });
  }
  return out;
}

/** Sort key of a session: when its active analysis finished, else its running job's creation, else 0. */
const stamp = (s: LiveSession) => s.active?.finishedAt ?? s.active?.createdAt ?? s.running?.createdAt ?? -Infinity;

/** Sessions newest first by their active analysis (a session with none sorts after those that have one). */
export function sortSessions(sessions: readonly LiveSession[]): LiveSession[] {
  return [...sessions].sort((a, b) => {
    if ((a.active == null) !== (b.active == null)) return a.active ? -1 : 1;
    return stamp(b) - stamp(a);
  });
}

/** The session whose active analysis is the newest, or null when no session has one. */
export function newestSession(sessions: readonly LiveSession[]): LiveSession | null {
  return sortSessions(sessions).find((s) => s.active != null) ?? null;
}

/** The analysis to open by default: the active analysis of the newest session, never an older run. */
export function defaultJobId(sessions: readonly LiveSession[]): string | null {
  return newestSession(sessions)?.active?.jobId ?? null;
}

/**
 * The start rule over sessions: an analysis named in the URL wins when it is a session's active analysis; a named
 * queued or running job says so; otherwise the active analysis of the newest session opens. A named job that no session
 * lists (an earlier run, or an unknown id) is returned as "requested_unknown"; `bootLive` then asks the backend for it.
 */
export function chooseStartFromSessions(sessions: readonly LiveSession[], requested: string | null): StartChoice {
  const fallback = defaultJobId(sessions);
  if (requested) {
    for (const s of sessions) {
      if (s.active?.jobId === requested) return { kind: "open", jobId: requested, requested: true };
      if (s.running?.jobId === requested) return { kind: "requested_not_ready", jobId: requested, status: s.running.status, fallback };
    }
    return { kind: "requested_unknown", jobId: requested, fallback };
  }
  return fallback ? { kind: "open", jobId: fallback, requested: false } : { kind: "none" };
}

/** The session a job belongs to, as its active or running job. Older runs are not found (they are not attributed). */
export function sessionOfJob(sessions: readonly LiveSession[], jobId: string): LiveSession | null {
  return sessions.find((s) => s.active?.jobId === jobId || s.running?.jobId === jobId) ?? null;
}

/** The session of a built-in sample, by the server-side sample id. */
export function sessionOfSample(sessions: readonly LiveSession[], sampleId: string): LiveSession | null {
  return sessions.find((s) => s.sampleId === sampleId) ?? null;
}

/** The session of a video by the SHA-256 of its content (lower-case hex). */
export function sessionOfDigest(sessions: readonly LiveSession[], hex: string): LiveSession | null {
  const id = `video:${hex.toLowerCase()}`;
  return sessions.find((s) => s.sessionId === id) ?? null;
}

/** One entry of GET /api/v1/analyses, reduced to what attributing an earlier run needs. */
export interface AnalysisRef {
  jobId: string;
  status: LiveJobState;
  createdAt: number | null;
  finishedAt: number | null;
  name: string;
  sampleId: string | null;
}

export type EarlierRuns =
  /** Nothing earlier: the session has one run, or its other runs are the running job only. */
  | { kind: "none" }
  /** Earlier runs attributed to the video without guessing: a sample by its sample id, and the count matches. */
  | { kind: "listed"; runs: AnalysisRef[] }
  /** Only the number is known: an upload, or the analyses list does not match the session's count. */
  | { kind: "count_only"; count: number };

/**
 * Earlier runs of a video: every run except the active one and the running one, as many as the session counts. They are
 * listed only for a sample (the analyses list names the sample id) and only when the analyses list holds exactly
 * `analysesTotal` runs of that sample id; otherwise only the count is shown. An upload is never guessed from its name.
 */
export function earlierRuns(session: LiveSession, analyses: readonly AnalysisRef[] | null): EarlierRuns {
  const count = Math.max(0, session.analysesTotal - (session.active ? 1 : 0) - (session.running ? 1 : 0));
  if (count === 0) return { kind: "none" };
  if (!session.sampleId || !analyses) return { kind: "count_only", count };
  const mine = analyses.filter((a) => a.sampleId === session.sampleId);
  if (mine.length !== session.analysesTotal) return { kind: "count_only", count };
  const skip = new Set([session.active?.jobId, session.running?.jobId]);
  const runs = mine.filter((a) => !skip.has(a.jobId)).sort((a, b) => (b.createdAt ?? -Infinity) - (a.createdAt ?? -Infinity));
  return runs.length === count ? { kind: "listed", runs } : { kind: "count_only", count };
}

/** What starting a video should offer, decided before any request is sent. */
export type StartOffer =
  /** No session holds this video: start right away. */
  | { kind: "run" }
  /** The video has an active analysis: offer "Open the analysis of this video" and "Run again". */
  | { kind: "open_or_rerun"; session: LiveSession }
  /** The video is queued or running: no second run (backend error analysis_running). Offer to follow it. */
  | { kind: "running"; session: LiveSession }
  /** The video has a session with runs but no successful one (all failed): run again is the only way. */
  | { kind: "run_again"; session: LiveSession };

export function startOffer(session: LiveSession | null): StartOffer {
  if (!session) return { kind: "run" };
  if (session.running) return { kind: "running", session };
  if (session.active) return { kind: "open_or_rerun", session };
  return { kind: "run_again", session };
}

/** SHA-256 of bytes as lower-case hex (Web Crypto, available in the browser and in Node). */
export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

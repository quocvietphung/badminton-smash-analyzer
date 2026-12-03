// Browser loader for local analyses. It talks to the backend only through the studio's same-origin proxy, which
// adds the API token on the server. The browser sends no file path, and the video never leaves this computer.
import { apiUrl, artifactUrl, fetchJson, LOCAL_AI_PROXY_BASE, sourceVideoUrl, type LocalAiJobStatus, type LocalAiSample } from "@/lib/local-ai/client";
import type { MockMatch } from "../mock/types";
import { buildLiveMatch, type LiveFiles, type LiveSource } from "./adapter";
import { mapSessions, sessionOfDigest, sessionOfSample, sha256Hex, sortSessions, type AnalysisRef, type LiveSession } from "./sessions";
import type { LiveJobState } from "./select";

export interface LiveJob {
  jobId: string;
  name: string;
  status: LocalAiJobStatus;
  /** Seconds since the epoch, as the backend reports them. */
  createdAt: number | null;
  finishedAt: number | null;
  progress: number | null;
}

type ListBody = {
  analyses?: Array<{
    job_id: string;
    status: LocalAiJobStatus;
    created_at?: number | null;
    finished_at?: number | null;
    progress?: number | null;
    source?: { name?: string | null } | null;
  }>;
};

/** Saved analyses, newest first as the backend lists them. Throws when the backend does not answer. */
export async function listLiveJobs(signal?: AbortSignal): Promise<LiveJob[]> {
  const body = await fetchJson<ListBody>(apiUrl(LOCAL_AI_PROXY_BASE, "/api/v1/analyses?limit=100"), { signal });
  return (body.analyses ?? []).map((a) => ({
    jobId: a.job_id,
    name: a.source?.name || a.job_id,
    status: a.status,
    createdAt: a.created_at ?? null,
    finishedAt: a.finished_at ?? null,
    progress: a.progress ?? null,
  }));
}

type SamplesBody = { samples?: LocalAiSample[] };

/** Licence and attribution of a sample video, as the backend lists them. Uploads have none. */
async function creditFor(sampleId: string | null): Promise<LiveSource["credit"]> {
  if (!sampleId) return null;
  const body = await fetchJson<SamplesBody>(apiUrl(LOCAL_AI_PROXY_BASE, "/api/v1/samples")).catch(() => null);
  const sample = body?.samples?.find((s) => s.id === sampleId);
  if (!sample?.licence || !sample.attribution) return null;
  return { licence: sample.licence, attribution: sample.attribution };
}

export type LiveLoad =
  | { ok: true; source: LiveSource; match: MockMatch }
  | { ok: false; reason: "missing_files"; missing: string[] }
  | { ok: false; reason: "missing_video" };

/** Reads the evidence files of one completed analysis and builds its view. A file that fails to load is reported. */
export async function loadLiveAnalysis(jobId: string, name: string): Promise<LiveLoad> {
  const read = <T,>(file: "analysis.json" | "rallies.json" | "identity_events.json" | "player_tracks.json" | "shuttle_trajectory.json") =>
    fetchJson<T>(artifactUrl(LOCAL_AI_PROXY_BASE, jobId, file)).catch(() => null);
  const [analysis, rallies, events, tracks, shuttle] = await Promise.all([
    read<LiveFiles["analysis"]>("analysis.json"),
    read<LiveFiles["rallies"]>("rallies.json"),
    read<LiveFiles["events"]>("identity_events.json"),
    read<LiveFiles["tracks"]>("player_tracks.json"),
    read<LiveFiles["shuttle"]>("shuttle_trajectory.json"),
  ]);
  const built = buildLiveMatch({ analysis, rallies, events, tracks, shuttle });
  if (!built.ok) return built;
  const sampleId = analysis?.source?.kind === "sample" ? (analysis.source.detail ?? null) : null;
  return {
    ok: true,
    match: built.match,
    source: {
      jobId,
      name,
      annotatedUrl: artifactUrl(LOCAL_AI_PROXY_BASE, jobId, "annotated.mp4"),
      sourceUrl: sourceVideoUrl(LOCAL_AI_PROXY_BASE, jobId),
      info: built.info,
      credit: await creditFor(sampleId),
    },
  };
}

type SessionsResponse = import("./sessions").SessionsBody;

/** One session per video: GET /api/v1/sessions through the proxy. Throws when the backend does not answer. */
export async function listLiveSessions(signal?: AbortSignal): Promise<LiveSession[]> {
  return sortSessions(mapSessions(await fetchJson<SessionsResponse>(apiUrl(LOCAL_AI_PROXY_BASE, "/api/v1/sessions"), { signal })));
}

/** All saved runs as the backend lists them, for attributing earlier runs of a sample. Null when it does not answer. */
export async function listAnalysisRefs(signal?: AbortSignal): Promise<AnalysisRef[] | null> {
  const body = await fetchJson<{ analyses?: Array<{ job_id: string; status: LiveJobState; created_at?: number | null; finished_at?: number | null; source?: { name?: string | null; sample_id?: string | null } | null }> }>(
    apiUrl(LOCAL_AI_PROXY_BASE, "/api/v1/analyses?limit=100"), { signal }).catch(() => null);
  if (!body) return null;
  return (body.analyses ?? []).map((a) => ({
    jobId: a.job_id, status: a.status, createdAt: a.created_at ?? null, finishedAt: a.finished_at ?? null,
    name: a.source?.name || a.job_id, sampleId: a.source?.sample_id || null,
  }));
}

/** One job by id (an older run named in a link). Null when the backend does not know it. */
export async function getLiveJob(jobId: string, signal?: AbortSignal): Promise<LiveJob | null> {
  const a = await fetchJson<{ job_id: string; status: LiveJobState; created_at?: number | null; finished_at?: number | null; progress?: number | null; source?: { name?: string | null } | null }>(
    apiUrl(LOCAL_AI_PROXY_BASE, `/api/v1/analyses/${encodeURIComponent(jobId)}`), { signal }).catch(() => null);
  return a ? { jobId: a.job_id, name: a.source?.name || a.job_id, status: a.status, createdAt: a.created_at ?? null, finishedAt: a.finished_at ?? null, progress: a.progress ?? null } : null;
}

/** What the sessions say about a video that is about to be started. `unchecked` when the file could not be compared. */
export type SessionLookup = { session: LiveSession | null; unchecked: boolean };

/** The session of a built-in sample, read fresh from the backend. Throws when the backend does not answer. */
export async function lookupSampleSession(sampleId: string, signal?: AbortSignal): Promise<SessionLookup> {
  return { session: sessionOfSample(await listLiveSessions(signal), sampleId), unchecked: false };
}

/**
 * The session of the reader's own file: its SHA-256 is computed in the browser (the file is read here, not sent) and
 * matched with the sessions' content digests. A file the browser cannot hash is `unchecked`; the backend checks again.
 */
export async function lookupFileSession(file: File, signal?: AbortSignal): Promise<SessionLookup> {
  const sessions = await listLiveSessions(signal);
  try {
    return { session: sessionOfDigest(sessions, await sha256Hex(await file.arrayBuffer())), unchecked: false };
  } catch {
    return { session: null, unchecked: true };
  }
}

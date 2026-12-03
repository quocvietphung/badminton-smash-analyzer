// Chooses which local analysis a design opens on start. Pure: no fetch, no DOM, so it runs under `node --test`.
// Rule: an analysis named in the URL (?job=<id>) wins when it is completed; otherwise the newest completed one.
// The backend lists analyses newest first, but the choice does not rely on that order: it compares created_at.

export type LiveJobState = "queued" | "running" | "completed" | "failed";

export interface PickableJob {
  jobId: string;
  status: LiveJobState;
  createdAt: number | null;
}

export type StartChoice =
  /** Open this completed analysis. `requested` is true when the URL named it. */
  | { kind: "open"; jobId: string; requested: boolean }
  /** The URL named a job that is not completed yet (or failed); the newest completed one opens instead, if any. */
  | { kind: "requested_not_ready"; jobId: string; status: LiveJobState; fallback: string | null }
  /** The URL named a job the backend does not list. */
  | { kind: "requested_unknown"; jobId: string; fallback: string | null }
  /** The backend answers but holds no completed analysis. */
  | { kind: "none" };

/** Backend job ids are 32 lowercase hex characters (uuid4().hex). Anything else in the URL is ignored. */
export const JOB_ID_PATTERN = /^[0-9a-f]{32}$/;

/** Reads ?job=<id> from a location search string. Returns null for a missing or malformed id. */
export function readJobParam(search: string): string | null {
  const raw = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("job");
  if (!raw) return null;
  const id = raw.trim().toLowerCase();
  return JOB_ID_PATTERN.test(id) ? id : null;
}

/** Writes or removes ?job=<id> while keeping every other parameter and the hash. */
export function withJobParam(href: string, jobId: string | null): string {
  const url = new URL(href);
  if (jobId) url.searchParams.set("job", jobId);
  else url.searchParams.delete("job");
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The newest completed analysis, by created_at; ties keep the listing order. */
export function newestCompleted(jobs: readonly PickableJob[]): string | null {
  let best: PickableJob | null = null;
  for (const job of jobs) {
    if (job.status !== "completed") continue;
    if (best === null || (job.createdAt ?? -Infinity) > (best.createdAt ?? -Infinity)) best = job;
  }
  return best?.jobId ?? null;
}

export function chooseStart(jobs: readonly PickableJob[], requested: string | null): StartChoice {
  const fallback = newestCompleted(jobs);
  if (requested) {
    const hit = jobs.find((j) => j.jobId === requested);
    if (!hit) return { kind: "requested_unknown", jobId: requested, fallback };
    if (hit.status === "completed") return { kind: "open", jobId: hit.jobId, requested: true };
    return { kind: "requested_not_ready", jobId: hit.jobId, status: hit.status, fallback };
  }
  return fallback ? { kind: "open", jobId: fallback, requested: false } : { kind: "none" };
}

/** Reads ?f=<frame> (a non-negative integer) from a location search string; anything else is ignored. */
export function readFrameParam(search: string): number | null {
  const raw = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get("f");
  if (raw == null || !/^\d{1,9}$/.test(raw.trim())) return null;
  return Number(raw.trim());
}

/** Writes or removes ?f=<frame> while keeping every other parameter and the hash. */
export function withFrameParam(href: string, frame: number | null): string {
  const url = new URL(href);
  if (frame != null && Number.isInteger(frame) && frame >= 0) url.searchParams.set("f", String(frame));
  else url.searchParams.delete("f");
  return `${url.pathname}${url.search}${url.hash}`;
}

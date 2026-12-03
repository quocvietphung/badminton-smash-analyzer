// Browser side of a real ingest. Every request goes to the local Docker backend through the studio's same-origin
// proxy (/api/backend), which adds the API token on the server. An upload follows the studio exactly: the studio
// server issues a single-use ticket (/api/upload-session) and the browser sends the file to the local backend's
// own origin, as src/components/local-ai-lab.tsx does. The browser never sends a file path.
import { apiUrl, fetchJson, LOCAL_AI_PROXY_BASE, LocalAiApiError, thumbnailUrl, type LocalAiHealth } from "@/lib/local-ai/client";
import { sendVideo, type UploadSession } from "@/lib/local-ai/upload";
import { mapSamples, type JobBody, type RunMode, type SampleView, type SamplesBody } from "./ingest";

export async function fetchSamples(signal?: AbortSignal): Promise<SampleView[]> {
  return mapSamples(await fetchJson<SamplesBody>(apiUrl(LOCAL_AI_PROXY_BASE, "/api/v1/samples"), { signal }));
}

/** The backend's configured limits, or null when /health does not answer. */
export async function fetchLimits(signal?: AbortSignal): Promise<{ maxBytes: number; maxDurationSec: number } | null> {
  const h = await fetchJson<LocalAiHealth>(apiUrl(LOCAL_AI_PROXY_BASE, "/health"), { signal }).catch(() => null);
  if (!h?.limits) return null;
  return { maxBytes: h.limits.max_upload_mb * 1024 * 1024, maxDurationSec: h.limits.max_duration_s };
}

export const sampleThumb = (id: string) => thumbnailUrl(LOCAL_AI_PROXY_BASE, id);

/** A run on a sample: URL-encoded form, which the proxy forwards, exactly as the studio sends it. */
export function startSample(sampleId: string, mode: RunMode): Promise<JobBody> {
  return fetchJson<JobBody>(apiUrl(LOCAL_AI_PROXY_BASE, "/api/v1/analyses"), {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ sample_id: sampleId, mode }).toString(),
  });
}

/** An upload: ticket from the studio server, then the file straight to the local backend, with progress. */
export async function startUpload(file: File, onProgress: (fraction: number) => void): Promise<JobBody> {
  const session = await fetchJson<UploadSession>("/api/upload-session", { method: "POST" });
  return (await sendVideo(session, file, onProgress)) as unknown as JobBody;
}

export type PollAnswer = { ok: true; job: JobBody } | { ok: false; code: string | null; message: string | null };

export async function pollJob(jobId: string, signal?: AbortSignal): Promise<PollAnswer> {
  try {
    return { ok: true, job: await fetchJson<JobBody>(apiUrl(LOCAL_AI_PROXY_BASE, `/api/v1/analyses/${encodeURIComponent(jobId)}`), { signal }) };
  } catch (e) {
    return e instanceof LocalAiApiError ? { ok: false, code: e.code, message: e.message } : { ok: false, code: null, message: null };
  }
}

export function errorCode(e: unknown): { code: string | null; message: string | null } {
  return e instanceof LocalAiApiError ? { code: e.code, message: e.message } : { code: null, message: null };
}

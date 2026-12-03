// Pure logic for starting and following a real analysis from a design version: sample listing, upload pre-checks
// with the backend's own limits, the stage list, and the polling state machine. No fetch, no DOM, so it runs under
// `node --test`. The browser side is ingest-client.ts. The rules follow src/components/local-ai-lab.tsx and the
// backend (backend/app/services/uploads.py, backend/app/pipeline/runner.py).

/** The studio polls every 1.5 s and backs off to 3 s after a failed poll (LOCAL_AI_POLL_INTERVAL_MS). */
export const POLL_MS = 1500;
export const POLL_RETRY_MS = POLL_MS * 2;
/** The backend's default upload limit (SMASHLAB_MAX_UPLOAD_MB=200); /health reports the configured one. */
export const DEFAULT_MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
/** The backend accepts these suffixes only, and checks for an ISO-BMFF 'ftyp' box at byte 4. */
export const UPLOAD_SUFFIXES = [".mp4", ".mov"] as const;
export const UPLOAD_TYPES = ["video/mp4", "video/quicktime"] as const;
export type RunMode = "auto" | "singles" | "doubles";
export const RUN_MODES: RunMode[] = ["auto", "singles", "doubles"];

type Num = number | null | undefined;

/** One entry of GET /api/v1/samples, reduced to what the lab shows. */
export interface SampleView {
  id: string;
  title: string;
  scenario: string | null;
  available: boolean;
  durationSec: number | null;
  fps: number | null;
  width: number | null;
  height: number | null;
  licence: string | null;
  attribution: string | null;
  sourceUrl: string | null;
}

export interface SamplesBody {
  samples?: Array<{
    id: string; title?: string | null; scenario?: string | null; available?: boolean | null; duration_s?: Num; fps?: Num;
    width?: Num; height?: Num; licence?: string | null; attribution?: string | null; source_url?: string | null;
  }> | null;
}

const num = (v: Num): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function mapSamples(body: SamplesBody | null): SampleView[] {
  return (body?.samples ?? []).map((s) => ({
    id: s.id,
    title: s.title || s.id,
    scenario: s.scenario ?? null,
    available: s.available === true,
    durationSec: num(s.duration_s),
    fps: num(s.fps),
    width: num(s.width),
    height: num(s.height),
    licence: s.licence || null,
    attribution: s.attribution || null,
    sourceUrl: s.source_url && /^https?:\/\//.test(s.source_url) ? s.source_url : null,
  }));
}

/** First available sample, the studio's default selection. */
export const firstAvailable = (samples: readonly SampleView[]): string | null => samples.find((s) => s.available)?.id ?? null;

export type UploadProblem = "empty" | "type" | "tooLarge" | "signature";
export type UploadCheck = { ok: true } | { ok: false; reason: UploadProblem };

/** True when bytes 4..7 are 'ftyp', the box every MP4 and MOV file starts with. */
export function hasFtyp(head: Uint8Array): boolean {
  return head.length >= 8 && head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70;
}

/**
 * The checks the backend runs on an upload, done first in the browser so the user hears early. The backend stays
 * the authority: it checks again, and also checks the duration, which the browser cannot read without decoding.
 */
export function checkUpload(file: { name: string; type: string; size: number }, head: Uint8Array, maxBytes = DEFAULT_MAX_UPLOAD_BYTES): UploadCheck {
  if (file.size <= 0) return { ok: false, reason: "empty" };
  const name = file.name.toLowerCase();
  const typeOk = UPLOAD_SUFFIXES.some((s) => name.endsWith(s)) || (UPLOAD_TYPES as readonly string[]).includes(file.type);
  if (!typeOk) return { ok: false, reason: "type" };
  if (file.size > maxBytes) return { ok: false, reason: "tooLarge" };
  if (!hasFtyp(head)) return { ok: false, reason: "signature" };
  return { ok: true };
}

/** Pipeline stages in order, with the progress range the backend reports for each (runner.py). */
export const STAGES = [
  { id: "probe", from: 0, to: 0.02 },
  { id: "background", from: 0.02, to: 0.06 },
  { id: "analyse", from: 0.06, to: 0.66 },
  { id: "refine", from: 0.66, to: 0.68 },
  { id: "analytics", from: 0.68, to: 0.96 },
  { id: "done", from: 0.96, to: 1 },
] as const;
export type StageId = (typeof STAGES)[number]["id"];
export type StageState = "waiting" | "running" | "done" | "failed";

/**
 * State of each stage, from the backend's current stage name. A stage name the lab does not know leaves every stage
 * waiting rather than guessing; the raw name is still shown next to the bar.
 */
export function stageStates(stage: string | null, status: JobPhase): StageState[] {
  if (status === "completed") return STAGES.map(() => "done");
  const at = STAGES.findIndex((s) => s.id === stage);
  if (at < 0) return STAGES.map(() => "waiting");
  return STAGES.map((_, i) => (i < at ? "done" : i === at ? (status === "failed" ? "failed" : "running") : "waiting"));
}

export type JobPhase = "queued" | "running" | "completed" | "failed";

/** The job document from GET /api/v1/analyses/{id}, reduced to what the progress panel needs. */
export interface JobBody {
  job_id: string;
  status: JobPhase;
  stage?: string | null;
  progress?: Num;
  attempts?: Num;
  created_at?: Num;
  started_at?: Num;
  finished_at?: Num;
  source?: { kind?: string | null; name?: string | null; sample_id?: string | null } | null;
  error?: { code?: string | null; message?: string | null } | null;
}

export interface JobView {
  jobId: string;
  phase: JobPhase;
  stage: string | null;
  /** 0..1, clamped. */
  progress: number;
  name: string;
  attempts: number | null;
  error: { code: string; message: string } | null;
  /** Seconds since the job was created, from the backend's own clock values; null when they are missing. */
  elapsedSec: number | null;
}

export function viewJob(body: JobBody, nowSec: number): JobView {
  const p = num(body.progress);
  const created = num(body.created_at);
  const end = num(body.finished_at) ?? nowSec;
  return {
    jobId: body.job_id,
    phase: body.status,
    stage: body.stage ?? null,
    progress: p == null ? 0 : Math.min(1, Math.max(0, p)),
    name: body.source?.name || body.job_id,
    attempts: num(body.attempts),
    error: body.status === "failed" ? { code: body.error?.code || "failed", message: body.error?.message || "" } : null,
    elapsedSec: created == null ? null : Math.max(0, end - created),
  };
}

/** What the poll loop does after one answer. */
export type PollStep =
  | { next: "wait"; delayMs: number }
  | { next: "open" }
  | { next: "stop_failed" }
  /** The backend no longer knows the job (outputs deleted): stop and forget it. */
  | { next: "stop_unknown" };

export function afterPoll(result: { ok: true; job: JobBody } | { ok: false; code: string | null }): PollStep {
  if (!result.ok) return result.code === "unknown_job" ? { next: "stop_unknown" } : { next: "wait", delayMs: POLL_RETRY_MS };
  if (result.job.status === "completed") return { next: "open" };
  if (result.job.status === "failed") return { next: "stop_failed" };
  return { next: "wait", delayMs: POLL_MS };
}

/**
 * A remaining-time estimate from measured progress only, like the studio's: elapsed / progress - elapsed. Shown only
 * after 5 % so an early guess does not mislead; null otherwise.
 */
export function remainingSec(progress: number, elapsedSec: number | null): number | null {
  if (elapsedSec == null || progress < 0.05 || progress >= 1) return null;
  return Math.max(0, Math.round(elapsedSec / progress - elapsedSec));
}

/** Error codes the backend uses on a start request, mapped to lab copy keys. Unknown codes show their own message. */
export const START_ERROR_KEY: Record<string, string> = {
  analysis_running: "ingErrRunning",
  sample_missing: "ingErrSampleMissing",
  unknown_sample: "ingErrSampleMissing",
  video_too_long: "ingErrTooLong",
  unsupported_format: "ingErrFormat",
  file_too_large: "ingErrTooLarge",
  backend_offline: "ingErrOffline",
  upload_ticket_failed: "ingErrTicket",
  empty_file: "ingErrEmpty",
  corrupt_video: "ingErrCorrupt",
};

/** Failure codes a running job can end with (backend MediaError codes), mapped to lab copy keys. */
export const FAIL_KEY: Record<string, string> = {
  timeout: "ingFailTimeout",
  model_missing: "ingFailModel",
  corrupt_video: "ingErrCorrupt",
  ffmpeg_unavailable: "ingFailFfmpeg",
};

// Loads what the AI Coach may see for one real analysis, exactly as src/components/analysis-chatbot.tsx does: the
// job, results.json and the match document (to build the derived snapshot), and the backend's coach dataset. All
// requests go through the studio's proxy; none of them carries video or frames.
import { apiUrl, LOCAL_AI_PROXY_BASE } from "@/lib/local-ai/client";
import type { MatchDocument } from "@/lib/match/types";
import { buildVideoAnalysisSnapshot, type VideoAnalysisResults, type VideoAnalysisSnapshot } from "@/lib/video-analysis";
import { availabilityFrom, type CoachAvailability } from "./coach";

export interface CoachContext {
  analysis: VideoAnalysisSnapshot;
  coachDataset: Record<string, unknown> | null;
}

type StoredJob = { status: string; created_at: number; source: { kind: string; name: string } };

async function load<T>(path: string, signal?: AbortSignal): Promise<T | null> {
  const r = await fetch(apiUrl(LOCAL_AI_PROXY_BASE, path), { cache: "no-store", signal });
  return r.ok ? ((await r.json()) as T) : null;
}

/** Null when the analysis is not completed or results.json cannot be read. */
export async function loadCoachContext(jobId: string, signal?: AbortSignal): Promise<CoachContext | null> {
  const base = `/api/v1/analyses/${encodeURIComponent(jobId)}`;
  const [job, results, match, dataset] = await Promise.all([
    load<StoredJob>(base, signal),
    load<VideoAnalysisResults>(`${base}/results`, signal),
    load<MatchDocument>(`${base}/match`, signal).catch(() => null),
    load<Record<string, unknown>>(`${base}/coach-dataset`, signal).catch(() => null),
  ]);
  if (!job || job.status !== "completed" || !results) return null;
  const analysis = buildVideoAnalysisSnapshot(results, {
    jobId,
    sourceKind: job.source.kind === "upload" ? "upload" : "sample",
    sourceName: job.source.name,
    capturedAt: new Date(job.created_at * 1000).toISOString(),
  }, match);
  return { analysis, coachDataset: dataset };
}

export async function fetchAvailability(signal?: AbortSignal): Promise<CoachAvailability> {
  try {
    const r = await fetch("/api/ai/status", { cache: "no-store", signal });
    const body = await r.json().catch(() => null);
    return availabilityFrom(r.status, body);
  } catch {
    return { kind: "unavailable" };
  }
}

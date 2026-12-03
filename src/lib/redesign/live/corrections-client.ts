// Reads and saves manual corrections through the studio's proxy, exactly as the studio's correction panel does
// (src/components/correction-panel.tsx). The backend validates, stores the entry in corrections.json, keeps the raw
// output unchanged and rebuilds the derived files. After a save, the caller reloads the derived files.
import { apiUrl, correctionsUrl, fetchJson, LOCAL_AI_PROXY_BASE, LocalAiApiError } from "@/lib/local-ai/client";
import type { CorrectionEntry, IdentityPayload } from "./corrections";
import { parseMatchRallies, type MatchRallies, type RallyBoundaryPayload } from "./rally-boundaries";
import type { ContactReviewPayload, HitFramePayload, ShotLabelPayload } from "./contacts";

export async function listCorrections(jobId: string, signal?: AbortSignal): Promise<CorrectionEntry[]> {
  const body = await fetchJson<{ entries?: CorrectionEntry[] }>(correctionsUrl(LOCAL_AI_PROXY_BASE, jobId), { signal });
  return body.entries ?? [];
}

export type SaveResult = { ok: true; entry: CorrectionEntry } | { ok: false; code: string; message: string };

export async function saveCorrection(jobId: string, payload: IdentityPayload | RallyBoundaryPayload | ContactReviewPayload | ShotLabelPayload | HitFramePayload): Promise<SaveResult> {
  try {
    const body = await fetchJson<{ correction: CorrectionEntry }>(correctionsUrl(LOCAL_AI_PROXY_BASE, jobId), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return { ok: true, entry: body.correction };
  } catch (e) {
    return e instanceof LocalAiApiError ? { ok: false, code: e.code, message: e.message } : { ok: false, code: "failed", message: "" };
  }
}

/**
 * The rally list of the match document (GET /api/v1/analyses/{id}/match), computed on the backend from the saved
 * outputs and the corrections, so saved rally boundaries show up here. Null when the document has no rally block.
 */
export async function loadMatchRallies(jobId: string, signal?: AbortSignal): Promise<MatchRallies | null> {
  return parseMatchRallies(await loadMatchDocument(jobId, signal));
}

/** The whole match document, unparsed; each panel reads its own block (rallies, contacts, shots). */
export function loadMatchDocument(jobId: string, signal?: AbortSignal): Promise<unknown> {
  return fetchJson<unknown>(apiUrl(LOCAL_AI_PROXY_BASE, `/api/v1/analyses/${encodeURIComponent(jobId)}/match`), { signal });
}

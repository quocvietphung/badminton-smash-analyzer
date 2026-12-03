// Browser loader for the learned model's training data: the person's own shot_label corrections of the analyses on this
// computer (GET /api/v1/analyses/{id}/corrections, through the studio's same-origin proxy), joined with the evidence of
// those contacts. Nothing leaves this computer and nothing is downloaded: no third-party dataset, no weights.
import { artifactUrl, fetchJson, LOCAL_AI_PROXY_BASE } from "@/lib/local-ai/client";
import { listCorrections, loadMatchDocument } from "../corrections-client";
import { parseMatchContacts } from "../contacts";
import { buildOverlayIndex, type OverlayShuttleFile, type OverlayTracksFile } from "../overlay";
import type { TracksFile } from "../adapter";
import type { LiveSession } from "../sessions";
import { buildCourtFoot, type ShotInput } from "./features";
import type { Example } from "./knn";
import { examplesOfAnalysis } from "./suggest";

/** At most this many analyses are read for labels (the newest sessions first). */
export const CORPUS_LIMIT = 40;

export interface Corpus { examples: Example[]; /** Analyses that hold at least one label of the person. */ labelledJobs: number; /** Analyses whose labels could not be read. */ unreadable: number }

/** The shot input of one analysis from its match document and its tracking files; null when the document has no contacts. */
export async function loadShotInput(jobId: string, signal?: AbortSignal, matchDoc?: unknown): Promise<{ input: ShotInput; window: number } | null> {
  const [doc, tracks, shuttle] = await Promise.all([
    matchDoc !== undefined ? Promise.resolve(matchDoc) : loadMatchDocument(jobId, signal),
    fetchJson<OverlayTracksFile & TracksFile>(artifactUrl(LOCAL_AI_PROXY_BASE, jobId, "player_tracks.json"), { signal }).catch(() => null),
    fetchJson<OverlayShuttleFile>(artifactUrl(LOCAL_AI_PROXY_BASE, jobId, "shuttle_trajectory.json"), { signal }).catch(() => null),
  ]);
  const contacts = parseMatchContacts(doc);
  if (!contacts) return null;
  const fps = typeof (doc as { fps?: unknown })?.fps === "number" && (doc as { fps: number }).fps > 0 ? (doc as { fps: number }).fps : 0;
  const overlay = buildOverlayIndex(tracks, shuttle, 0);
  const courtCalibrated = (doc as { court?: { status?: string } })?.court?.status === "calibrated";
  return { input: { contacts: contacts.rows, overlay, fps, courtFoot: courtCalibrated ? buildCourtFoot(tracks) : null }, window: contacts.window };
}

// Examples of other analyses are kept for the page's lifetime, keyed by the analysis and its corrections, so a label saved
// elsewhere is picked up on the next read and nothing is fetched twice.
const cache = new Map<string, { sig: string; examples: Example[] }>();

const signature = (entries: Array<{ id: string; type: string }>) => entries.filter((e) => e.type === "shot_label" || e.type === "contact_review").map((e) => e.id).join(",");

/** The person's labelled contacts over the sessions' active analyses. A failed analysis is counted, never guessed. */
export async function loadShotCorpus(sessions: readonly LiveSession[], signal?: AbortSignal): Promise<Corpus> {
  const jobs = sessions.flatMap((s) => (s.active ? [s.active.jobId] : [])).slice(0, CORPUS_LIMIT);
  const examples: Example[] = [];
  let labelledJobs = 0, unreadable = 0;
  const queue = [...jobs];
  const worker = async () => {
    for (let id = queue.shift(); id && !signal?.aborted; id = queue.shift()) {
      try {
        const entries = await listCorrections(id, signal);
        const labels = entries.filter((e) => e.type === "shot_label");
        if (labels.length === 0) continue;
        const sig = signature(entries);
        const hit = cache.get(id);
        let ex: Example[];
        if (hit && hit.sig === sig) ex = hit.examples;
        else {
          const loaded = await loadShotInput(id, signal);
          ex = loaded ? examplesOfAnalysis(id, loaded.input, entries, loaded.window) : [];
          cache.set(id, { sig, examples: ex });
        }
        labelledJobs++;
        examples.push(...ex);
      } catch {
        if (!signal?.aborted) unreadable++;
      }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  examples.sort((a, b) => (a.key < b.key ? -1 : 1));
  return { examples, labelledJobs, unreadable };
}

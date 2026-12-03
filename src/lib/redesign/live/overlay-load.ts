// Browser loader for the overlay index of one local analysis: reads player_tracks.json and shuttle_trajectory.json
// through the studio's same-origin proxy (which adds the API token on the server). Never sends a file path.
import { artifactUrl, fetchJson, LOCAL_AI_PROXY_BASE } from "@/lib/local-ai/client";
import { buildOverlayIndex, type OverlayIndex, type OverlayShuttleFile, type OverlayTracksFile } from "./overlay";
import type { LiveSource } from "./adapter";
import type { SegmentsFile } from "./segments";

/** Null when neither file can be read; a missing file leaves its part of the index empty. */
export async function loadOverlay(jobId: string, frameCount: number, signal?: AbortSignal): Promise<OverlayIndex | null> {
  const [tracks, shuttle] = await Promise.all([
    fetchJson<OverlayTracksFile>(artifactUrl(LOCAL_AI_PROXY_BASE, jobId, "player_tracks.json"), { signal }).catch(() => null),
    fetchJson<OverlayShuttleFile>(artifactUrl(LOCAL_AI_PROXY_BASE, jobId, "shuttle_trajectory.json"), { signal }).catch(() => null),
  ]);
  if (!tracks && !shuttle) return null;
  return buildOverlayIndex(tracks, shuttle, frameCount);
}

// One load per opened analysis object: every screen of a version shares it. A reload after a saved correction makes a
// new LiveSource (the backend rebuilt the derived identities), so the index is read again.
const cache = new WeakMap<LiveSource, Promise<OverlayIndex | null>>();

export function loadOverlayFor(source: LiveSource, frameCount: number): Promise<OverlayIndex | null> {
  let p = cache.get(source);
  if (!p) {
    p = loadOverlay(source.jobId, frameCount).catch(() => null);
    cache.set(source, p);
  }
  return p;
}

// Identity status runs (identity_events.json `segments`), loaded once per opened analysis like the overlay index.
const segCache = new WeakMap<LiveSource, Promise<SegmentsFile | null>>();

export function loadSegmentsFor(source: LiveSource): Promise<SegmentsFile | null> {
  let p = segCache.get(source);
  if (!p) {
    p = fetchJson<SegmentsFile>(artifactUrl(LOCAL_AI_PROXY_BASE, source.jobId, "identity_events.json")).catch(() => null);
    segCache.set(source, p);
  }
  return p;
}

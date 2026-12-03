"use client";

import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { loadMatchDocument } from "../../../lib/redesign/live/corrections-client";
import { chapterRallies, parseMatchRallies } from "../../../lib/redesign/live/rally-boundaries";
import { useCourtside } from "./store";

export type MatchDocState = { state: "loading" | "error" | "ready"; raw: unknown };

/**
 * Loads the match document of the open analysis (GET /api/v1/analyses/{id}/match) into the store, once per analysis
 * and again after each saved correction (`matchRev`), because the backend applies the corrections when it builds it.
 * Mounted once in the shell. A failed reload keeps the last document on screen, marked as an error.
 */
export function MatchDocLoader() {
  const { jobId, rev } = useCourtside(useShallow((x) => ({ jobId: x.live?.jobId ?? null, rev: x.matchRev })));
  useEffect(() => {
    const st = useCourtside.getState();
    if (!jobId) { st.setMatchDoc(null); st.setMatchChapters(null); return; }
    if (st.matchChapters && st.matchChapters.jobId !== jobId) st.setMatchChapters(null);
    const prev = st.matchDoc;
    const keep = prev && prev.jobId === jobId ? prev.raw : null;
    st.setMatchDoc({ jobId, rev, state: "loading", raw: keep });
    const ctrl = new AbortController();
    loadMatchDocument(jobId, ctrl.signal).then(
      (raw) => {
        const now = useCourtside.getState();
        now.setMatchDoc({ jobId, rev, state: "ready", raw });
        // The match document's rallies (a person's boundaries applied) as chapters, for Watch's chapter source.
        const parsed = parseMatchRallies(raw);
        const fps = typeof (raw as { fps?: unknown })?.fps === "number" && (raw as { fps: number }).fps > 0 ? (raw as { fps: number }).fps : now.match.fps;
        now.setMatchChapters(parsed && parsed.items.length > 0 ? { jobId, rallies: chapterRallies(parsed.items, fps) } : null);
      },
      () => { if (!ctrl.signal.aborted) useCourtside.getState().setMatchDoc({ jobId, rev, state: "error", raw: keep }); },
    );
    return () => ctrl.abort();
  }, [jobId, rev]);
  return null;
}

/** The match document for the open analysis, and `reload` to read it again after a save. */
export function useMatchDoc(jobId: string | null): { doc: MatchDocState; reload: () => void } {
  const { held, reload } = useCourtside(useShallow((x) => ({ held: x.matchDoc, reload: x.bumpMatchRev })));
  const doc: MatchDocState = held && held.jobId === jobId ? { state: held.state, raw: held.raw } : { state: "loading", raw: null };
  return { doc, reload };
}

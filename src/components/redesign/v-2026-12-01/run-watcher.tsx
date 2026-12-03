"use client";

import { useEffect } from "react";
import { loadLiveAnalysis } from "../../../lib/redesign/live/load";
import { useJobPoll } from "../../../lib/redesign/live/use-job-poll";
import { useRoom } from "./store";

export const RUN_STORAGE_KEY = "cuttingroom.run";

/**
 * Follows the analysis started from Ingest by polling its status through the proxy, on every screen. When it
 * completes, its evidence is loaded; it opens in the Workbench if the user is still on Ingest, otherwise the run chip
 * offers it. A failed job stops polling and keeps its error for the Ingest screen.
 */
export default function RunWatcher() {
  const jobId = useRoom((st) => st.run?.jobId ?? null);
  const { setRun, patchRun } = useRoom.getState();

  // Resume a run after a reload.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(RUN_STORAGE_KEY);
      if (saved && /^[0-9a-f]{32}$/.test(saved) && !useRoom.getState().run) setRun({ jobId: saved, view: null, pollError: false, ready: false });
    } catch { /* storage unavailable */ }
  }, [setRun]);

  useEffect(() => {
    if (!jobId) return;
    try { localStorage.setItem(RUN_STORAGE_KEY, jobId); } catch { /* ignore */ }
  }, [jobId]);

  useJobPoll(jobId, {
    onView: (view) => patchRun({ view, pollError: false }),
    onPollError: () => patchRun({ pollError: true }),
    onFailed: () => forget(),
    onUnknown: () => { forget(); setRun(null); },
    onDone: (loaded) => {
      forget();
      if (!loaded || !jobId) { patchRun({ pollError: true }); return; }
      const st = useRoom.getState();
      if (st.screen === "ingest") {
        st.openLive(loaded.source, loaded.match);
        st.setScreen("workbench");
        setRun(null);
      } else {
        patchRun({ ready: true });
        pending.set(jobId, loaded);
      }
    },
  });

  return null;
}

function forget() {
  try { localStorage.removeItem(RUN_STORAGE_KEY); } catch { /* ignore */ }
}

/** Loaded results waiting for the user to open them from the run chip. */
export const pending = new Map<string, Extract<Awaited<ReturnType<typeof loadLiveAnalysis>>, { ok: true }>>();

export function openPending(jobId: string): boolean {
  const loaded = pending.get(jobId);
  if (!loaded) return false;
  pending.delete(jobId);
  const st = useRoom.getState();
  st.openLive(loaded.source, loaded.match);
  st.setScreen("workbench");
  st.setRun(null);
  return true;
}

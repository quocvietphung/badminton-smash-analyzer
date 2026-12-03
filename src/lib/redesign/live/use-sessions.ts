"use client";
// Sessions (one per video) for any design version: the list, a refresh, and the earlier runs of a sample.
import { useCallback, useEffect, useState } from "react";
import { listAnalysisRefs, listLiveSessions } from "./load";
import type { AnalysisRef, LiveSession } from "./sessions";

export type SessionsState = { kind: "loading" } | { kind: "offline" } | { kind: "ready"; sessions: LiveSession[]; refs: AnalysisRef[] | null };

/** Loads GET /api/v1/sessions (and the run list for earlier runs of samples) through the proxy; `reload` reads again. */
export function useSessions(): { state: SessionsState; reload: () => void } {
  const [state, setState] = useState<SessionsState>({ kind: "loading" });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController();
    Promise.all([listLiveSessions(ctrl.signal), listAnalysisRefs(ctrl.signal)]).then(
      ([sessions, refs]) => { if (!ctrl.signal.aborted) setState({ kind: "ready", sessions, refs }); },
      () => { if (!ctrl.signal.aborted) setState({ kind: "offline" }); },
    );
    return () => ctrl.abort();
  }, [tick]);
  const reload = useCallback(() => { setState({ kind: "loading" }); setTick((n) => n + 1); }, []);
  return { state, reload };
}

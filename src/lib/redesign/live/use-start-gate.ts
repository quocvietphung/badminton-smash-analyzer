"use client";
// Before a run starts, ask the backend's sessions whether this video already has an analysis. If it has, the person
// chooses (open it, or run again); otherwise the run starts at once. A failed lookup never blocks a run: the backend
// refuses a second queued or running run of a video by itself (analysis_running) and stays the authority.
import { useCallback, useState } from "react";
import { startOffer, type LiveSession } from "./sessions";
import type { SessionLookup } from "./load";

export interface StartGate {
  offer: LiveSession | null;
  checking: boolean;
  /** The file could not be compared with the saved analyses. */
  unchecked: boolean;
  /** Look the video up, then start (or show the offer). */
  gate: (lookup: () => Promise<SessionLookup>, go: () => Promise<void>) => Promise<void>;
  /** Run again after the offer. */
  rerun: () => Promise<void>;
  dismiss: () => void;
}

export function useStartGate(): StartGate {
  const [offer, setOffer] = useState<{ session: LiveSession; go: () => Promise<void> } | null>(null);
  const [checking, setChecking] = useState(false);
  const [unchecked, setUnchecked] = useState(false);
  const gate = useCallback(async (lookup: () => Promise<SessionLookup>, go: () => Promise<void>) => {
    setOffer(null); setUnchecked(false); setChecking(true);
    let found: SessionLookup | null = null;
    try { found = await lookup(); } catch { found = null; }
    setChecking(false);
    if (found?.unchecked) setUnchecked(true);
    if (found?.session && startOffer(found.session).kind !== "run") { setOffer({ session: found.session, go }); return; }
    await go();
  }, []);
  const rerun = useCallback(async () => {
    const o = offer;
    setOffer(null);
    if (o) await o.go();
  }, [offer]);
  const dismiss = useCallback(() => { setOffer(null); setUnchecked(false); }, []);
  return { offer: offer?.session ?? null, checking, unchecked, gate, rerun, dismiss };
}

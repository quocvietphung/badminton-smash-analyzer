"use client";

import { useMemo } from "react";
import { buildLedger } from "../../../lib/redesign/live/errata";
import { ledgerKnown, savedOf, useAlmanac } from "./store";
import { tr } from "./copy";

/**
 * Frames of the open items, as Errata counts them: identity events that ask for a person and no saved correction
 * covers yet. `known` is false while a real analysis's corrections.json has not been read.
 */
export function useOpenFrames(): { frames: number[]; known: boolean } {
  const events = useAlmanac((st) => st.match.identityEvents);
  const live = useAlmanac((st) => st.live);
  const list = useAlmanac((st) => savedOf(st).list);
  const known = useAlmanac(ledgerKnown);
  return useMemo(() => {
    const entries = list?.state === "ready" ? list.entries : [];
    const frames = [...new Set(buildLedger(events, entries).open.map((i) => i.event.evidence.frame))];
    return { frames, known: !live || known };
  }, [events, live, list, known]);
}

/** "Open items on Errata: n", as a link to the Errata screen. */
export function OpenItemsLink({ className }: { className?: string }) {
  const lang = useAlmanac((st) => st.lang);
  const setScreen = useAlmanac((st) => st.setScreen);
  const { frames, known } = useOpenFrames();
  return (
    <button className={className} onClick={() => setScreen("errata")}>
      {tr(lang, known ? "evOpenCount" : "evOpenUnknown").replace("{n}", String(frames.length))}
    </button>
  );
}

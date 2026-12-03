"use client";

import { useCallback, useState, type RefObject } from "react";
import { LensCanvas, type LensTokens } from "../../../lib/redesign/live/lens-canvas";
import type { LiveSource } from "../../../lib/redesign/live/adapter";
import type { Lang } from "../../../lib/redesign/format";
import type { PlayerId } from "../../../lib/redesign/mock/types";
import { tr } from "./copy";
import w from "./workbench.module.css";

const TOKENS: LensTokens = { players: { P1: "--p1", P2: "--p2", P3: "--p3", P4: "--p4" }, unassigned: "--text-dim", ink: "--badge-ink", shuttle: "--accent" };

/**
 * The shared lens over the source video (src/lib/redesign/live/lens-canvas.tsx): player boxes from player_tracks.json
 * (dashed with "?" when the identity is uncertain or missing) and the shuttle trail, in image space, with the
 * Cutting Room's tokens and words.
 */
export default function LiveLens({ live, frame, frameCount, stageRef, lang }: {
  live: LiveSource; frame: number; frameCount: number; stageRef: RefObject<HTMLDivElement | null>; lang: Lang;
}) {
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const label = useCallback((p: PlayerId | null) => (p ? tr(lang, `lens${p}`) : tr(lang, "lensTrack")), [lang]);
  return (
    <>
      <LensCanvas live={live} frame={frame} frameCount={frameCount} stageRef={stageRef} tokens={TOKENS} label={label} className={w.lens} onState={setState} />
      {state !== "ready" && <p className={w.lensState} role="status">{tr(lang, state === "loading" ? "lensLoading" : "lensMissing")}</p>}
    </>
  );
}

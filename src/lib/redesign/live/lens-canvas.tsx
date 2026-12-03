"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { containFit, type OverlayIndex } from "./overlay";
import { loadOverlayFor } from "./overlay-load";
import { drawLens, type LensFocus, type LensLayers } from "./lens-draw";
import type { LiveSource } from "./adapter";
import type { PlayerId } from "../mock/types";

/** The annotated video's rule: identity boxes and the shuttle trail; tentative tracker boxes stay hidden. */
export const DEFAULT_LENS_LAYERS: LensLayers = { boxes: true, trail: true, uncertainOnly: false, tentative: false };

/** CSS custom properties a version maps its own tokens to; read from the canvas so themes follow. */
export interface LensTokens { players: Record<PlayerId, string>; unassigned: string; ink: string; shuttle: string }

const cssVar = (el: Element, name: string, fallback: string) => getComputedStyle(el).getPropertyValue(name).trim() || fallback;

/**
 * The shared lens over a source video: loads the overlay index once per opened analysis, measures the stage (the box
 * the video fills with object-fit: contain) and redraws for each frame of the playhead at the device pixel ratio.
 * `state` tells the version whether to show a loading or missing line.
 */
export function LensCanvas({ live, frame, frameCount, stageRef, tokens, label, className, layers = DEFAULT_LENS_LAYERS, focus, onState }: {
  live: LiveSource; frame: number; frameCount: number; stageRef: RefObject<HTMLElement | null>; tokens: LensTokens;
  label: (p: PlayerId | null) => string; className?: string; layers?: LensLayers;
  /** Review: emphasise one tracker id (others dimmed) and show tracker ids in the labels. Keep it memoised. */
  focus?: LensFocus;
  onState?: (s: "loading" | "ready" | "missing") => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [overlay, setOverlay] = useState<{ key: LiveSource; index: OverlayIndex | null } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    let on = true;
    loadOverlayFor(live, frameCount).then((index) => { if (on) setOverlay({ key: live, index }); });
    return () => { on = false; };
  }, [live, frameCount]);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [stageRef]);
  const index = overlay && overlay.key === live ? overlay.index : null;
  const state = overlay?.key !== live ? "loading" : index?.width ? "ready" : "missing";
  useEffect(() => { onState?.(state); }, [state, onState]);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !index?.width || !index.height || size.w === 0) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(size.w * dpr);
    c.height = Math.round(size.h * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    drawLens(ctx, index, frame, containFit(index.width, index.height, size.w, size.h), layers, {
      player: (p) => cssVar(c, tokens.players[p], "#888888"),
      unassigned: cssVar(c, tokens.unassigned, "#888888"),
      badgeInk: cssVar(c, tokens.ink, "#000000"),
      shuttle: cssVar(c, tokens.shuttle, "#ffd400"),
      label,
      fontPx: 12,
    }, focus);
  }, [index, frame, size, layers, tokens, label, focus]);
  return <canvas ref={canvasRef} className={className} aria-hidden />;
}

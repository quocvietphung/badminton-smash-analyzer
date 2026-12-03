"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatEvidence, frameToTime, pointerToFrame, toPeaks, adjacentEvent } from "../../../lib/redesign/format";
import { useAlmanac } from "./store";
import { tr } from "./copy";
import e from "./evidence.module.css";

const H = 132;

/**
 * Canvas strip of shuttle image motion drawn as min/max peaks per pixel column at device pixel ratio.
 * Technique from wavesurfer.js (BSD-3-Clause); own code, nothing copied.
 */
export default function Waveform() {
  const { lang, theme, frame, setFrame, stepFrame, match: M } = useAlmanac();
  const EVENT_FRAMES = useMemo(() => [...M.shots.map((s) => s.evidence.frame), ...M.identityEvents.map((i) => i.evidence.frame)], [M]);
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.floor(el.clientWidth)));
    ro.observe(el);
    setWidth(Math.floor(el.clientWidth));
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c || width <= 0) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    c.width = Math.round(width * dpr);
    c.height = Math.round(H * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(c);
    const col = (n: string) => css.getPropertyValue(n).trim() || "#888";
    const ink = col("--ink"), ink2 = col("--ink-2"), rule = col("--rule"), p1 = col("--p1"), p2 = col("--p2"), warn = col("--warn"), paper2 = col("--paper-2"), accent = col("--accent");
    ctx.clearRect(0, 0, width, H);
    const fx = (f: number) => (f / (M.frameCount - 1)) * width;
    // rally bands
    M.rallies.forEach((r, i) => {
      ctx.fillStyle = paper2;
      ctx.fillRect(fx(r.start.frame), 0, fx(r.end.frame) - fx(r.start.frame), H - 20);
      ctx.fillStyle = ink2;
      ctx.font = "10px ui-monospace, monospace";
      if (fx(r.end.frame) - fx(r.start.frame) > 14) ctx.fillText(String(i + 1), fx(r.start.frame) + 3, 11);
    });
    // peaks, mirrored around the centre line
    const peaks = toPeaks(M.activityBins, width);
    const mid = (H - 20) / 2 + 6;
    ctx.fillStyle = ink;
    peaks.forEach((p, x) => { const a = Math.max(1, p.max * (mid - 14)); ctx.fillRect(x, mid - a, 1, a * 2); });
    ctx.fillStyle = rule;
    ctx.fillRect(0, mid, width, 1);
    // shot ticks: circle for Player 1, square for Player 2, so shape carries identity
    M.shots.forEach((s) => {
      const x = fx(s.evidence.frame);
      ctx.fillStyle = s.player === "P1" ? p1 : s.player === "P2" ? p2 : col(`--${s.player.toLowerCase()}`);
      ctx.beginPath();
      if (s.player === "P1") ctx.arc(x, H - 14, 3, 0, Math.PI * 2);
      else if (s.player === "P2") ctx.rect(x - 3, H - 17, 6, 6);
      else if (s.player === "P3") { ctx.moveTo(x, H - 18); ctx.lineTo(x + 4, H - 10); ctx.lineTo(x - 4, H - 10); ctx.closePath(); }
      else { ctx.moveTo(x, H - 18); ctx.lineTo(x + 4, H - 14); ctx.lineTo(x, H - 10); ctx.lineTo(x - 4, H - 14); ctx.closePath(); }
      ctx.fill();
    });
    // identity events as triangles
    M.identityEvents.forEach((i) => {
      const x = fx(i.evidence.frame);
      ctx.fillStyle = i.kind === "resolved_manual" ? accent : warn;
      ctx.beginPath(); ctx.moveTo(x, H - 8); ctx.lineTo(x - 4, H); ctx.lineTo(x + 4, H); ctx.closePath(); ctx.fill();
    });
    // playhead
    const px = fx(frame);
    ctx.fillStyle = ink;
    ctx.fillRect(px - 1, 0, 2, H);
  }, [width, frame, theme, M]);

  const t = (k: string) => tr(lang, k);
  const onPointer = (ev: React.PointerEvent<HTMLCanvasElement>, commit: boolean) => {
    const rect = ev.currentTarget.getBoundingClientRect();
    const f = pointerToFrame(ev.clientX - rect.left, rect.width, M.frameCount);
    setHover(f);
    if (commit || ev.buttons === 1) setFrame(f);
  };
  const onKey = (ev: React.KeyboardEvent) => {
    const big = ev.shiftKey ? 10 : 1;
    const map: Record<string, () => void> = {
      ArrowLeft: () => stepFrame(-big), ArrowRight: () => stepFrame(big),
      Home: () => setFrame(0), End: () => setFrame(M.frameCount - 1),
      PageUp: () => setFrame(adjacentEvent(EVENT_FRAMES, frame, -1)), PageDown: () => setFrame(adjacentEvent(EVENT_FRAMES, frame, 1)),
    };
    if (map[ev.key]) { ev.preventDefault(); map[ev.key](); }
  };
  const now = { timeSec: frameToTime(frame, M.fps), frame };
  return (
    <div className={e.waveWrap} ref={wrap}>
      <div role="slider" tabIndex={0} aria-label={t("playhead")} aria-valuemin={0} aria-valuemax={M.frameCount - 1} aria-valuenow={frame}
        aria-valuetext={formatEvidence(now)} onKeyDown={onKey} className={e.slider}>
        <canvas ref={canvas} style={{ width: "100%", height: H, touchAction: "none", display: "block" }} aria-hidden
          onPointerDown={(ev) => { ev.currentTarget.setPointerCapture(ev.pointerId); onPointer(ev, true); }}
          onPointerMove={(ev) => onPointer(ev, false)} onPointerLeave={() => setHover(null)} />
        {hover !== null && <span className={e.hoverTip} style={{ left: `${(hover / (M.frameCount - 1)) * 100}%` }}>{formatEvidence({ timeSec: frameToTime(hover, M.fps), frame: hover })}</span>}
      </div>
      <div className={e.legendRow}>
        <span>{t("shuttleActivity")} (px/frame, {t("estimateTag")})</span>
        <span>● {t("p1")}</span><span>■ {t("p2")}</span>{M.roster?.includes("P3") && <><span>▲ {t("p3")}</span><span>◆ {t("p4")}</span></>}<span>▲ {t("identityTitle")}</span>
      </div>
    </div>
  );
}

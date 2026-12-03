"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toPeaks } from "../../../lib/redesign/format";
import { useRoom } from "./store";
import { tr } from "./copy";
import { buildLanes, eventFrames, ensureVisible, laneKeyOf, rosterOf, segmentAt, timeToX, timecode, xToTime, zoomWindow, panWindow, type LaneModel } from "./logic";
import s from "./workbench.module.css";

type LaneKey = "rallies" | "p1" | "p2" | "p3" | "p4" | "identity" | "tracking" | "motion";
const LANE_COPY: Record<LaneKey, string> = {
  rallies: "laneRallies", p1: "laneP1", p2: "laneP2", p3: "laneP3", p4: "laneP4", identity: "laneIdentity", tracking: "laneTracking", motion: "laneMotion",
};
const SHAPE_CLASS: Partial<Record<LaneKey, string>> = { p1: "shapeDia", p2: "shapeDot", p3: "shapeSq", p4: "shapeTri" };
const LANE_H = 30;
const RULER_H = 22;

const css = (el: HTMLElement, v: string) => getComputedStyle(el).getPropertyValue(v).trim() || "#888";

/**
 * Multitrack timeline drawn on one canvas at device pixel ratio (peaks technique from wavesurfer.js, lane layout
 * after Grafana's state timeline; own code). One shared playhead; the canvas is a slider for keyboard users.
 */
export default function Timeline() {
  const { lang, frame, win, setFrame, setWin, theme, match: m } = useRoom();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(600);
  const [hover, setHover] = useState<number | null>(null);
  const lanes = useMemo<LaneModel[]>(() => buildLanes(m), [m]);
  const events = useMemo(() => eventFrames(m), [m]);
  // One shot lane per identity: two in singles, four in doubles.
  const LANE_KEYS = useMemo<LaneKey[]>(() => ["rallies", ...rosterOf(m).map(laneKeyOf), "identity", "tracking", "motion"], [m]);
  const t = (k: string) => tr(lang, k);
  const total = m.durationSec;
  const fps = m.fps;
  const height = RULER_H + LANE_KEYS.length * LANE_H;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.max(240, el.clientWidth)));
    ro.observe(el);
    setWidth(Math.max(240, el.clientWidth));
    return () => ro.disconnect();
  }, []);

  // Keep the playhead on screen while it moves.
  useEffect(() => {
    const next = ensureVisible(win, frame / fps, total);
    if (next !== win) setWin(next);
  }, [frame, win, fps, total, setWin]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(width * dpr);
    c.height = Math.round(height * dpr);
    const g = c.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const root = (c.closest("[data-theme]") as HTMLElement) ?? c;
    const col = { line: css(root, "--line"), dim: css(root, "--text-dim"), accent: css(root, "--accent"), p1: css(root, "--p1"), p2: css(root, "--p2"), p3: css(root, "--p3"), p4: css(root, "--p4"), warn: css(root, "--warn"), panel2: css(root, "--panel-2"), text: css(root, "--text") };
    g.clearRect(0, 0, width, height);
    // Ruler: a tick every `step` seconds, chosen from the visible span.
    const span = win.end - win.start;
    const steps = [1, 2, 5, 10, 15, 30, 60, 120];
    const step = steps.find((x) => span / x <= width / 80) ?? 120;
    g.font = "11px ui-monospace, monospace";
    g.fillStyle = col.dim;
    g.strokeStyle = col.line;
    g.textBaseline = "middle";
    for (let tt = Math.ceil(win.start / step) * step; tt <= win.end; tt += step) {
      const x = Math.round(timeToX(tt, win, width)) + 0.5;
      g.beginPath(); g.moveTo(x, RULER_H - 6); g.lineTo(x, RULER_H); g.stroke();
      g.fillText(timecode(tt * fps, fps).slice(0, 5), x + 4, 8);
    }
    LANE_KEYS.forEach((key, i) => {
      const y0 = RULER_H + i * LANE_H;
      g.fillStyle = i % 2 ? "transparent" : col.panel2;
      g.fillRect(0, y0, width, LANE_H);
      const cy = y0 + LANE_H / 2;
      if (key === "motion") {
        // min/max peaks per pixel column for the visible bins
        const per = total / m.activityBins.length;
        const a = Math.max(0, Math.floor(win.start / per));
        const b = Math.min(m.activityBins.length, Math.ceil(win.end / per));
        const peaks = toPeaks(m.activityBins.slice(a, b), Math.max(1, Math.floor(width / 2)));
        g.fillStyle = col.dim;
        peaks.forEach((pk, c) => {
          const h = Math.max(1, pk.max * (LANE_H - 6));
          g.fillRect(c * 2, cy + (LANE_H - 6) / 2 - h, 1.5, h);
        });
        return;
      }
      const lane = lanes.find((l) => l.key === key)!;
      for (const sg of lane.segments) {
        if (sg.endSec < win.start || sg.startSec > win.end) continue;
        const x1 = timeToX(sg.startSec, win, width);
        const x2 = Math.max(x1 + 2, timeToX(sg.endSec, win, width));
        if (key === "rallies") {
          g.fillStyle = col.accent; g.globalAlpha = 0.28; g.fillRect(x1, y0 + 5, x2 - x1, LANE_H - 10); g.globalAlpha = 1;
          g.strokeStyle = col.accent; g.strokeRect(x1 + 0.5, y0 + 5.5, x2 - x1 - 1, LANE_H - 11);
          if (x2 - x1 > 26) { g.fillStyle = col.text; g.fillText(sg.label, x1 + 5, cy); }
        } else if (key === "p1") {
          g.fillStyle = col.p1; g.beginPath(); g.moveTo(x1, cy - 7); g.lineTo(x1 + 7, cy); g.lineTo(x1, cy + 7); g.lineTo(x1 - 7, cy); g.closePath(); g.fill();
        } else if (key === "p2") {
          g.fillStyle = col.p2; g.beginPath(); g.arc(x1, cy, 6, 0, Math.PI * 2); g.fill();
        } else if (key === "p3") {
          g.fillStyle = col.p3; g.fillRect(x1 - 5.5, cy - 5.5, 11, 11);
        } else if (key === "p4") {
          g.fillStyle = col.p4; g.beginPath(); g.moveTo(x1, cy - 7); g.lineTo(x1 + 7, cy + 6); g.lineTo(x1 - 7, cy + 6); g.closePath(); g.fill();
        } else if (key === "identity") {
          g.fillStyle = col.warn; g.beginPath(); g.moveTo(x1, cy - 8); g.lineTo(x1 + 8, cy + 7); g.lineTo(x1 - 8, cy + 7); g.closePath(); g.fill();
        } else {
          g.fillStyle = col.warn; g.globalAlpha = 0.55; g.fillRect(x1, y0 + 9, x2 - x1, LANE_H - 18); g.globalAlpha = 1;
        }
      }
    });
    // Playhead and hover line.
    const px = timeToX(frame / fps, win, width);
    if (hover != null) {
      const hx = timeToX(hover / fps, win, width);
      g.strokeStyle = col.dim; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(hx, 0); g.lineTo(hx, height); g.stroke(); g.setLineDash([]);
    }
    g.strokeStyle = col.accent; g.lineWidth = 2; g.beginPath(); g.moveTo(px, 0); g.lineTo(px, height); g.stroke(); g.lineWidth = 1;
    g.fillStyle = col.accent; g.beginPath(); g.moveTo(px - 6, 0); g.lineTo(px + 6, 0); g.lineTo(px, 8); g.closePath(); g.fill();
  }, [width, height, win, frame, hover, lanes, m, fps, total, theme, LANE_KEYS]);

  const frameAt = useCallback((clientX: number) => {
    const r = canvas.current!.getBoundingClientRect();
    return Math.round(xToTime(clientX - r.left, win, width) * fps);
  }, [win, width, fps]);

  const onKey = (e: React.KeyboardEvent) => {
    const big = e.shiftKey ? 10 : 1;
    const st = useRoom.getState();
    switch (e.key) {
      case "ArrowLeft": st.stepFrame(-big); break;
      case "ArrowRight": st.stepFrame(big); break;
      case "Home": st.setFrame(0); break;
      case "End": st.setFrame(m.frameCount - 1); break;
      case "PageUp": { const f = [...events].reverse().find((x) => x < st.frame); if (f != null) st.setFrame(f); break; }
      case "PageDown": { const f = events.find((x) => x > st.frame); if (f != null) st.setFrame(f); break; }
      case " ": st.setPlaying(!st.playing); break;
      case "+": case "=": setWin(zoomWindow(win, 0.5, st.frame / fps, total)); break;
      case "-": setWin(zoomWindow(win, 2, st.frame / fps, total)); break;
      default: return;
    }
    e.preventDefault();
  };

  const here = segmentAt(lanes.find((l) => l.key === "rallies")!.segments, frame / fps);
  return (
    <div className={s.tlRow}>
      <ul className={s.laneLabels} style={{ paddingTop: RULER_H }}>
        {LANE_KEYS.map((k) => (
          <li key={k} style={{ height: LANE_H }}>
            {SHAPE_CLASS[k] && <span className={s[SHAPE_CLASS[k]!]} aria-hidden />}
            {t(LANE_COPY[k])}
          </li>
        ))}
      </ul>
      <div ref={wrap} className={s.tlCanvasWrap}>
        <canvas
          ref={canvas}
          className={s.tlCanvas}
          style={{ width, height }}
          tabIndex={0}
          role="slider"
          aria-label={t("timelineLabel")}
          aria-valuemin={0}
          aria-valuemax={m.frameCount - 1}
          aria-valuenow={frame}
          aria-valuetext={`${timecode(frame, fps)}, ${t("frame")} ${frame}${here ? `, ${here.label}` : ""}`}
          onKeyDown={onKey}
          onPointerDown={(e) => { (e.target as HTMLElement).setPointerCapture(e.pointerId); setFrame(frameAt(e.clientX)); }}
          onPointerMove={(e) => { const f = frameAt(e.clientX); setHover(f); if (e.buttons === 1) setFrame(f); }}
          onPointerLeave={() => setHover(null)}
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) { e.preventDefault(); setWin(zoomWindow(win, e.deltaY > 0 ? 1.25 : 0.8, frameAt(e.clientX) / fps, total)); }
            else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) setWin(panWindow(win, (e.deltaX / width) * (win.end - win.start), total));
          }}
        />
        <div className={s.tlHover} aria-hidden>{hover != null ? `${timecode(hover, fps)} · ${t("frame")} ${hover}` : ""}</div>
      </div>
    </div>
  );
}

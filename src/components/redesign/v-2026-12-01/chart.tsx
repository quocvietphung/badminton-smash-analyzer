"use client";

import { useEffect, useRef } from "react";
import "uplot/dist/uPlot.min.css";
import type uPlot from "uplot";
import { useRoom } from "./store";
import { timecode, type Win } from "./logic";
import s from "./overview.module.css";

export interface ChartSeries { label: string; values: number[]; color: string; dash?: number[]; fill?: boolean }
interface Props {
  t: number[];
  series: ChartSeries[];
  height: number;
  yRange: [number, number];
  /** Accessible name; the chart is canvas, so a summary is read instead. */
  summary: string;
  /** Cursor sync key: charts that share it move their cursors together (uPlot cursor.sync). */
  syncKey?: string;
  /** Show the shared playhead as a vertical line and let a click set it. */
  linkPlayhead?: boolean;
  /** Visible time window in seconds; follows the timeline zoom. */
  win?: Win;
}

const resolve = (el: HTMLElement, c: string) => (c.startsWith("var(") ? css(el, c.slice(4, -1)) : c);
const css = (el: HTMLElement, name: string) => getComputedStyle(el).getPropertyValue(name).trim() || "#888";

/** Canvas line chart on uPlot (MIT). The library is loaded on demand so the existing studio never pays for it. */
export default function Chart({ t, series, height, yRange, summary, syncKey, linkPlayhead, win }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const plot = useRef<uPlot | null>(null);
  const theme = useRoom((x) => x.theme);
  const frame = useRoom((x) => x.frame);
  const frameRef = useRef(frame);
  const winRef = useRef(win);

  useEffect(() => {
    let disposed = false;
    const el = host.current;
    if (!el) return;
    (async () => {
      const { default: UPlot } = await import("uplot");
      if (disposed || !el) return;
      const root = (el.closest("[data-theme]") as HTMLElement) ?? el;
      const text = css(root, "--text-dim");
      const grid = css(root, "--line");
      const fps = useRoom.getState().match.fps;
      const opts: uPlot.Options = {
        width: Math.max(200, el.clientWidth),
        height,
        legend: { show: false },
        padding: [8, 8, 0, 0],
        cursor: { sync: syncKey ? { key: syncKey } : undefined, points: { size: 7 }, drag: { x: false, y: false } },
        scales: { x: { time: false }, y: { range: yRange } },
        axes: [
          { stroke: text, grid: { stroke: grid, width: 1, dash: [2, 4] }, ticks: { stroke: grid }, values: (_u, v) => v.map((n) => timecode(n * fps, fps).slice(0, 5)), font: "11px ui-monospace, monospace" },
          { stroke: text, grid: { stroke: grid, width: 1, dash: [2, 4] }, ticks: { stroke: grid }, size: 44, font: "11px ui-monospace, monospace" },
        ],
        series: [
          {},
          ...series.map((x) => ({
            label: x.label, stroke: resolve(root, x.color), width: 2, dash: x.dash,
            fill: x.fill ? `${resolve(root, x.color)}33` : undefined, points: { show: false },
          })),
        ],
        hooks: {
          draw: [
            (u) => {
              if (!linkPlayhead) return;
              const x = u.valToPos(frameRef.current / fps, "x", true);
              if (!Number.isFinite(x)) return;
              const { ctx } = u;
              ctx.save();
              ctx.strokeStyle = css(root, "--accent");
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(x, u.bbox.top);
              ctx.lineTo(x, u.bbox.top + u.bbox.height);
              ctx.stroke();
              ctx.restore();
            },
          ],
        },
      };
      const u = new UPlot(opts, [t, ...series.map((x) => x.values)], el);
      plot.current = u;
      if (winRef.current) u.setScale("x", { min: winRef.current.start, max: winRef.current.end });
      if (linkPlayhead) {
        u.over.addEventListener("click", () => {
          const idx = u.cursor.idx;
          if (idx != null && t[idx] != null) useRoom.getState().setFrame(Math.round(t[idx] * fps));
        });
      }
      const ro = new ResizeObserver(() => u.setSize({ width: Math.max(200, el.clientWidth), height }));
      ro.observe(el);
      (u as unknown as { _ro: ResizeObserver })._ro = ro;
    })();
    return () => {
      disposed = true;
      const u = plot.current as (uPlot & { _ro?: ResizeObserver }) | null;
      u?._ro?.disconnect();
      u?.destroy();
      plot.current = null;
    };
  }, [t, series, height, yRange, syncKey, linkPlayhead, theme]);

  useEffect(() => {
    winRef.current = win;
    if (win) plot.current?.setScale("x", { min: win.start, max: win.end });
  }, [win]);

  useEffect(() => { frameRef.current = frame; plot.current?.redraw(false, false); }, [frame]);

  return <div ref={host} className={s.chartHost} role="img" aria-label={summary} style={{ minHeight: height }} />;
}

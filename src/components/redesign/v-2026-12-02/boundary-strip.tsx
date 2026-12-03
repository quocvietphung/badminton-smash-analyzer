"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { framesPerPixel, frameShare, moveRegion, regionWindow, type FrameRegion, type RegionSide } from "../../../lib/redesign/live/region";
import type { MatchRallyLite } from "../../../lib/redesign/live/rally-boundaries";
import { formatEvidence } from "../../../lib/redesign/format";
import { tr } from "./copy";
import { useCourtside } from "./store";
import x from "./screens.module.css";

const BINS = 90;

/**
 * A zoomed strip around the rally being edited, like an audio editor's region: the draft as a band with two handles
 * (sliders: arrows move one frame, Shift + arrows or Page keys one second, Home and End go to the handle's minimum and maximum;
 * or drag), the other rallies of the match analysis as context, the shuttle detections as a density row, and the
 * preview's frame as a cursor. Region maths in `live/region.ts` (adapted from wavesurfer.js regions, BSD-3-Clause).
 */
export default function BoundaryStrip({ region, onChange, last, fps, cursor, items, editing, detected }: {
  region: FrameRegion;
  onChange: (r: FrameRegion) => void;
  last: number;
  fps: number;
  /** The frame the preview shows. */
  cursor: number;
  items: readonly MatchRallyLite[];
  /** The rally being edited (left out of the context blocks); null for a new rally. */
  editing: number | null;
  detected: ReadonlySet<number> | null;
}) {
  const lang = useCourtside((s) => s.lang);
  const t = (k: string) => tr(lang, k);
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ side: RegionSide; x0: number; r0: FrameRegion; win: FrameRegion } | null>(null);
  const pad = Math.max(1, Math.round(fps * 3));
  // The window is frozen while a drag runs, so the strip does not rescale under the pointer.
  const [frozen, setFrozen] = useState<FrameRegion | null>(null);
  const live = regionWindow(region, pad, last);
  const win = frozen ?? live;
  const bins = useMemo(() => {
    if (!detected) return null;
    const span = win.end - win.start + 1;
    const out = new Array<number>(BINS).fill(0);
    const per = new Array<number>(BINS).fill(0);
    for (let f = win.start; f <= win.end; f++) {
      const b = Math.min(BINS - 1, Math.floor(((f - win.start) / span) * BINS));
      per[b]++;
      if (detected.has(f)) out[b]++;
    }
    return out.map((n, i) => (per[i] ? n / per[i] : 0));
  }, [detected, win.start, win.end]);

  const pct = (f: number) => `${(frameShare(f, win) * 100).toFixed(3)}%`;
  const widthPct = (a: number, b: number) => `${(Math.max(0, frameShare(b + 1, win) - frameShare(a, win)) * 100).toFixed(3)}%`;
  const ev = (f: number) => formatEvidence({ frame: f, timeSec: f / fps });

  const onKey = (side: "start" | "end") => (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? Math.max(1, Math.round(fps)) : 1;
    let d: number | null = null;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") d = -step;
    else if (e.key === "ArrowRight" || e.key === "ArrowUp") d = step;
    else if (e.key === "PageDown") d = -Math.max(1, Math.round(fps));
    else if (e.key === "PageUp") d = Math.max(1, Math.round(fps));
    // Home and End go to the values the slider announces (aria-valuemin and aria-valuemax), as the APG pattern says.
    else if (e.key === "Home") d = (side === "start" ? 0 : region.start + 1) - region[side];
    else if (e.key === "End") d = (side === "start" ? region.end - 1 : last) - region[side];
    if (d == null) return;
    e.preventDefault();
    e.stopPropagation();
    onChange(moveRegion(region, side, d, last));
  };
  const down = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    const side = (e.currentTarget.dataset.side ?? "both") as RegionSide;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { side, x0: e.clientX, r0: region, win };
    setFrozen(win);
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    const w = trackRef.current?.getBoundingClientRect().width ?? 0;
    if (!d || w <= 0) return;
    onChange(moveRegion(d.r0, d.side, (e.clientX - d.x0) * framesPerPixel(d.win, w), last));
  };
  const up = () => { drag.current = null; setFrozen(null); };
  const handlers = { onPointerMove: move, onPointerUp: up, onPointerCancel: up };

  return (
    <div className={x.strip}>
      <div className={x.stripScale} aria-hidden>
        <span>{ev(win.start)}</span><span>{ev(win.end)}</span>
      </div>
      <div ref={trackRef} className={x.stripTrack}>
        {items.filter((r) => r.index !== editing && r.endFrame >= win.start && r.startFrame <= win.end).map((r) => (
          <span key={`${r.index}-${r.startFrame}`} className={x.stripOther} data-person={r.source === "manual"} style={{ left: pct(r.startFrame), width: widthPct(Math.max(win.start, r.startFrame), Math.min(win.end, r.endFrame)) }}
            title={`${t("rally")} ${r.index}: f${r.startFrame}–f${r.endFrame}`} />
        ))}
        {bins && (
          <svg className={x.stripDensity} viewBox={`0 0 ${BINS} 10`} preserveAspectRatio="none" aria-hidden>
            {bins.map((v, i) => (v > 0 ? <rect key={i} x={i} y={10 - v * 10} width={1} height={v * 10} /> : null))}
          </svg>
        )}
        <span className={x.stripBand} style={{ left: pct(region.start), width: widthPct(region.start, region.end) }} data-side="both" onPointerDown={down} {...handlers} aria-hidden />
        {(["start", "end"] as const).map((side) => (
          <div
            key={side}
            role="slider"
            tabIndex={0}
            className={x.stripHandle}
            data-side={side}
            style={{ left: side === "start" ? pct(region.start) : pct(region.end + 1) }}
            aria-label={t(side === "start" ? "rbStart" : "rbEnd")}
            aria-valuemin={side === "start" ? 0 : region.start + 1}
            aria-valuemax={side === "start" ? region.end - 1 : last}
            aria-valuenow={region[side]}
            aria-valuetext={ev(region[side])}
            aria-orientation="horizontal"
            onKeyDown={onKey(side)}
            onPointerDown={down}
            {...handlers}
          />
        ))}
        <span className={x.stripCursor} style={{ left: pct(cursor) }} aria-hidden />
      </div>
      <p className={x.stripLegend}>
        <span><i className={x.keyBand} aria-hidden /> {t("rbStripDraft")}</span>
        <span><i className={x.keyOther} aria-hidden /> {t("rbStripOther")}</span>
        {bins && <span><i className={x.keyDensity} aria-hidden /> {t("rbStripDensity")}</span>}
        <span><i className={x.keyCursor} aria-hidden /> {t("rbStripCursor")}</span>
      </p>
    </div>
  );
}

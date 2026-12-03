"use client";

import { useShallow } from "zustand/react/shallow";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from "react";
import { Pause, Play, RotateCcw, StepBack, StepForward } from "lucide-react";
import { loadOverlayFor } from "../../../lib/redesign/live/overlay-load";
import type { OverlayIndex } from "../../../lib/redesign/live/overlay";
import { useFrameVideo } from "../../../lib/redesign/live/use-frame-video";
import { clamp, formatEvidence } from "../../../lib/redesign/format";
import { useCourtside, type Layers } from "./store";
import { tr } from "./copy";
import { Lens } from "./theater";
import w from "./watch.module.css";
import x from "./screens.module.css";

const REVIEW_LAYERS: Layers = { boxes: true, trail: false, uncertainOnly: false, court: false, tentative: true };

/**
 * The source video at the event, with the lens emphasising the track being corrected and showing tracker ids, so a
 * reviewer sees who is who before saving. Its own playhead (the Watch playhead is left alone); "Play the interval"
 * plays the correction's frames and stops at their end.
 */
/** Lets a panel step the preview from its own keys. */
export interface PreviewControl { step: (delta: number) => void }

export default function ReviewPreview({ eventFrame, trackId, start, end, caption, layers = REVIEW_LAYERS, onFrame, controlRef }: {
  eventFrame: number; trackId: number | null; start: number; end: number;
  /** Replaces the track caption (the rally review has no track). */
  caption?: string;
  layers?: Layers;
  /** Told the frame the preview shows, so a form can take it ("Start = preview frame"). */
  onFrame?: (frame: number) => void;
  controlRef?: Ref<PreviewControl>;
}) {
  const { lang, live, match } = useCourtside(useShallow((x) => ({ lang: x.lang, live: x.live, match: x.match })));
  const t = (k: string) => tr(lang, k);
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const last = Math.max(0, match.frameCount - 1);
  const [frame, setFrameRaw] = useState(eventFrame);
  const [playing, setPlaying] = useState(false);
  const setFrame = useCallback((f: number) => setFrameRaw(clamp(Math.round(f), 0, last)), [last]);
  const [overlay, setOverlay] = useState<{ key: unknown; index: OverlayIndex | null } | null>(null);
  useEffect(() => {
    if (!live) return;
    let on = true;
    loadOverlayFor(live, match.frameCount).then((index) => { if (on) setOverlay({ key: live, index }); });
    return () => { on = false; };
  }, [live, match.frameCount]);
  const index = overlay && overlay.key === live ? overlay.index : null;
  // "Play the interval" stops at its last frame: checked on each frame the video presents.
  const bounded = useRef<number | null>(null);
  const onVideoFrame = useCallback((f: number) => {
    const stop = bounded.current;
    if (stop != null && f >= stop) { bounded.current = null; setPlaying(false); setFrame(stop); return; }
    setFrame(f);
  }, [setFrame]);
  useFrameVideo(videoRef, { frame, playing, fps: match.fps, frameCount: match.frameCount, src: live?.sourceUrl ?? "", setFrame: onVideoFrame, setPlaying });
  const playInterval = () => {
    setPlaying(false);
    setFrame(start);
    bounded.current = end;
    requestAnimationFrame(() => setPlaying(true));
  };
  useEffect(() => { onFrame?.(frame); }, [frame, onFrame]);
  useImperativeHandle(controlRef, () => ({ step: (d: number) => { setPlaying(false); setFrameRaw((f) => clamp(f + d, 0, last)); } }), [last]);
  const focus = useMemo(() => ({ track: trackId, showTrackIds: true }), [trackId]);
  if (!live) return null;
  const ev = { frame, timeSec: frame / match.fps };
  const inside = frame >= start && frame <= end;

  return (
    <figure className={x.preview}>
      <div ref={stageRef} className={w.stage}>
        <video ref={videoRef} key={live.sourceUrl} className={w.video} src={live.sourceUrl} preload="auto" playsInline muted aria-label={t("previewVideo")} />
        {index && <Lens index={index} frame={frame} stageRef={stageRef} focus={focus} layersOverride={layers} />}
      </div>
      <div className={x.previewBar}>
        <button type="button" className={w.tBtn} onClick={() => { setPlaying(false); setFrame(frame - 1); }} aria-label={t("prevFrame")}><StepBack size={16} aria-hidden /></button>
        <button type="button" className={w.tBtn} onClick={() => (playing ? setPlaying(false) : playInterval())} aria-label={playing ? t("pause") : t("previewPlay")}>
          {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
        </button>
        <button type="button" className={w.tBtn} onClick={() => { setPlaying(false); setFrame(frame + 1); }} aria-label={t("nextFrame")}><StepForward size={16} aria-hidden /></button>
        <button type="button" className={w.tBtn} onClick={() => { setPlaying(false); setFrame(eventFrame); }} aria-label={t("previewToEvent")} title={t("previewToEvent")}><RotateCcw size={16} aria-hidden /></button>
        <span className={x.mono} aria-live="off">{formatEvidence(ev)}</span>
        <span className={x.previewTag} data-inside={inside}>{inside ? t("previewInside") : t("previewOutside")}</span>
      </div>
      <figcaption className={x.muted}>
        {caption ?? (trackId != null ? t("previewCaption").replace("{track}", String(trackId)) : t("corrNoTrack"))} {index ? "" : t("lensLoading")}
      </figcaption>
    </figure>
  );
}

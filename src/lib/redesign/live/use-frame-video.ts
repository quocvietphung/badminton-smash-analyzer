"use client";
// Keeps a <video> and a frame-based playhead in step, for any design version. While the video plays, each presented
// frame moves the playhead (requestVideoFrameCallback, with a requestAnimationFrame fallback); while it is paused, a
// playhead change seeks the video into the middle of that frame. Same technique as the Cutting Room Workbench.
import { useEffect, useRef, type RefObject } from "react";
import { frameAtTime, timeForFrame } from "./adapter";

export interface FrameVideoOptions {
  frame: number;
  playing: boolean;
  fps: number;
  frameCount: number;
  rate?: number;
  /** Changing the source re-runs every effect. */
  src: string;
  setFrame: (f: number) => void;
  setPlaying: (p: boolean) => void;
}

export function useFrameVideo(ref: RefObject<HTMLVideoElement | null>, o: FrameVideoOptions): void {
  const { frame, playing, fps, frameCount, rate = 1, src, setFrame, setPlaying } = o;
  const latest = useRef({ frame, playing });
  useEffect(() => { latest.current = { frame, playing }; });

  // A (re)mounted video has no metadata yet, so the paused seek below cannot run; seek once it has loaded.
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const onMeta = () => {
      const { frame: f, playing: p } = latest.current;
      if (!p && frameAtTime(v.currentTime, fps, frameCount) !== f) v.currentTime = timeForFrame(f, fps);
    };
    if (v.readyState >= 1) onMeta();
    v.addEventListener("loadedmetadata", onMeta);
    return () => v.removeEventListener("loadedmetadata", onMeta);
  }, [ref, fps, frameCount, src]);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (playing) v.play().catch(() => setPlaying(false));
    else v.pause();
  }, [ref, playing, setPlaying, src]);

  useEffect(() => { if (ref.current) ref.current.playbackRate = rate; }, [ref, rate, src]);

  useEffect(() => {
    const v = ref.current;
    if (!v || !playing) return;
    let handle = 0;
    let raf = 0;
    if (typeof v.requestVideoFrameCallback === "function") {
      const onFrame: VideoFrameRequestCallback = (_now, meta) => {
        setFrame(frameAtTime(meta.mediaTime, fps, frameCount));
        handle = v.requestVideoFrameCallback(onFrame);
      };
      handle = v.requestVideoFrameCallback(onFrame);
    } else {
      const tick = () => { setFrame(frameAtTime(v.currentTime, fps, frameCount)); raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    }
    return () => {
      if (handle && typeof v.cancelVideoFrameCallback === "function") v.cancelVideoFrameCallback(handle);
      cancelAnimationFrame(raf);
    };
  }, [ref, playing, fps, frameCount, setFrame, src]);

  useEffect(() => {
    const v = ref.current;
    if (!v || playing || v.readyState < 1) return;
    if (frameAtTime(v.currentTime, fps, frameCount) !== frame) v.currentTime = timeForFrame(frame, fps);
  }, [ref, frame, playing, fps, frameCount, src]);
}

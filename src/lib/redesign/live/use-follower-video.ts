"use client";
// Applies followerAction to a <video> on every playhead change: the side-by-side view's second video.
import { useEffect, useRef, type RefObject } from "react";
import { followerAction } from "./follower";

export function useFollowerVideo(ref: RefObject<HTMLVideoElement | null>, o: { frame: number; playing: boolean; fps: number; rate: number; src: string }): void {
  const { frame, playing, fps, rate, src } = o;
  const latest = useRef({ frame, playing, fps });
  useEffect(() => { latest.current = { frame, playing, fps }; });
  useEffect(() => {
    const v = ref.current;
    if (v) v.playbackRate = rate;
  }, [ref, rate, src]);
  useEffect(() => {
    const v = ref.current;
    if (!v || v.readyState < 1) return;
    const a = followerAction({ currentTime: v.currentTime, paused: v.paused }, { frame, playing, fps });
    if (a.kind === "none") return;
    if (a.kind !== "play" && a.kind !== "pause") { v.currentTime = a.time; return; }
    if (a.time != null) v.currentTime = a.time;
    if (a.kind === "play") v.play().catch(() => { /* the leader keeps the playhead; the follower stays put */ });
    else v.pause();
  }, [ref, frame, playing, fps, src]);
  // Once loaded, show the playhead's frame.
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    // Reads the playhead at load time (it may have moved while the video loaded), and plays along if it is playing.
    const onMeta = () => {
      const now = latest.current;
      const a = followerAction({ currentTime: v.currentTime, paused: v.paused }, now);
      if (a.kind === "none") return;
      if (a.time != null) v.currentTime = a.time;
      if (a.kind === "play") v.play().catch(() => { /* stays put */ });
      else if (a.kind === "pause") v.pause();
    };
    v.addEventListener("loadedmetadata", onMeta);
    return () => v.removeEventListener("loadedmetadata", onMeta);
  }, [ref, src]);
}

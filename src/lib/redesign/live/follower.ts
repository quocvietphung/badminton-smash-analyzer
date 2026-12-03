// A second <video> that follows the shared playhead (a side-by-side view), for any design version. The first video
// drives the playhead (use-frame-video.ts); the follower only plays along and is corrected when it drifts. The decision
// is pure, so it is tested; the hook applies it.
import { timeForFrame } from "./adapter.ts";

export type FollowerAction =
  | { kind: "none" }
  | { kind: "seek"; time: number }
  | { kind: "play"; time: number | null }
  | { kind: "pause"; time: number | null };

/**
 * What the follower must do to show `frame`. Playing: play, and seek only when it drifts more than `driftFrames` (a
 * seek on every frame would stutter). Paused: pause, and seek to the middle of the frame when it shows another one.
 */
export function followerAction(
  v: { currentTime: number; paused: boolean },
  target: { frame: number; playing: boolean; fps: number },
  driftFrames = 3,
): FollowerAction {
  const { frame, playing, fps } = target;
  if (!(fps > 0)) return { kind: "none" };
  const want = timeForFrame(frame, fps);
  const off = Math.abs(v.currentTime - want) * fps;
  if (playing) {
    const time = off > driftFrames ? want : null;
    if (v.paused) return { kind: "play", time };
    return time == null ? { kind: "none" } : { kind: "seek", time };
  }
  const time = off >= 0.5 ? want : null;
  if (!v.paused) return { kind: "pause", time };
  return time == null ? { kind: "none" } : { kind: "seek", time };
}

// Frame-region editing for a timeline strip: move one edge of a region, or the whole region, by a number of frames,
// inside the video. Pure: no DOM, so it runs under `node --test`.
//
// Adapted from wavesurfer.js, regions plugin, `SingleRegion._onUpdate` (BSD-3-Clause,
// https://github.com/katspaugh/wavesurfer.js/blob/main/src/plugins/regions.ts): a plain drag clamps the delta, not
// each edge, so the region keeps its length against the start or end of the media; a resize is applied only when the
// result keeps the minimum length and the edges in order. Changed for SmashLab: integer frames instead of seconds,
// inclusive frame ranges, and a pixel-to-frame helper for a zoomed window.

export interface FrameRegion { start: number; end: number }
export type RegionSide = "start" | "end" | "both";

/**
 * Moves an edge (or the whole region, "both") by `delta` frames inside [0, last]. An edge move that would put the
 * edges out of order or under `minFrames` frames apart (end − start) returns the region unchanged, as the original
 * rejects an invalid resize; a whole-region move clamps the delta so the region keeps its length.
 */
export function moveRegion(r: FrameRegion, side: RegionSide, delta: number, last: number, minFrames = 1): FrameRegion {
  const d = Math.round(delta);
  if (side === "both") {
    const clamped = Math.max(-r.start, Math.min(last - r.end, d));
    return { start: r.start + clamped, end: r.end + clamped };
  }
  const start = side === "start" ? Math.max(0, Math.min(last, r.start + d)) : r.start;
  const end = side === "end" ? Math.max(0, Math.min(last, r.end + d)) : r.end;
  if (end - start < minFrames) {
    // Snap the moving edge to the closest valid frame instead of refusing outright, so a fast drag still lands.
    return side === "start" ? { start: Math.max(0, r.end - minFrames), end: r.end } : { start: r.start, end: Math.min(last, r.start + minFrames) };
  }
  return { start, end };
}

/** The window a strip shows: the region with `padFrames` either side, inside the video. */
export function regionWindow(r: FrameRegion, padFrames: number, last: number): FrameRegion {
  return { start: Math.max(0, Math.min(r.start, r.end) - padFrames), end: Math.min(last, Math.max(r.start, r.end) + padFrames) };
}

/** Frames per pixel of a window drawn `width` pixels wide; used to turn a drag distance into frames. */
export function framesPerPixel(win: FrameRegion, width: number): number {
  return width > 0 ? (win.end - win.start + 1) / width : 0;
}

/** Position of a frame in a window as a share of its width (0..1); the frame's left edge. */
export function frameShare(frame: number, win: FrameRegion): number {
  const span = win.end - win.start + 1;
  return span > 0 ? Math.max(0, Math.min(1, (frame - win.start) / span)) : 0;
}

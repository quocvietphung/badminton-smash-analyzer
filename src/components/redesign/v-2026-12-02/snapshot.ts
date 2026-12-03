"use client";
// Saves the frame on screen as a PNG made in this browser: the video frame at full source resolution, the lens when it
// is on, and an evidence line (analysis, time, frame, which video). Nothing is uploaded; the file goes to the reader's
// downloads. The video comes through the same-origin proxy, so the canvas can be read.
import { containFit, type OverlayIndex } from "../../../lib/redesign/live/overlay";
import { drawLens, type LensPaint } from "./lens-draw";
import type { Layers } from "./store";

export interface SnapshotInput {
  video: HTMLVideoElement;
  index: OverlayIndex | null;
  /** The frame on screen; the lens and the stamp both show it. */
  frame: number;
  withLens: boolean;
  layers: Layers;
  paint: (fontPx: number) => LensPaint;
  stamp: string;
  fileName: string;
}

export async function saveSnapshot(o: SnapshotInput): Promise<boolean> {
  const vw = o.video.videoWidth, vh = o.video.videoHeight;
  if (!vw || !vh) return false;
  const fontPx = Math.max(12, Math.round(vw / 90));
  const band = Math.round(fontPx * 2.2);
  const c = document.createElement("canvas");
  c.width = vw;
  c.height = vh + band;
  const ctx = c.getContext("2d");
  if (!ctx) return false;
  try {
    ctx.drawImage(o.video, 0, 0, vw, vh);
    if (o.withLens && o.index?.width && o.index.height) {
      drawLens(ctx, o.index, o.frame, containFit(o.index.width, o.index.height, vw, vh), o.layers, o.paint(fontPx));
    }
    ctx.fillStyle = "#0e1116";
    ctx.fillRect(0, vh, vw, band);
    ctx.fillStyle = "#ffd400";
    ctx.fillRect(0, vh, Math.round(fontPx * 0.5), band);
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 ${fontPx}px ui-monospace, Menlo, Consolas, monospace`;
    ctx.fillText(o.stamp, fontPx, vh + band / 2 + fontPx * 0.35, vw - fontPx * 2);
    const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/png"));
    if (!blob) return false;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = o.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    // A tainted canvas (a video from another origin) or a failed encode: nothing is saved.
    return false;
  }
}

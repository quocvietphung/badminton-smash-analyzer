// The lens drawing is shared (src/lib/redesign/live/lens-draw.ts); Courtside keeps its snapshot naming here.
export { drawLens, type LensFocus, type LensLayers, type LensPaint } from "../../../lib/redesign/live/lens-draw.ts";

/** File name of a frame snapshot: job id prefix, frame, and whether the lens is in it. Safe on every file system. */
export function snapshotName(jobId: string, frame: number, withLens: boolean): string {
  const job = jobId.replace(/[^0-9a-z]/gi, "").slice(0, 8) || "analysis";
  return `courtside-${job}-f${Math.max(0, Math.round(frame))}${withLens ? "-lens" : ""}.png`;
}

/** The evidence line stamped on a snapshot: analysis name, time, frame, which video, and the image-space note. */
export function snapshotStamp(parts: { name: string; clock: string; frame: number; feedLabel: string; note: string }): string {
  const name = parts.name.length > 60 ? `${parts.name.slice(0, 57)}…` : parts.name;
  return `${name} · ${parts.clock} · f${parts.frame} · ${parts.feedLabel} · ${parts.note}`;
}

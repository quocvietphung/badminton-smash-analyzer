// Draws the lab's image-space lens (player boxes with a filled label header, dashed when uncertain or tentative, and
// the shuttle trail) on a 2D canvas context, mapped by `fit`. Shared by every design version: Courtside's live lens
// and frame snapshot, and the Cutting Room's Workbench. Idea from FiftyOne's looker overlays (Apache-2.0, idea only);
// own code. Moved here from src/components/redesign/v-2026-12-02/lens-draw.ts.
import { boxesAt, isUncertainBox, trailAt, type Fit, type OverlayIndex } from "./overlay.ts";
import type { PlayerId } from "../mock/types.ts";

/** Which lens layers to draw. */
export interface LensLayers {
  boxes: boolean;
  trail: boolean;
  /** Only boxes whose identity is uncertain or missing. */
  uncertainOnly: boolean;
  /** Tentative (unconfirmed) tracker boxes; hidden by default, as in the backend's annotated video. */
  tentative: boolean;
}

export interface LensPaint {
  player: (p: PlayerId) => string;
  unassigned: string;
  badgeInk: string;
  shuttle: string;
  /** Label text of a box: the player's short name or the unassigned word, plus " ?" when uncertain. */
  label: (p: PlayerId | null) => string;
  /** Pixel size of the label font; scaled up for a full-resolution snapshot. */
  fontPx: number;
}

/** Review options: emphasise one tracker id and show tracker ids in the labels. */
export interface LensFocus { track: number | null; showTrackIds: boolean }

export function drawLens(ctx: CanvasRenderingContext2D, index: OverlayIndex, frame: number, fit: Fit, layers: LensLayers, paint: LensPaint, focus?: LensFocus): void {
  const X = (x: number) => fit.dx + x * fit.scale;
  const Y = (y: number) => fit.dy + y * fit.scale;
  const k = paint.fontPx / 12;
  ctx.font = `600 ${paint.fontPx}px ui-sans-serif, system-ui, sans-serif`;
  if (layers.boxes) {
    for (const b of boxesAt(index, frame)) {
      const unsure = isUncertainBox(b);
      if (layers.uncertainOnly && !unsure) continue;
      if (!b.confirmed && !layers.tentative && b.trackId !== focus?.track) continue;
      const color = b.player ? paint.player(b.player) : paint.unassigned;
      const focused = focus?.track != null && b.trackId === focus.track;
      const dimmed = focus?.track != null && !focused;
      ctx.globalAlpha = dimmed ? 0.45 : 1;
      ctx.lineWidth = (focused ? 4 : 2) * k;
      ctx.strokeStyle = color;
      ctx.setLineDash(unsure || !b.confirmed ? [6 * k, 4 * k] : []);
      ctx.strokeRect(X(b.x1), Y(b.y1), (b.x2 - b.x1) * fit.scale, (b.y2 - b.y1) * fit.scale);
      ctx.setLineDash([]);
      const label = `${paint.label(b.player)}${unsure || !b.confirmed ? " ?" : ""}${focus?.showTrackIds ? ` · #${b.trackId}` : ""}`;
      const tw = ctx.measureText(label).width + 10 * k;
      const hh = 18 * k;
      const hx = X(b.x1), hy = Math.max(0, Y(b.y1) - hh);
      ctx.fillStyle = color;
      ctx.fillRect(hx, hy, tw, hh);
      ctx.fillStyle = paint.badgeInk;
      ctx.fillText(label, hx + 5 * k, hy + 13 * k);
      ctx.globalAlpha = 1;
    }
  }
  if (layers.trail) {
    const trail = trailAt(index, frame);
    for (let i = 0; i < trail.length; i++) {
      const p = trail[i];
      ctx.globalAlpha = 0.25 + 0.75 * ((i + 1) / trail.length);
      ctx.fillStyle = paint.shuttle;
      ctx.strokeStyle = "#000";
      ctx.lineWidth = k;
      ctx.beginPath();
      ctx.arc(X(p.x), Y(p.y), (i === trail.length - 1 ? 5 : 3) * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

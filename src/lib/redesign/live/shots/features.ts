// Features of a contact candidate for shot identification. Everything is read from the backend's own evidence of one
// analysis: the match document's contacts, the shuttle detections and player boxes (image space), and, when the court
// is calibrated, the hitter's foot position on the court plane. Pure: no fetch, no DOM, so it runs under `node --test`.
//
// A missing feature stays null; nothing is filled in, smoothed or borrowed from another contact. Shuttle values are
// image-space detections (pixels, frames), never speeds in km/h or m/s and never a racket-contact measurement. Sizes
// are given in hitter-box heights so they do not depend on the video resolution; speeds are box heights per second
// of video time.
import type { ContactRow } from "../contacts.ts";
import type { OverlayBox, OverlayIndex, ShuttlePoint } from "../overlay.ts";
import type { TracksFile } from "../adapter.ts";

/** Frames before and after a contact that the shuttle path is read from. */
export const WINDOW_BEFORE = 8;
export const WINDOW_AFTER = 15;
/** A shuttle detection this close to the candidate frame counts as the shuttle at the contact. */
export const CONTACT_SNAP = 2;
/** Frames either side within which a hitter's box or court position is taken (the backend's NEAREST_POSITION_FRAMES). */
export const NEAREST_FRAMES = 3;
/** The net lies across the middle of the court plane (backend trajectory_rules.NET_Y_M). */
export const NET_Y_M = 6.7;

export interface ShotFeatures {
  /** Turn of the image-space shuttle path at the contact, degrees, as the backend measured it for the candidate. */
  turnDeg: number | null;
  /** Mean image step per frame of the detected shuttle path before / after the contact, pixels per frame. */
  speedBeforePx: number | null;
  speedAfterPx: number | null;
  /** speedAfterPx / speedBeforePx. */
  speedRatio: number | null;
  /** Shuttle speed after the contact in hitter-box heights per second of video time. Image space, not m/s. */
  speedAfterRel: number | null;
  /** Downward image travel from the contact to the end of the window, hitter-box heights (negative = went up). */
  descentRel: number | null;
  /** Largest upward image travel after the contact, hitter-box heights (0 or more). */
  riseRel: number | null;
  /** Largest vertical spread of the path after the contact, hitter-box heights. */
  verticalSpanRel: number | null;
  /** Frames from the contact to the highest image point after it. */
  apexFrames: number | null;
  /** Net displacement over path length after the contact (1 = straight line). */
  straightness: number | null;
  /** Height of the shuttle at the contact above the hitter's foot line, in hitter-box heights (1 = top of the box). */
  contactHeightRel: number | null;
  /** Seconds of video time from this candidate to the next one in the same rally; not a measured flight time. */
  gapSec: number | null;
  /** Hitter's foot distance from the net on the court plane, metres. Needs a calibrated court. */
  hitterDepthM: number | null;
  /** The same for whoever stands at the next contact: where the shuttle was played to, as seen by that player. */
  nextHitterDepthM: number | null;
  /** Hitter's foot line as a share of the frame height (image space). */
  hitterFootYRel: number | null;
  /** Hitter box height in pixels (for display; sizes above are relative to it). */
  boxHeightPx: number | null;
  /** How many detections the windows held (not refined points). */
  detectionsBefore: number;
  detectionsAfter: number;
}

export const FEATURE_KEYS = [
  "turnDeg", "speedAfterRel", "speedRatio", "descentRel", "riseRel", "verticalSpanRel", "apexFrames", "straightness",
  "contactHeightRel", "gapSec", "hitterDepthM", "hitterFootYRel",
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];

export interface CourtFoot { xM: number; yM: number }

/** Court-plane foot positions by track id and frame, from player_tracks.json (calibrated analyses only). */
export function buildCourtFoot(tracks: TracksFile | null): (trackId: number, frame: number) => CourtFoot | null {
  const byTrack = new Map<number, Array<{ frame: number; xM: number; yM: number }>>();
  for (const t of tracks?.tracks ?? []) {
    const list: Array<{ frame: number; xM: number; yM: number }> = [];
    for (const o of t.observations ?? []) {
      const x = o.court_x_m, y = o.court_y_m;
      const f = (o as { frame?: number }).frame;
      if (typeof x === "number" && typeof y === "number" && Number.isFinite(x) && Number.isFinite(y) && typeof f === "number") list.push({ frame: f, xM: x, yM: y });
    }
    if (list.length) { list.sort((a, b) => a.frame - b.frame); byTrack.set(t.track_id, list); }
  }
  return (trackId, frame) => {
    const list = byTrack.get(trackId);
    if (!list) return null;
    let best: { frame: number; xM: number; yM: number } | null = null;
    for (const p of list) if (Math.abs(p.frame - frame) <= NEAREST_FRAMES && (!best || Math.abs(p.frame - frame) < Math.abs(best.frame - frame))) best = p;
    return best ? { xM: best.xM, yM: best.yM } : null;
  };
}

export interface ShotInput {
  contacts: readonly ContactRow[];
  overlay: Pick<OverlayIndex, "boxes" | "shuttle" | "height">;
  fps: number;
  courtFoot?: ((trackId: number, frame: number) => CourtFoot | null) | null;
}

const dist = (a: ShuttlePoint, b: ShuttlePoint) => Math.hypot(b.x - a.x, b.y - a.y);

/** Mean image step per frame along consecutive detections; null with fewer than two points or no elapsed frames. */
function pathSpeed(seq: readonly ShuttlePoint[]): { speed: number; length: number } | null {
  if (seq.length < 2) return null;
  let length = 0;
  for (let i = 1; i < seq.length; i++) length += dist(seq[i - 1], seq[i]);
  const frames = seq[seq.length - 1].frame - seq[0].frame;
  return frames > 0 ? { speed: length / frames, length } : null;
}

/** The hitter's box near the contact frame: the contact's tracker id first, else a confirmed box of its player. */
export function hitterBox(contact: ContactRow, boxesAt: (frame: number) => OverlayBox[]): OverlayBox | null {
  let best: { box: OverlayBox; d: number } | null = null;
  for (let d = 0; d <= NEAREST_FRAMES; d++) {
    for (const f of d === 0 ? [contact.frame] : [contact.frame - d, contact.frame + d]) {
      const list = boxesAt(f);
      const hit = contact.trackId != null ? list.find((b) => b.trackId === contact.trackId) : list.find((b) => b.player != null && b.player === contact.player && b.confirmed);
      if (hit && (!best || d < best.d)) best = { box: hit, d };
    }
    if (best) break;
  }
  return best?.box ?? null;
}

/** Features of every contact that is not rejected, by contact id. A person's rejection removes the contact. */
export function extractShotFeatures(input: ShotInput): Map<string, ShotFeatures> {
  const { overlay, fps } = input;
  const counted = input.contacts.filter((c) => c.status !== "rejected").sort((a, b) => a.frame - b.frame);
  const detections = overlay.shuttle.filter((p) => !p.refined);
  const boxesAt = (f: number) => overlay.boxes.get(f) ?? [];
  const out = new Map<string, ShotFeatures>();
  counted.forEach((c, i) => {
    const prev = i > 0 ? counted[i - 1] : null;
    const next = i + 1 < counted.length ? counted[i + 1] : null;
    const sameRally = next != null && (c.shot?.rallyId == null || next.shot?.rallyId == null || c.shot.rallyId === next.shot.rallyId);
    const lo = Math.max(c.frame - WINDOW_BEFORE, prev ? prev.frame + 1 : -Infinity);
    const hi = Math.min(c.frame + WINDOW_AFTER, next ? next.frame - 1 : Infinity);
    // The shuttle at the contact: the detection nearest the candidate frame, within CONTACT_SNAP.
    let p0: ShuttlePoint | null = null;
    for (const p of detections) if (Math.abs(p.frame - c.frame) <= CONTACT_SNAP && (!p0 || Math.abs(p.frame - c.frame) < Math.abs(p0.frame - c.frame))) p0 = p;
    const anchor = p0 ? p0.frame : c.frame;
    const before = detections.filter((p) => p.frame >= lo && p.frame < anchor);
    const after = detections.filter((p) => p.frame > anchor && p.frame <= hi);
    const seqBefore = p0 ? [...before, p0] : before;
    const seqAfter = p0 ? [p0, ...after] : after;
    const sb = pathSpeed(seqBefore);
    const sa = pathSpeed(seqAfter);
    const box = hitterBox(c, boxesAt);
    const boxH = box ? box.y2 - box.y1 : null;
    const usable = boxH != null && boxH > 0 && p0 != null;
    let descentRel: number | null = null, riseRel: number | null = null, verticalSpanRel: number | null = null, apexFrames: number | null = null;
    let straightness: number | null = null;
    if (usable && seqAfter.length >= 2) {
      const ys = seqAfter.map((p) => p.y);
      const last = seqAfter[seqAfter.length - 1];
      descentRel = (last.y - p0!.y) / boxH!;
      const minY = Math.min(...ys);
      riseRel = (p0!.y - minY) / boxH!;
      verticalSpanRel = (Math.max(...ys) - minY) / boxH!;
      apexFrames = seqAfter[ys.indexOf(minY)].frame - p0!.frame;
    }
    if (seqAfter.length >= 3 && sa && sa.length > 0) straightness = dist(seqAfter[0], seqAfter[seqAfter.length - 1]) / sa.length;
    const foot = box && input.courtFoot && c.trackId != null ? input.courtFoot(c.trackId, c.frame) : null;
    const nextFoot = next && input.courtFoot && next.trackId != null ? input.courtFoot(next.trackId, next.frame) : null;
    out.set(c.id, {
      turnDeg: c.evidence?.turnDeg ?? null,
      speedBeforePx: sb?.speed ?? null,
      speedAfterPx: sa?.speed ?? null,
      speedRatio: sb && sa && sb.speed > 0 ? sa.speed / sb.speed : null,
      speedAfterRel: sa && boxH != null && boxH > 0 && fps > 0 ? (sa.speed * fps) / boxH : null,
      descentRel, riseRel, verticalSpanRel, apexFrames, straightness,
      contactHeightRel: usable ? (box!.y2 - p0!.y) / boxH! : null,
      gapSec: next && sameRally && fps > 0 ? (next.frame - c.frame) / fps : null,
      hitterDepthM: foot ? Math.abs(foot.yM - NET_Y_M) : null,
      nextHitterDepthM: nextFoot ? Math.abs(nextFoot.yM - NET_Y_M) : null,
      hitterFootYRel: box && overlay.height && overlay.height > 0 ? box.y2 / overlay.height : null,
      boxHeightPx: boxH,
      detectionsBefore: seqBefore.length,
      detectionsAfter: seqAfter.length,
    });
  });
  return out;
}

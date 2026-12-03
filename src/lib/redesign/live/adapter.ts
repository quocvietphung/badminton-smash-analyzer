// Maps the evidence files of one completed local analysis (written by the Docker backend) to the redesign's view
// model, so a design can show a real analysis instead of mock data. Read-only: the files are never changed.
// A value the files do not contain stays null, and the UI shows it as Unavailable or Not evaluated. Nothing is
// filled in, smoothed or reassigned. Pure functions: no fetch, no DOM, so they run under `node --test`.
import type { Detection, Evidence, IdentityEvent, MockMatch, PlayerId, Rally, Stat } from "../mock/types.ts";

/** Doubles court template used by the backend's calibration, in metres. */
export const COURT_WIDTH_M = 6.1;
export const COURT_LENGTH_M = 13.4;
/** Bins of the shuttle image-motion lane. */
export const LIVE_MOTION_BINS = 240;

type Num = number | null | undefined;

export interface AnalysisFile {
  video?: { fps?: Num; frames_analysed?: Num; duration_s?: Num; width?: Num; height?: Num } | null;
  mode?: string | null;
  logical_identities?: Num;
  court?: { status?: string | null } | null;
  source?: { kind?: string | null; detail?: string | null } | null;
}
export interface RalliesFile {
  rallies?: Array<{ index: number; start_frame: number; end_frame: number; start_s: number; end_s: number; detected_shuttle_frames?: Num }> | null;
}
export interface EventsFile {
  events?: Array<{ frame: number; time_s: number; kind: string; identity?: string | null; confidence?: Num; track_id?: Num }> | null;
}
export interface TracksFile {
  tracks?: Array<{
    track_id: number;
    observations?: Array<{ frame: number; time_s: number; score?: Num; identity?: string | null; identity_confidence?: Num; court_x_m?: Num; court_y_m?: Num }> | null;
  }> | null;
}
export interface ShuttleFile {
  frames?: Array<{ frame: number; time_s: number; x: Num; y: Num; visible: boolean; refined?: boolean | null }> | null;
}

/** The five files a cutting-room view needs. Null means the file could not be read. */
export interface LiveFiles {
  analysis: AnalysisFile | null;
  rallies: RalliesFile | null;
  events: EventsFile | null;
  tracks: TracksFile | null;
  shuttle: ShuttleFile | null;
}

export const LIVE_FILE_NAMES: Record<keyof LiveFiles, string> = {
  analysis: "analysis.json",
  rallies: "rallies.json",
  events: "identity_events.json",
  tracks: "player_tracks.json",
  shuttle: "shuttle_trajectory.json",
};

export interface LiveInfo {
  fps: number;
  frameCount: number;
  durationSec: number;
  width: number | null;
  height: number | null;
  mode: string | null;
  /** Logical identities in the analysis (2 in singles, 4 in doubles). */
  identities: number;
  /** Was true while the panels showed Player 1 and 2 only. Every panel now shows Player 1 to 4; kept false. */
  partialPlayers: boolean;
  /** True when the court was calibrated, so court-plane positions exist. */
  courtPlane: boolean;
}

/** What the cutting room needs to open one local analysis. The URLs go through the studio's same-origin proxy. */
export interface LiveSource {
  jobId: string;
  name: string;
  annotatedUrl: string;
  sourceUrl: string;
  info: LiveInfo;
  /** Licence and attribution of a sample video (the backend lists them). Null for an upload: the user's own file. */
  credit: { licence: string; attribution: string } | null;
}

export type LiveResult =
  | { ok: true; match: MockMatch; info: LiveInfo }
  | { ok: false; reason: "missing_files"; missing: string[] }
  | { ok: false; reason: "missing_video" };

const isPlayer = (v: unknown): v is PlayerId => v === "P1" || v === "P2" || v === "P3" || v === "P4";
/** Player 1 and 2 in singles; Player 1 to 4 when the analysis has four logical identities. */
export const rosterFor = (identities: number): PlayerId[] => (identities >= 4 ? ["P1", "P2", "P3", "P4"] : ["P1", "P2"]);
const num = (v: Num): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const evidence = (timeSec: number, frame: number): Evidence => ({ timeSec, frame });

/** Backend event kinds (backend identity matcher) to the view's kinds. Unknown kinds stay visible as "other". */
export function mapEventKind(kind: string): IdentityEvent["kind"] {
  switch (kind) {
    case "identity_initialised": return "initialised";
    case "identity_lost": return "lost";
    case "identity_recovered": return "recovered";
    case "identity_uncertain": return "uncertain";
    case "identity_switch_suspected": return "swap_candidate";
    default: return "other";
  }
}

/** Rally candidates (heuristic, unvalidated). The backend reports no shots, so `shots` stays null. */
export function mapRallies(file: RalliesFile): Rally[] {
  return (file.rallies ?? []).map((r) => {
    const frames = Math.max(1, r.end_frame - r.start_frame + 1);
    const detected = num(r.detected_shuttle_frames);
    return {
      index: r.index,
      start: evidence(r.start_s, r.start_frame),
      end: evidence(r.end_s, r.end_frame),
      shots: null,
      winner: null,
      shuttleCoverage: detected == null ? 0 : Math.min(1, detected / frames),
    };
  });
}

/** Identity events of the roster's players, in file order. Events of any other identity are counted, not mapped. */
export function mapEvents(file: EventsFile, roster: readonly PlayerId[] = ["P1", "P2", "P3", "P4"]): { events: IdentityEvent[]; otherIdentities: number } {
  const events: IdentityEvent[] = [];
  let otherIdentities = 0;
  (file.events ?? []).forEach((e, i) => {
    if (!isPlayer(e.identity) || !roster.includes(e.identity)) { otherIdentities++; return; }
    const confidence = num(e.confidence);
    if (confidence == null) return;
    events.push({ id: `ie${i + 1}`, evidence: evidence(e.time_s, e.frame), player: e.identity, kind: mapEventKind(e.kind), confidence, trackId: num(e.track_id) });
  });
  return { events, otherIdentities };
}

/**
 * Court-plane positions of Player 1 to 4, normalised to the doubles template (0..1 across the width and
 * along the length). Only observations that the backend placed on the court plane are used; confidence is the
 * detector score. Sorted by frame.
 */
export function mapDetections(file: TracksFile, roster: readonly PlayerId[] = ["P1", "P2", "P3", "P4"]): Detection[] {
  const out: Detection[] = [];
  for (const track of file.tracks ?? []) {
    for (const o of track.observations ?? []) {
      const cx = num(o.court_x_m);
      const cy = num(o.court_y_m);
      const confidence = num(o.score) ?? num(o.identity_confidence);
      if (!isPlayer(o.identity) || !roster.includes(o.identity) || cx == null || cy == null || confidence == null) continue;
      out.push({ frame: o.frame, timeSec: o.time_s, player: o.identity, x: cx / COURT_WIDTH_M, y: cy / COURT_LENGTH_M, confidence });
    }
  }
  return out.sort((a, b) => a.frame - b.frame || (a.player < b.player ? -1 : a.player > b.player ? 1 : 0));
}

/** Share of analysed frames in which the identity has an observation. */
export function identityCoverage(file: TracksFile, player: PlayerId, frameCount: number): number {
  if (frameCount <= 0) return 0;
  const frames = new Set<number>();
  for (const track of file.tracks ?? []) for (const o of track.observations ?? []) if (o.identity === player) frames.add(o.frame);
  return Math.min(1, frames.size / frameCount);
}

export interface Step { frame: number; timeSec: number; px: number }

/**
 * Shuttle displacement between two consecutive detected frames, in source pixels per frame (image space).
 * Interpolated frames and gaps are skipped, so each step joins two real detections.
 */
export function shuttleSteps(file: ShuttleFile): Step[] {
  const det = (file.frames ?? [])
    .filter((f) => f.visible && !f.refined && num(f.x) != null && num(f.y) != null)
    .sort((a, b) => a.frame - b.frame);
  const out: Step[] = [];
  for (let i = 1; i < det.length; i++) {
    const a = det[i - 1];
    const b = det[i];
    if (b.frame - a.frame !== 1) continue;
    out.push({ frame: b.frame, timeSec: b.time_s, px: Math.hypot((b.x as number) - (a.x as number), (b.y as number) - (a.y as number)) });
  }
  return out;
}

/** The value at the given quantile (0..1) of the steps, or null without steps. */
export function stepQuantile(steps: Step[], q: number): number | null {
  if (steps.length === 0) return null;
  const sorted = steps.map((s) => s.px).sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))];
}

/** Largest step per time bin, as a fraction of `scalePx` (clamped to 1), for the lane and the small multiples. */
export function motionBins(steps: Step[], durationSec: number, scalePx: number, bins = LIVE_MOTION_BINS): number[] {
  const out = new Array<number>(bins).fill(0);
  if (durationSec <= 0 || scalePx <= 0) return out;
  for (const s of steps) {
    const i = Math.min(bins - 1, Math.max(0, Math.floor((s.timeSec / durationSec) * bins)));
    out[i] = Math.max(out[i], Math.min(1, s.px / scalePx));
  }
  return out;
}

/**
 * The step at the given quantile, as the real step it is (with its frame), not an interpolated value. Ties keep the
 * earliest frame. Used for the peak image motion: the 99th percentile ignores the few detection jumps (one wrong
 * detection makes one huge step) while staying a step the shuttle detections really show.
 */
export function quantileStep(steps: Step[], q: number): Step | null {
  if (steps.length === 0) return null;
  const sorted = [...steps].sort((a, b) => a.px - b.px || a.frame - b.frame);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)))];
}

export function peakStep(steps: Step[]): Step | null {
  let best: Step | null = null;
  for (const s of steps) if (!best || s.px > best.px) best = s;
  return best;
}

/** Frame index shown for a media time: the frame whose interval contains it. */
export function frameAtTime(timeSec: number, fps: number, frameCount: number): number {
  if (!(fps > 0) || frameCount <= 0) return 0;
  return Math.min(frameCount - 1, Math.max(0, Math.floor(timeSec * fps + 1e-6)));
}

/** Media time that lands inside a frame (its middle), for seeking the video to that frame. */
export function timeForFrame(frame: number, fps: number): number {
  return fps > 0 ? (Math.max(0, frame) + 0.5) / fps : 0;
}

const unavailable = (key: string, unit = "", player?: PlayerId): Stat => ({ key, value: null, unit, status: "unavailable", evidence: null, player });
const notEvaluated = (key: string, unit = ""): Stat => ({ key, value: null, unit, status: "not_evaluated", evidence: null });

/** Builds the view model of one local analysis, or says why it cannot be shown. */
export function buildLiveMatch(files: LiveFiles): LiveResult {
  const missing = (Object.keys(LIVE_FILE_NAMES) as (keyof LiveFiles)[]).filter((k) => files[k] == null).map((k) => LIVE_FILE_NAMES[k]);
  if (missing.length > 0) return { ok: false, reason: "missing_files", missing };
  const analysis = files.analysis as AnalysisFile;
  const fps = num(analysis.video?.fps);
  const frameCount = num(analysis.video?.frames_analysed);
  const durationSec = num(analysis.video?.duration_s);
  if (fps == null || fps <= 0 || frameCount == null || frameCount <= 0 || durationSec == null || durationSec <= 0) {
    return { ok: false, reason: "missing_video" };
  }
  const tracks = files.tracks as TracksFile;
  const identities = Math.max(2, Math.round(num(analysis.logical_identities) ?? 2));
  const courtPlane = analysis.court?.status === "calibrated";
  const roster = rosterFor(identities);
  const rallies = mapRallies(files.rallies as RalliesFile);
  const { events } = mapEvents(files.events as EventsFile, roster);
  const detections = courtPlane ? mapDetections(tracks, roster) : [];
  const steps = shuttleSteps(files.shuttle as ShuttleFile);
  const scale = stepQuantile(steps, 0.95);
  const peak = quantileStep(steps, 0.99);
  const largest = peakStep(steps);
  const shuttleDetected = (files.shuttle?.frames ?? []).filter((f) => f.visible && !f.refined).length;

  const stats: Stat[] = [
    { key: "rallies", value: rallies.length, unit: "", status: "estimate", evidence: rallies[0]?.start ?? null },
    notEvaluated("shots"),
    notEvaluated("longestRally", "shots"),
    peak
      ? {
        key: "peakImageMotion", value: Math.round(peak.px * fps), unit: "px/s", status: "estimate", evidence: evidence(peak.timeSec, peak.frame),
        basis: "p99_step",
        largest: largest ? { value: Math.round(largest.px * fps), evidence: evidence(largest.timeSec, largest.frame), steps: steps.length } : undefined,
      }
      : unavailable("peakImageMotion", "px/s"),
    unavailable("racketContact"),
    notEvaluated("shuttleSpeed"),
  ];
  const movement = Object.fromEntries(roster.map((p) => [p, {
    distanceM: unavailable("distance", "m", p),
    peakStep: unavailable("peakStep", "px/frame", p),
    coverage: identityCoverage(tracks, p, frameCount),
    sparkline: [] as number[],
  }])) as MockMatch["movement"];

  const match: MockMatch = {
    fps,
    durationSec,
    frameCount: Math.round(frameCount),
    players: Object.fromEntries(roster.map((p) => [p, { label: `Player ${p.slice(1)}` }])) as MockMatch["players"],
    roster,
    rallies,
    shots: [],
    detections,
    identityEvents: events,
    activityBins: motionBins(steps, durationSec, scale ?? 0),
    activityScalePxPerFrame: scale ?? undefined,
    stats,
    movement,
    calibration: { status: courtPlane ? "estimated" : "unavailable", corners: courtPlane ? 4 : 0, reprojectionErrorPx: null },
    coverage: {
      p1: movement.P1.coverage,
      p2: movement.P2.coverage,
      ...(movement.P3 ? { p3: movement.P3.coverage } : {}),
      ...(movement.P4 ? { p4: movement.P4.coverage } : {}),
      shuttle: Math.min(1, shuttleDetected / frameCount),
    },
  };
  const info: LiveInfo = {
    fps,
    frameCount: Math.round(frameCount),
    durationSec,
    width: num(analysis.video?.width),
    height: num(analysis.video?.height),
    mode: analysis.mode ?? null,
    identities,
    partialPlayers: false,
    courtPlane,
  };
  return { ok: true, match, info };
}

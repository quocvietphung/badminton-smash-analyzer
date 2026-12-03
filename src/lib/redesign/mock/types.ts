// Synthetic design-study data. Nothing here is an analysis result.
/** Logical identities. Singles uses Player 1 and 2; doubles adds Player 3 and 4. Never a person's name. */
export type PlayerId = "P1" | "P2" | "P3" | "P4";
export const PLAYER_IDS: readonly PlayerId[] = ["P1", "P2", "P3", "P4"];
/** Player 1 and 2 always exist; Player 3 and 4 only in doubles. */
export type PerPlayer<T> = Record<"P1" | "P2", T> & Partial<Record<"P3" | "P4", T>>;
export type StatStatus = "estimate" | "unavailable" | "not_evaluated";

export interface Evidence {
  /** Seconds from the start of the (mock) clip. */
  timeSec: number;
  /** Zero-based frame index at `MOCK_FPS`. */
  frame: number;
}

export interface Stat {
  key: string;
  /** `null` means the value is shown as Unavailable or Not evaluated. */
  value: number | null;
  unit: string;
  status: StatStatus;
  /** Representative moment (peak or first occurrence), or null when none exists. */
  evidence: Evidence | null;
  player?: PlayerId;
  /**
   * How a peak was chosen. "p99_step": the step at the 99th percentile of all steps between consecutive detections,
   * a real step with its own frame; the single largest step is often one wrong detection.
   */
  basis?: "p99_step";
  /** Set with `basis`: the single largest step, shown next to the robust value as context, never as the value. */
  largest?: { value: number; evidence: Evidence; steps: number };
}

export type ShotLabel = "unknown" | "net_shot_suggested" | "long_path_suggested" | "short_path_suggested";

export interface Shot {
  id: string;
  rally: number;
  indexInRally: number;
  player: PlayerId;
  evidence: Evidence;
  label: ShotLabel;
  /** Court-plane position, 0..1 across the width and 0..1 along the length (estimate). */
  at: { x: number; y: number };
  /** Image-space shuttle motion around the contact, in px/s. Not a physical speed. */
  imageMotionPxPerSec: number | null;
  /** Always false in the mock: nothing is confirmed by a person. */
  confirmed: boolean;
}

export interface Rally {
  index: number;
  start: Evidence;
  end: Evidence;
  /** Null when no shot detection exists (a local analysis reports shots as not evaluated). */
  shots: number | null;
  winner: PlayerId | null;
  /** Fraction of frames with a shuttle detection in this rally. */
  shuttleCoverage: number;
  /** Set for chapters read from the match document: who set the boundaries. Absent for rallies.json candidates. */
  origin?: "automatic" | "person";
  /** True when no shuttle share is known for this rally (a person's boundary); `shuttleCoverage` is then 0 and unused. */
  coverageUnknown?: boolean;
}

export interface Detection {
  frame: number;
  timeSec: number;
  player: PlayerId;
  /** Normalised court position (estimate). */
  x: number;
  y: number;
  confidence: number;
}

export interface IdentityEvent {
  id: string;
  evidence: Evidence;
  player: PlayerId;
  /** The mock uses the first three kinds; a local analysis also reports when an identity starts, is lost or returns. */
  kind: "uncertain" | "swap_candidate" | "resolved_manual" | "initialised" | "lost" | "recovered" | "other";
  confidence: number;
  /** Tracker id the event belongs to, when the analysis reports one. A real correction needs it. */
  trackId?: number | null;
}

export type SessionState = "queued" | "running" | "completed" | "failed";

export interface MockSession {
  id: string;
  name: string;
  state: SessionState;
  /** 0..1, only meaningful while running. */
  progress: number | null;
  createdLabel: string;
  durationSec: number | null;
  error: string | null;
}

export interface CoachMessage {
  id: string;
  role: "user" | "coach";
  text: Record<"en" | "vi" | "de", string>;
  citations: Evidence[];
}

export interface MockMatch {
  fps: number;
  durationSec: number;
  frameCount: number;
  players: PerPlayer<{ label: string }>;
  /** The identities in this match, in order. Unset in the mock and in singles: Player 1 and Player 2. */
  roster?: PlayerId[];
  rallies: Rally[];
  shots: Shot[];
  detections: Detection[];
  identityEvents: IdentityEvent[];
  /** Shuttle image-motion magnitude per time bin (px/frame), for the waveform timeline. */
  activityBins: number[];
  /**
   * Set for a local analysis: the bins are then fractions (0..1) of this many source pixels per frame (the 95th
   * percentile step). Unset in the mock, whose bins are already on that scale.
   */
  activityScalePxPerFrame?: number;
  stats: Stat[];
  movement: PerPlayer<{ distanceM: Stat; peakStep: Stat; coverage: number; sparkline: number[] }>;
  calibration: { status: "estimated" | "unavailable"; corners: number; reprojectionErrorPx: number | null };
  coverage: { p1: number; p2: number; p3?: number; p4?: number; shuttle: number };
}

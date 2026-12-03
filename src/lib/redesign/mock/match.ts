import type {
  Detection, Evidence, IdentityEvent, MockMatch, PlayerId, Rally, Shot, ShotLabel, Stat,
} from "./types.ts";

export const MOCK_FPS = 30;
export const MOCK_DURATION_SEC = 312;
export const MOCK_FRAME_COUNT = MOCK_DURATION_SEC * MOCK_FPS;
export const ACTIVITY_BINS = 624;

/** mulberry32: small deterministic PRNG so the mock is stable across renders and tests. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const evidenceAt = (timeSec: number): Evidence => ({
  timeSec: Math.round(timeSec * 1000) / 1000,
  frame: Math.round(timeSec * MOCK_FPS),
});

function build(): MockMatch {
  const rand = rng(20261130);
  const rallies: Rally[] = [];
  const shots: Shot[] = [];
  const detections: Detection[] = [];
  const RALLY_COUNT = 14;
  let cursor = 6;
  for (let r = 0; r < RALLY_COUNT; r++) {
    const count = 3 + Math.floor(rand() * 11);
    const start = cursor;
    let t = start + 0.8;
    const server: PlayerId = r % 2 === 0 ? "P1" : "P2";
    for (let s = 0; s < count; s++) {
      const player: PlayerId = (s % 2 === 0 ? server : server === "P1" ? "P2" : "P1");
      const side = player === "P1" ? 0.72 : 0.28;
      const x = 0.15 + rand() * 0.7;
      const y = Math.min(0.95, Math.max(0.05, side + (rand() - 0.5) * 0.3));
      const label: ShotLabel =
        rand() < 0.2 ? "net_shot_suggested" : rand() < 0.3 ? "long_path_suggested" : rand() < 0.2 ? "short_path_suggested" : "unknown";
      shots.push({
        id: `r${r + 1}s${s + 1}`,
        rally: r + 1,
        indexInRally: s + 1,
        player,
        evidence: evidenceAt(t),
        label,
        at: { x, y },
        imageMotionPxPerSec: rand() < 0.12 ? null : Math.round(380 + rand() * 1500),
        confirmed: false,
      });
      t += 0.55 + rand() * 0.9;
    }
    const end = t + 0.4;
    rallies.push({
      index: r + 1,
      start: evidenceAt(start),
      end: evidenceAt(end),
      shots: count,
      winner: rand() < 0.1 ? null : rand() < 0.5 ? "P1" : "P2",
      shuttleCoverage: Math.round((0.62 + rand() * 0.33) * 100) / 100,
    });
    cursor = end + 8 + rand() * 6;
  }
  // Player position samples: every 6th frame, with a slow wander plus a pull toward shots.
  const pos: Record<"P1" | "P2", { x: number; y: number }> = { P1: { x: 0.5, y: 0.72 }, P2: { x: 0.5, y: 0.28 } };
  for (let frame = 0; frame < MOCK_FRAME_COUNT; frame += 6) {
    for (const p of ["P1", "P2"] as const) {
      const home = p === "P1" ? 0.72 : 0.28;
      pos[p].x = Math.min(0.95, Math.max(0.05, pos[p].x + (rand() - 0.5) * 0.09 + (0.5 - pos[p].x) * 0.04));
      pos[p].y = Math.min(0.97, Math.max(0.03, pos[p].y + (rand() - 0.5) * 0.06 + (home - pos[p].y) * 0.05));
      detections.push({
        frame,
        timeSec: Math.round((frame / MOCK_FPS) * 1000) / 1000,
        player: p,
        x: Math.round(pos[p].x * 1000) / 1000,
        y: Math.round(pos[p].y * 1000) / 1000,
        confidence: Math.round((0.55 + rand() * 0.44) * 100) / 100,
      });
    }
  }
  const identityEvents: IdentityEvent[] = [
    { id: "i1", evidence: evidenceAt(41.2), player: "P2", kind: "uncertain", confidence: 0.46 },
    { id: "i2", evidence: evidenceAt(118.7), player: "P1", kind: "swap_candidate", confidence: 0.38 },
    { id: "i3", evidence: evidenceAt(119.4), player: "P1", kind: "resolved_manual", confidence: 1 },
    { id: "i4", evidence: evidenceAt(204.9), player: "P2", kind: "uncertain", confidence: 0.51 },
  ];
  // Activity bins: bursts around shots, quiet between rallies.
  const activityBins = new Array<number>(ACTIVITY_BINS).fill(0).map(() => rand() * 0.04);
  for (const sh of shots) {
    const bin = Math.round((sh.evidence.timeSec / MOCK_DURATION_SEC) * (ACTIVITY_BINS - 1));
    for (let d = -3; d <= 3; d++) {
      const i = bin + d;
      if (i >= 0 && i < ACTIVITY_BINS) activityBins[i] = Math.min(1, Math.max(activityBins[i], (1 - Math.abs(d) / 4) * (0.45 + rand() * 0.55)));
    }
  }
  const longest = rallies.reduce((a, b) => ((b.shots ?? 0) > (a.shots ?? 0) ? b : a));
  const motionShots = shots.filter((s) => s.imageMotionPxPerSec != null);
  const peak = motionShots.reduce((a, b) => ((b.imageMotionPxPerSec ?? 0) > (a.imageMotionPxPerSec ?? 0) ? b : a));
  const stats: Stat[] = [
    { key: "rallies", value: rallies.length, unit: "", status: "estimate", evidence: rallies[0].start },
    { key: "shots", value: shots.length, unit: "", status: "estimate", evidence: shots[0].evidence },
    { key: "longestRally", value: longest.shots, unit: "shots", status: "estimate", evidence: longest.start },
    { key: "peakImageMotion", value: peak.imageMotionPxPerSec, unit: "px/s", status: "estimate", evidence: peak.evidence },
    { key: "racketContact", value: null, unit: "", status: "unavailable", evidence: null },
    { key: "shuttleSpeed", value: null, unit: "", status: "not_evaluated", evidence: null },
  ];
  const sparkline = (seed: number) => {
    const r = rng(seed);
    return Array.from({ length: 24 }, (_, i) => Math.round((0.3 + 0.5 * Math.abs(Math.sin(i / 3 + seed)) + r() * 0.2) * 100) / 100);
  };
  const mv = (p: PlayerId, dist: number, step: number, seed: number) => ({
    distanceM: { key: "distance", value: dist, unit: "m (court-plane estimate)", status: "estimate" as const, evidence: evidenceAt(12 + seed), player: p },
    peakStep: { key: "peakStep", value: step, unit: "px/frame (image space)", status: "estimate" as const, evidence: evidenceAt(60 + seed * 3), player: p },
    coverage: p === "P1" ? 0.94 : 0.89,
    sparkline: sparkline(seed),
  });
  return {
    fps: MOCK_FPS,
    durationSec: MOCK_DURATION_SEC,
    frameCount: MOCK_FRAME_COUNT,
    players: { P1: { label: "Player 1" }, P2: { label: "Player 2" } },
    rallies,
    shots,
    detections,
    identityEvents,
    activityBins,
    stats,
    movement: { P1: mv("P1", 412.6, 31.4, 3), P2: mv("P2", 389.1, 28.9, 5) },
    calibration: { status: "estimated", corners: 4, reprojectionErrorPx: null },
    coverage: { p1: 0.94, p2: 0.89, shuttle: 0.78 },
  };
}

export const MOCK_MATCH: MockMatch = build();

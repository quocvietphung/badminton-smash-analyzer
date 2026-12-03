// Transparent rule baseline for shot identification, "smashlab-shot-rules/v1". Own code, no trained model, no data
// from anywhere else: the same features always give the same label. It goes beyond the backend's trajectory-rules
// (which read the shuttle path only): it also uses the shuttle height at the contact against the hitter's box, the gap
// to the next candidate, the hitter's foot line and, when the court is calibrated, where the hitter stands.
//
// Every label carries the features that decided it. A feature the evidence lacks contributes nothing and is listed as
// missing. The thresholds are starting values written by hand; they are unvalidated until they are evaluated against
// a person's own labels (see evaluate.ts). A label is an AI suggestion, never a racket-contact measurement.
import type { ShotFeatures } from "./features.ts";

export const RULES_VERSION = "smashlab-shot-rules/v1";
export const SHOT_CLASSES = ["smash", "clear", "drop", "drive", "net_shot", "lift"] as const;
export type ShotClass = (typeof SHOT_CLASSES)[number];

export type Membership =
  | { kind: "ramp"; lo: number; hi: number }
  | { kind: "ramp_down"; lo: number; hi: number }
  | { kind: "bump"; a: number; b: number; c: number; d: number };

type RuleFeature = Exclude<keyof ShotFeatures, "detectionsBefore" | "detectionsAfter" | "boxHeightPx" | "speedBeforePx" | "speedAfterPx" | "nextHitterDepthM">;

export interface Rule { feature: RuleFeature; membership: Membership; weight: number }

const up = (lo: number, hi: number): Membership => ({ kind: "ramp", lo, hi });
const down = (lo: number, hi: number): Membership => ({ kind: "ramp_down", lo, hi });
const bump = (a: number, b: number, c: number, d: number): Membership => ({ kind: "bump", a, b, c, d });

export const RULES: Record<ShotClass, Rule[]> = {
  smash: [
    { feature: "speedAfterRel", membership: up(3, 7), weight: 2 },
    { feature: "speedRatio", membership: up(1, 1.8), weight: 1 },
    { feature: "descentRel", membership: up(0.3, 1.2), weight: 2 },
    { feature: "contactHeightRel", membership: up(0.9, 1.2), weight: 1.5 },
    { feature: "straightness", membership: up(0.8, 0.95), weight: 1 },
    { feature: "gapSec", membership: down(0.5, 1), weight: 1 },
    { feature: "hitterDepthM", membership: up(2.5, 4.5), weight: 1 },
  ],
  clear: [
    { feature: "riseRel", membership: up(0.4, 1.2), weight: 2 },
    { feature: "apexFrames", membership: up(5, 12), weight: 1.5 },
    { feature: "gapSec", membership: up(0.9, 1.6), weight: 2 },
    { feature: "speedAfterRel", membership: down(4, 7), weight: 1 },
    { feature: "contactHeightRel", membership: up(0.8, 1.1), weight: 1 },
    { feature: "hitterDepthM", membership: up(3, 5), weight: 1 },
  ],
  drop: [
    { feature: "speedRatio", membership: down(0.5, 0.9), weight: 2.5 },
    { feature: "speedAfterRel", membership: bump(0.5, 1.5, 3, 5), weight: 1.5 },
    { feature: "descentRel", membership: up(0.2, 0.8), weight: 1.5 },
    { feature: "gapSec", membership: bump(0.4, 0.6, 1, 1.4), weight: 1 },
    { feature: "contactHeightRel", membership: up(0.7, 1.1), weight: 1 },
    { feature: "hitterDepthM", membership: up(2.5, 4.5), weight: 0.5 },
  ],
  drive: [
    { feature: "speedAfterRel", membership: up(3, 6), weight: 2 },
    { feature: "straightness", membership: up(0.8, 0.95), weight: 2 },
    { feature: "verticalSpanRel", membership: down(0.3, 1), weight: 1.5 },
    { feature: "riseRel", membership: down(0.2, 0.6), weight: 1 },
    { feature: "contactHeightRel", membership: bump(0.3, 0.5, 0.9, 1.1), weight: 1 },
    { feature: "gapSec", membership: down(0.4, 0.9), weight: 1 },
  ],
  net_shot: [
    { feature: "hitterDepthM", membership: down(1.5, 3.5), weight: 2 },
    { feature: "speedAfterRel", membership: down(0.8, 2.5), weight: 1.5 },
    { feature: "riseRel", membership: down(0.15, 0.5), weight: 1.5 },
    { feature: "contactHeightRel", membership: down(0.4, 0.8), weight: 1.5 },
    { feature: "gapSec", membership: down(0.5, 1), weight: 1 },
  ],
  lift: [
    { feature: "contactHeightRel", membership: down(0.4, 0.8), weight: 1.5 },
    { feature: "riseRel", membership: up(0.4, 1.2), weight: 2 },
    { feature: "apexFrames", membership: up(5, 12), weight: 1 },
    { feature: "gapSec", membership: up(0.8, 1.5), weight: 1 },
    { feature: "hitterDepthM", membership: down(2, 4), weight: 1 },
  ],
};

/** The rules need at least this many distinct features to name a class; below it the answer is "unknown". */
export const MIN_FEATURES = 3;
/** Best score minus second best must reach this, and the best score this, or the answer is "unknown". */
export const MIN_MARGIN = 0.08;
export const MIN_SCORE = 0.35;

const clip = (v: number) => Math.max(0, Math.min(1, v));

export function membership(value: number | null, m: Membership): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  if (m.kind === "ramp") return clip((value - m.lo) / (m.hi - m.lo));
  if (m.kind === "ramp_down") return clip((m.hi - value) / (m.hi - m.lo));
  if (value <= m.a || value >= m.d) return 0;
  if (value < m.b) return (value - m.a) / (m.b - m.a);
  return value <= m.c ? 1 : (m.d - value) / (m.d - m.c);
}

export interface RuleUse { feature: RuleFeature; value: number; membership: number; weight: number }
export interface ClassScore { label: ShotClass; /** 0..1 over the features present. */ score: number; /** Share of the class's rule weight that had a feature. */ coverage: number }

export type RuleAnswer =
  | { kind: "label"; label: ShotClass; /** Best score over the sum of the scores: a share, not a probability. */ confidence: number; margin: number; scores: ClassScore[]; used: RuleUse[]; missing: RuleFeature[] }
  | { kind: "unknown"; reason: "too_few_features" | "no_clear_winner"; scores: ClassScore[]; used: RuleUse[]; missing: RuleFeature[] };

export function scoreRules(f: ShotFeatures): { scores: ClassScore[]; usedBy: Record<ShotClass, RuleUse[]>; missing: RuleFeature[]; present: number } {
  const usedBy = {} as Record<ShotClass, RuleUse[]>;
  const scores: ClassScore[] = [];
  const seen = new Set<RuleFeature>();
  const all = new Set<RuleFeature>();
  for (const label of SHOT_CLASSES) {
    let sum = 0, weight = 0, total = 0;
    usedBy[label] = [];
    for (const r of RULES[label]) {
      all.add(r.feature);
      total += r.weight;
      const value = f[r.feature];
      const m = membership(value, r.membership);
      if (m == null || value == null) continue;
      seen.add(r.feature);
      sum += r.weight * m;
      weight += r.weight;
      usedBy[label].push({ feature: r.feature, value, membership: m, weight: r.weight });
    }
    scores.push({ label, score: weight > 0 ? sum / weight : 0, coverage: total > 0 ? weight / total : 0 });
  }
  return { scores, usedBy, missing: [...all].filter((k) => !seen.has(k)).sort(), present: seen.size };
}

/** The rule baseline's answer for one contact: a class with the features that decided it, or "unknown" with the reason. */
export function classifyByRules(f: ShotFeatures): RuleAnswer {
  const { scores, usedBy, missing, present } = scoreRules(f);
  const ranked = [...scores].sort((a, b) => b.score - a.score);
  const best = ranked[0], second = ranked[1];
  const used = usedBy[best.label];
  if (present < MIN_FEATURES) return { kind: "unknown", reason: "too_few_features", scores, used, missing };
  const margin = best.score - second.score;
  if (best.score < MIN_SCORE || margin < MIN_MARGIN) return { kind: "unknown", reason: "no_clear_winner", scores, used, missing };
  const total = scores.reduce((s, c) => s + c.score, 0);
  return { kind: "label", label: best.label, confidence: total > 0 ? best.score / total : 0, margin, scores, used, missing };
}

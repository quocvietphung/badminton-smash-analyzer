// A learned shot model trained only on the person's own shot labels: k nearest neighbours over standardised
// image-space features. Own code, no package, no third-party dataset, no downloaded weights. A missing feature is never
// filled in: two contacts are compared on the features both have (at least MIN_SHARED of them), and a feature that
// fewer than MIN_VALUES labelled contacts have is left out of the model.
import { FEATURE_KEYS, type FeatureKey, type ShotFeatures } from "./features.ts";
import { SHOT_CLASSES, type ShotClass } from "./rules.ts";

export const K = 5;
export const MIN_SHARED = 3;
export const MIN_VALUES = 3;

/** One labelled contact: the person's label and the features of that contact. */
export interface Example {
  /** Analysis (job) and contact the label belongs to, so a prediction can leave its own contact out. */
  key: string;
  jobId: string;
  frame: number;
  label: ShotClass;
  features: ShotFeatures;
}

export interface Standardiser { keys: FeatureKey[]; mean: Record<string, number>; std: Record<string, number>; dropped: FeatureKey[] }

export function fitStandardiser(examples: readonly Example[]): Standardiser {
  const keys: FeatureKey[] = [], dropped: FeatureKey[] = [];
  const mean: Record<string, number> = {}, std: Record<string, number> = {};
  for (const k of FEATURE_KEYS) {
    const v = examples.map((e) => e.features[k]).filter((x): x is number => typeof x === "number" && Number.isFinite(x));
    if (v.length < MIN_VALUES) { dropped.push(k); continue; }
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
    keys.push(k); mean[k] = m; std[k] = sd > 1e-9 ? sd : 1;
  }
  return { keys, mean, std, dropped };
}

type Vec = Array<number | null>;
const vector = (f: ShotFeatures, s: Standardiser): Vec => s.keys.map((k) => {
  const v = f[k];
  return typeof v === "number" && Number.isFinite(v) ? (v - s.mean[k]) / s.std[k] : null;
});

/** Root mean square difference over the features both vectors have; null with fewer than MIN_SHARED of them. */
function distance(a: Vec, b: Vec): { d: number; shared: number } | null {
  let sum = 0, shared = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i], y = b[i];
    if (x == null || y == null) continue;
    sum += (x - y) ** 2; shared++;
  }
  return shared >= MIN_SHARED ? { d: Math.sqrt(sum / shared), shared } : null;
}

export interface Neighbour { key: string; jobId: string; frame: number; label: ShotClass; distance: number; shared: number }

export type KnnAnswer =
  | { kind: "label"; label: ShotClass; /** Weight of the winning label over all neighbours: a share, not a probability. */ confidence: number; neighbours: Neighbour[]; trainedOn: number }
  | { kind: "none"; reason: "no_training" | "no_comparable_contact"; trainedOn: number };

export interface KnnModel { standardiser: Standardiser; examples: Example[]; vectors: Vec[]; predict: (f: ShotFeatures, leaveOut?: string) => KnnAnswer }

export function trainKnn(examples: readonly Example[]): KnnModel {
  const standardiser = fitStandardiser(examples);
  const vectors = examples.map((e) => vector(e.features, standardiser));
  const predict = (f: ShotFeatures, leaveOut?: string): KnnAnswer => {
    const q = vector(f, standardiser);
    const near: Neighbour[] = [];
    examples.forEach((e, i) => {
      if (leaveOut != null && e.key === leaveOut) return;
      const d = distance(q, vectors[i]);
      if (d) near.push({ key: e.key, jobId: e.jobId, frame: e.frame, label: e.label, distance: d.d, shared: d.shared });
    });
    const trainedOn = examples.filter((e) => e.key !== leaveOut).length;
    if (trainedOn === 0) return { kind: "none", reason: "no_training", trainedOn };
    if (near.length === 0) return { kind: "none", reason: "no_comparable_contact", trainedOn };
    near.sort((a, b) => a.distance - b.distance || a.frame - b.frame);
    const top = near.slice(0, K);
    const votes = new Map<ShotClass, number>();
    let total = 0;
    for (const n of top) { const w = 1 / (n.distance + 0.1); votes.set(n.label, (votes.get(n.label) ?? 0) + w); total += w; }
    // Ties go to the class order of the product (smash first), never to chance.
    const winner = SHOT_CLASSES.filter((c) => votes.has(c)).sort((a, b) => (votes.get(b) ?? 0) - (votes.get(a) ?? 0))[0];
    return { kind: "label", label: winner, confidence: (votes.get(winner) ?? 0) / total, neighbours: top, trainedOn };
  };
  return { standardiser, examples: [...examples], vectors, predict };
}

// Evaluation against the person's own labels: leave-one-out for the learned model, and the same labelled contacts
// for the rule baseline (which learns nothing). Accuracy per class and a confusion table, always with the number of
// labels. Below a minimum number of labels per class the class is "Not evaluated"; below a minimum overall there is no
// overall figure. These numbers describe agreement with this person's labels on this computer, nothing more.
import { trainKnn, type Example, type KnnAnswer } from "./knn.ts";
import { classifyByRules, SHOT_CLASSES, type ShotClass } from "./rules.ts";

export const MIN_PER_CLASS = 5;
export const MIN_OVERALL = 20;
/** The learned model is offered once this many labels exist, across at least MIN_CLASSES classes. */
export const MIN_TRAIN = 10;
export const MIN_CLASSES = 2;

export type Predicted = ShotClass | "none";

export interface ClassResult {
  label: ShotClass;
  /** Labels the person set for this class. */
  n: number;
  correct: number;
  /** Null when the class has fewer than MIN_PER_CLASS labels: Not evaluated. */
  accuracy: number | null;
}

export interface Evaluation {
  /** Labelled contacts used (the person's six-class labels; "unknown" labels are left out). */
  n: number;
  perClass: ClassResult[];
  /** Overall agreement; null (Not evaluated) below MIN_OVERALL labels or without two classes that reach MIN_PER_CLASS. */
  accuracy: number | null;
  correct: number;
  /** Predictions that said "unknown" or had nothing to compare with; counted as not agreeing. */
  abstained: number;
  /** confusion[actual][predicted]: how many of the person's labels of one class got each answer. */
  confusion: Record<ShotClass, Record<Predicted, number>>;
  evaluated: boolean;
}

export function countByClass(examples: readonly Pick<Example, "label">[]): Record<ShotClass, number> {
  const out = Object.fromEntries(SHOT_CLASSES.map((c) => [c, 0])) as Record<ShotClass, number>;
  for (const e of examples) out[e.label]++;
  return out;
}

/** True when enough labels exist to train the learned model. */
export function canTrain(examples: readonly Pick<Example, "label">[]): boolean {
  const counts = countByClass(examples);
  return examples.length >= MIN_TRAIN && SHOT_CLASSES.filter((c) => counts[c] > 0).length >= MIN_CLASSES;
}

function summarise(examples: readonly Example[], answers: Predicted[]): Evaluation {
  const confusion = Object.fromEntries(SHOT_CLASSES.map((a) => [a, Object.fromEntries([...SHOT_CLASSES, "none"].map((p) => [p, 0]))])) as Record<ShotClass, Record<Predicted, number>>;
  const correctBy = Object.fromEntries(SHOT_CLASSES.map((c) => [c, 0])) as Record<ShotClass, number>;
  let correct = 0, abstained = 0;
  examples.forEach((e, i) => {
    const p = answers[i];
    confusion[e.label][p]++;
    if (p === "none") abstained++;
    if (p === e.label) { correct++; correctBy[e.label]++; }
  });
  const counts = countByClass(examples);
  const perClass = SHOT_CLASSES.map((label): ClassResult => ({
    label, n: counts[label], correct: correctBy[label], accuracy: counts[label] >= MIN_PER_CLASS ? correctBy[label] / counts[label] : null,
  }));
  const strong = perClass.filter((c) => c.n >= MIN_PER_CLASS).length;
  const evaluated = examples.length >= MIN_OVERALL && strong >= MIN_CLASSES;
  return { n: examples.length, perClass, accuracy: evaluated ? correct / examples.length : null, correct, abstained, confusion, evaluated };
}

/** Leave-one-out for the learned model: each label is predicted from all the others, then compared with the person's. */
export function evaluateLearned(examples: readonly Example[]): Evaluation {
  const model = trainKnn(examples);
  // The standardiser of the full set sees the left-out contact's values, never its label; the neighbours do not include it.
  const answers = examples.map((e): Predicted => { const a: KnnAnswer = model.predict(e.features, e.key); return a.kind === "label" ? a.label : "none"; });
  return summarise(examples, answers);
}

/** The rule baseline on the same labelled contacts. */
export function evaluateRules(examples: readonly Example[]): Evaluation {
  return summarise(examples, examples.map((e): Predicted => { const a = classifyByRules(e.features); return a.kind === "label" ? a.label : "none"; }));
}

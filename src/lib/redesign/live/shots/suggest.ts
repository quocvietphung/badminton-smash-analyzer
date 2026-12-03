// The AI shot suggestion of one contact: the learned model when it exists (and has not been outperformed by the rules
// on the person's own labels), otherwise the rule baseline. Every suggestion names its source, its confidence, the
// features that decided it and what it was evaluated against. It is an "AI suggestion, unvalidated": it becomes ground
// truth only when the person accepts it, which saves a shot_label correction exactly as the studio does.
import type { ContactRow } from "../contacts.ts";
import type { CorrectionEntry } from "../corrections.ts";
import { canTrain, evaluateLearned, evaluateRules, type Evaluation } from "./evaluate.ts";
import { extractShotFeatures, type ShotFeatures, type ShotInput } from "./features.ts";
import { trainKnn, type Example, type KnnAnswer, type KnnModel } from "./knn.ts";
import { classifyByRules, SHOT_CLASSES, type RuleAnswer, type ShotClass } from "./rules.ts";

export type SuggestionSource = "rules" | "learned";

/** What a suggestion was evaluated against: the person's labels, on this computer. Null accuracy = Not evaluated. */
export interface EvaluationNote { n: number; accuracy: number | null; evaluated: boolean }

export interface Suggestion {
  contactId: string;
  frame: number;
  /** Null when neither source names a class ("unknown"): nothing is suggested. */
  label: ShotClass | null;
  source: SuggestionSource | null;
  confidence: number | null;
  rules: RuleAnswer;
  learned: KnnAnswer | null;
  /** The other source's label when it differs. */
  alternative: { source: SuggestionSource; label: ShotClass } | null;
  evaluation: EvaluationNote | null;
}

export interface Suggester {
  examples: Example[];
  learnedAvailable: boolean;
  rulesEvaluation: Evaluation;
  learnedEvaluation: Evaluation | null;
  /** Which source leads when both answer. */
  preferred: SuggestionSource;
  suggest: (contactId: string, frame: number, features: ShotFeatures, leaveOut?: string) => Suggestion;
}

const note = (e: Evaluation): EvaluationNote => ({ n: e.n, accuracy: e.accuracy, evaluated: e.evaluated });

export function buildSuggester(examples: readonly Example[]): Suggester {
  const learnedAvailable = canTrain(examples);
  const model: KnnModel | null = learnedAvailable ? trainKnn(examples) : null;
  const rulesEvaluation = evaluateRules(examples);
  const learnedEvaluation = learnedAvailable ? evaluateLearned(examples) : null;
  // The learned model leads, unless both are evaluated and the rules agree with the person's labels more often.
  const rulesAhead = learnedEvaluation != null && rulesEvaluation.accuracy != null && learnedEvaluation.accuracy != null && rulesEvaluation.accuracy > learnedEvaluation.accuracy;
  const preferred: SuggestionSource = learnedAvailable && !rulesAhead ? "learned" : "rules";
  return {
    examples: [...examples], learnedAvailable, rulesEvaluation, learnedEvaluation, preferred,
    suggest(contactId, frame, features, leaveOut) {
      const rules = classifyByRules(features);
      const learned = model ? model.predict(features, leaveOut) : null;
      const rl: ShotClass | null = rules.kind === "label" ? rules.label : null;
      const ll: ShotClass | null = learned?.kind === "label" ? learned.label : null;
      let source: SuggestionSource | null = null;
      if (preferred === "learned" && ll) source = "learned";
      else if (rl) source = "rules";
      else if (ll) source = "learned";
      const label = source === "learned" ? ll : source === "rules" ? rl : null;
      const other = source === "learned" ? rl : source === "rules" ? ll : null;
      const confidence = source === "learned" && learned?.kind === "label" ? learned.confidence : source === "rules" && rules.kind === "label" ? rules.confidence : null;
      const ev = source === "learned" ? (learnedEvaluation ? note(learnedEvaluation) : null) : source === "rules" ? note(rulesEvaluation) : null;
      return {
        contactId, frame, label, source, confidence, rules, learned,
        alternative: other && other !== label && source ? { source: source === "learned" ? "rules" : "learned", label: other } : null,
        evaluation: ev,
      };
    },
  };
}

/**
 * The person's shot labels of one analysis, from its corrections: each `shot_label` entry goes to the nearest contact
 * (not rejected) within the backend's matching window; a later entry for the same contact replaces an earlier one.
 * "unknown" is not a class to learn and is left out. Returns contact id -> label.
 */
export function labelsFromCorrections(entries: readonly CorrectionEntry[], contacts: readonly ContactRow[], window: number): Map<string, ShotClass> {
  const out = new Map<string, ShotClass>();
  const live = contacts.filter((c) => c.status !== "rejected");
  for (const e of entries) {
    if (e.type !== "shot_label" || typeof e.frame !== "number" || typeof e.shot_type !== "string") continue;
    let best: ContactRow | null = null;
    for (const c of live) {
      const d = Math.abs(c.frame - e.frame);
      if (d <= window && (!best || d < Math.abs(best.frame - e.frame))) best = c;
    }
    if (!best) continue;
    if ((SHOT_CLASSES as readonly string[]).includes(e.shot_type)) out.set(best.id, e.shot_type as ShotClass);
    else out.delete(best.id); // a later "unknown" takes the label back
  }
  return out;
}

/** Labelled examples of one analysis: the person's labels joined with the features of those contacts. */
export function examplesOfAnalysis(jobId: string, input: ShotInput, entries: readonly CorrectionEntry[], window: number): Example[] {
  const features = extractShotFeatures(input);
  const labels = labelsFromCorrections(entries, input.contacts, window);
  const out: Example[] = [];
  for (const c of input.contacts) {
    const label = labels.get(c.id), f = features.get(c.id);
    if (label && f) out.push({ key: `${jobId}:${c.id}`, jobId, frame: c.frame, label, features: f });
  }
  return out;
}

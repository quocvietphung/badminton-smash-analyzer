"use client";
// Evaluation of the shot suggestions against the person's own labels on this computer: the number of labels, agreement
// per class and overall for the rules and for the learned model (leave one out), and a confusion table. A class with
// fewer than MIN_PER_CLASS labels, and an overall figure below MIN_OVERALL labels, are "Not evaluated".
import type { Lang } from "../../format";
import type { SuggestionsState } from "./use-shot-suggestions";
import type { Evaluation } from "./evaluate";
import { MIN_PER_CLASS, MIN_TRAIN } from "./evaluate";
import { SHOT_CLASSES } from "./rules";
import { percent, shotClassName, shotText } from "./copy";

export interface EvaluationClasses { box?: string; text?: string; table?: string; mono?: string; details?: string }

export default function EvaluationView({ state, lang, classes = {} }: { state: SuggestionsState; lang: Lang; classes?: EvaluationClasses }) {
  const t = (k: string, v?: Record<string, string | number>) => shotText(lang, k, v);
  if (state.kind !== "ready") return null;
  const { suggester } = state;
  const rules = suggester.rulesEvaluation;
  const learned = suggester.learnedEvaluation;
  const shown: Evaluation = learned ?? rules;
  const acc = (e: Evaluation | null) => (e == null ? "—" : e.accuracy == null ? t("shotNotEvaluatedShort") : `${percent(e.accuracy)} (${e.correct}/${e.n})`);
  const cls = (e: Evaluation | null, c: string) => {
    const r = e?.perClass.find((x) => x.label === c);
    return !r ? "—" : r.accuracy == null ? t("shotNotEvaluatedShort") : `${percent(r.accuracy)} (${r.correct}/${r.n})`;
  };
  return (
    <details className={classes.details}>
      <summary>{t("shotEvalTitle")} · {rules.n}</summary>
      <div className={classes.box}>
        <p className={classes.text}>{t("shotEvalLead")}</p>
        {rules.n === 0 ? <p className={classes.text}>{t("shotEvalNone")}</p> : (
          <>
            <p className={classes.text}>{t("shotEvalRules", { pct: acc(rules), n: rules.n })}</p>
            <p className={classes.text}>{learned ? t("shotEvalLearned", { pct: acc(learned), n: learned.n }) : t("shotLearnedNone", { min: MIN_TRAIN, n: rules.n })}</p>
            <p className={classes.text}>{t("shotNotEvaluated", { n: rules.n, min: MIN_PER_CLASS })}</p>
            <div style={{ overflowX: "auto" }}>
              <table className={classes.table}>
                <caption>{t("shotEvalTitle")}</caption>
                <thead><tr><th scope="col">{t("shotColClass")}</th><th scope="col">{t("shotColLabels")}</th><th scope="col">{t("shotColRules")}</th><th scope="col">{t("shotColLearned")}</th></tr></thead>
                <tbody>
                  {SHOT_CLASSES.map((c) => (
                    <tr key={c}><th scope="row">{shotClassName(lang, c)}</th><td className={classes.mono}>{rules.perClass.find((x) => x.label === c)?.n ?? 0}</td><td className={classes.mono}>{cls(rules, c)}</td><td className={classes.mono}>{learned ? cls(learned, c) : "—"}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className={classes.table}>
                <caption>{t("shotEvalConfusion")} · {learned ? t("shotColLearned") : t("shotColRules")}</caption>
                <thead><tr><th scope="col">{t("shotColClass")}</th>{SHOT_CLASSES.map((c) => <th key={c} scope="col">{shotClassName(lang, c)}</th>)}<th scope="col">{t("shotNoAnswer")}</th></tr></thead>
                <tbody>
                  {SHOT_CLASSES.map((a) => (
                    <tr key={a}><th scope="row">{shotClassName(lang, a)}</th>{[...SHOT_CLASSES, "none" as const].map((p) => <td key={p} className={classes.mono}>{shown.confusion[a][p]}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            {shown.abstained > 0 && <p className={classes.text}>{t("shotAbstained", { n: shown.abstained })}</p>}
          </>
        )}
      </div>
    </details>
  );
}

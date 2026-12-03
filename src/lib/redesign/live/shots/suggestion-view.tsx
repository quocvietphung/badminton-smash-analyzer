"use client";
// The AI shot suggestion beside a contact, for any design version: the label, its confidence, why, whether it comes
// from the rules or the learned model, and what it was evaluated against. Accepting it is the caller's `onAccept`, which
// saves a shot_label correction exactly as the studio does, so the person's decision becomes the ground truth.
import type { Lang } from "../../format";
import type { SuggestionsState } from "./use-shot-suggestions";
import { MIN_PER_CLASS, MIN_TRAIN } from "./evaluate";
import { percent, shotClassName, shotText } from "./copy";
import type { Suggestion } from "./suggest";
import type { ShotClass } from "./rules";

export interface SuggestionClasses { box?: string; chip?: string; head?: string; label?: string; text?: string; button?: string; list?: string; details?: string; mono?: string }

const reasonKey = (s: Suggestion): string => {
  if (s.rules.kind === "unknown" && s.rules.reason === "too_few_features") return "shotWhyFew";
  if (s.learned && s.learned.kind === "none") return "shotWhyNoNeighbour";
  return "shotWhyTie";
};

export default function ShotSuggestion({ state, contactId, lang, personLabel, onAccept, disabled, classes = {} }: {
  state: SuggestionsState; contactId: string; lang: Lang;
  /** The label a person already set for this contact, if any. */
  personLabel: string | null;
  onAccept: (label: ShotClass) => void; disabled?: boolean; classes?: SuggestionClasses;
}) {
  const t = (k: string, v?: Record<string, string | number>) => shotText(lang, k, v);
  if (state.kind === "loading") return <p className={classes.text} role="status" style={{ margin: 0 }}>{t("shotLoading")}</p>;
  if (state.kind === "unavailable") return <p className={classes.text} style={{ margin: 0 }}>{t("shotUnavailable")}</p>;
  const sug = state.suggestionFor(contactId);
  if (!sug) return <p className={classes.text} style={{ margin: 0 }}>{t("shotUnavailable")}</p>;
  const ev = sug.evaluation;
  const evaluated = ev != null && ev.evaluated && ev.accuracy != null;
  const rules = sug.rules;
  const f = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(2));
  const sourceKey = sug.source === "learned" ? "shotSourceLearned" : "shotSourceRules";
  return (
    <section className={classes.box} aria-label={t("shotHeading")} data-source={sug.source ?? "none"}>
      <p className={classes.head} style={{ margin: 0, display: "flex", flexWrap: "wrap", gap: "4px 10px", alignItems: "baseline" }}>
        <strong>{t("shotHeading")}</strong>
        <span className={classes.chip}>{t(evaluated ? "shotAiShort" : "shotAi")}</span>
      </p>
      {sug.label ? (
        <>
          <p className={classes.label} style={{ margin: 0 }}>
            <strong>{shotClassName(lang, sug.label)}</strong> · {t(sourceKey)}
            {sug.confidence != null && <> · {t("shotConfidence", { pct: percent(sug.confidence) })}</>}
          </p>
          <p className={classes.text} style={{ margin: 0 }}>
            {evaluated && ev
              ? t("shotEvaluated", { n: ev.n, pct: percent(ev.accuracy!) })
              : t("shotNotEvaluated", { n: ev?.n ?? 0, min: MIN_PER_CLASS })}
          </p>
          {sug.alternative && <p className={classes.text} style={{ margin: 0 }}>{t("shotAlt", { label: shotClassName(lang, sug.alternative.label), source: t(`shotSourceShort_${sug.alternative.source}`) })}</p>}
          {personLabel ? (
            <p className={classes.text} style={{ margin: 0 }}>{t("shotLabelled", { label: shotClassName(lang, personLabel), sugg: shotClassName(lang, sug.label) })}</p>
          ) : (
            <p style={{ margin: 0 }}><button type="button" className={classes.button} disabled={disabled} onClick={() => onAccept(sug.label!)}>{t("shotAccept", { label: shotClassName(lang, sug.label) })}</button></p>
          )}
        </>
      ) : (
        <p className={classes.text} style={{ margin: 0 }}>{t("shotNone", { reason: t(reasonKey(sug)) })}</p>
      )}
      <details className={classes.details}>
        <summary>{t("shotWhy")}</summary>
        {sug.source === "learned" && sug.learned?.kind === "label" ? (
          <>
            <p className={classes.text}>{t("shotNeighbours")}</p>
            <ul className={classes.list}>
              {sug.learned.neighbours.map((n) => <li key={n.key}>{t("shotNeighbour", { job: n.jobId.slice(0, 8), frame: n.frame, label: shotClassName(lang, n.label), d: n.distance.toFixed(2) })}</li>)}
            </ul>
          </>
        ) : (
          <>
            <p className={classes.text}>{t("shotFeatures")}{sug.label ? `: ${shotClassName(lang, sug.label)}` : ""}</p>
            <ul className={classes.list}>
              {rules.used.map((u) => <li key={u.feature}>{t(`f_${u.feature}`)}: <span className={classes.mono}>{f(u.value)}</span> ({percent(u.membership)})</li>)}
            </ul>
          </>
        )}
        {rules.missing.length > 0 && <p className={classes.text}>{t("shotMissing", { list: rules.missing.map((k) => t(`f_${k}`)).join("; ") })}</p>}
        <p className={classes.text}>{t("shotRules")}: {rules.scores.map((c) => `${shotClassName(lang, c.label)} ${c.score.toFixed(2)}`).join(" · ")}</p>
        <p className={classes.text}>{state.suggester.learnedAvailable ? t("shotCorpus", { n: state.suggester.examples.length, jobs: state.corpus.labelledJobs }) : t("shotCorpusNeed", { min: MIN_TRAIN, n: state.suggester.examples.length })}</p>
      </details>
      <p className={classes.text} style={{ margin: 0 }}>{t("shotNote")}</p>
    </section>
  );
}

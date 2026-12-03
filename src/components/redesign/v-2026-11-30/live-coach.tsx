"use client";

import { useEffect, useState } from "react";
import { SUGGESTIONS } from "../../../lib/redesign/live/coach";
import { coachText, useLiveCoach } from "../../../lib/redesign/live/use-live-coach";
import { useAlmanac } from "./store";
import { tr } from "./copy";
import s from "./shell.module.css";
import c from "./coach.module.css";

/**
 * The studio's AI Coach for the open real analysis, set as a printed exchange in the Almanac's paper style. Logic and
 * request body are the shared hook's: derived values only, Unavailable when no coach is configured, and a number
 * check under each answer.
 */
export default function AlmanacLiveCoach({ jobId }: { jobId: string }) {
  const lang = useAlmanac((x) => x.lang);
  const t = (k: string) => tr(lang, k);
  // A question prepared on Errata ("Ask the Coach") arrives in the field, editable, and is never sent by itself.
  const [draft, setDraft] = useState(() => useAlmanac.getState().askDraft ?? "");
  const [prepared] = useState(() => useAlmanac.getState().askDraft != null);
  useEffect(() => { useAlmanac.getState().setAskDraft(null); }, []);
  const coach = useLiveCoach(jobId, lang, "almanac");
  const ask = (q: string) => { if (coach.ask(q)) setDraft(""); };
  const model = coach.availability.kind === "ready" ? coach.availability.model : null;

  return (
    <>
      <p className={s.mono}>{coach.unavailable ? `${t("unavailable")}.` : model ?? t("loading")}</p>
      <div aria-live="polite">
        {coach.unavailable && <p className={c.warn}>{t("coachUnavailable")}</p>}
        {coach.contextState === "loading" && <p className={s.note}>{t("coachContextLoading")}</p>}
        {coach.contextState === "error" && <p className={c.warn}>{t("coachContextError")}</p>}
      </div>
      {coach.context && (
        <details className={c.sent}>
          <summary>{t("coachSent").replace("{kb}", (new TextEncoder().encode(JSON.stringify(coach.context)).length / 1024).toFixed(1))}</summary>
          <p className={s.note}>{t("coachSentDetail")}</p>
        </details>
      )}
      <ol className={c.thread} aria-label={t("coachTitle")}>
        {coach.messages.map((m, i) => {
          const check = coach.checkOf(m, i);
          return (
            <li key={m.id} className={c.msg} data-role={m.role === "user" ? "user" : "coach"}>
              <span className={c.who}>{m.role === "user" ? `▸ ${t("coachYou")}` : "◂ Coach"}</span>
              <p className={c.pre}>{coachText(m) || "…"}</p>
              {check && check.status !== "empty" && (
                <p className={s.mono}>
                  {check.status === "ok" ? "✓ " : "! "}
                  {t("coachNumbersChecked").replace("{m}", String(check.matched)).replace("{n}", String(check.checked))}
                  {check.unmatched.length > 0 && ` ${t("coachNumbersUnmatched")} ${check.unmatched.map((u) => u.text).join(", ")}.`}
                  {check.physicalSpeeds.length > 0 && ` ${t("coachSpeedFlag")}`}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {(coach.error || coach.timedOut) && !coach.unavailable && <p className={c.warn} role="alert">{coach.timedOut ? t("coachTimeout") : coach.error?.message || t("coachError")}</p>}
      {!coach.unavailable && (
        <div className={c.suggest} role="group" aria-label={t("coachSuggestions")}>
          {SUGGESTIONS.map((k) => <button key={k} type="button" className={s.btnGhost} disabled={!coach.canAsk} onClick={() => ask(t(k))}>{t(k)}</button>)}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); ask(draft); }} className={c.form}>
        <label htmlFor="coach-live-q" className={s.note}>{t("coachAsk")}</label>
        <div className={c.row}>
          <input id="coach-live-q" autoFocus={prepared} value={draft} maxLength={3000} disabled={coach.unavailable} onChange={(e) => setDraft(e.target.value)} className={c.input} autoComplete="off" />
          {coach.busy
            ? <button className={s.btnGhost} type="button" onClick={coach.stop}>{t("coachStop")}</button>
            : <button className={s.btn} type="submit" disabled={!coach.canAsk || !draft.trim()}>{t("coachSend")}</button>}
        </div>
      </form>
      <p className={s.note}>{t("coachPrivacy")} {t("unvalidated")}</p>
    </>
  );
}

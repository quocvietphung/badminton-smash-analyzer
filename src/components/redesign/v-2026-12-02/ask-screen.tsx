"use client";

import { useShallow } from "zustand/react/shallow";
import { useEffect, useState } from "react";
import { Send, Square } from "lucide-react";
import { SUGGESTIONS } from "../../../lib/redesign/live/coach";
import { coachText, useLiveCoach } from "../../../lib/redesign/live/use-live-coach";
import { useCourtside } from "./store";
import { tr } from "./copy";
import s from "./courtside.module.css";
import x from "./screens.module.css";

/** The studio's AI Coach for the open analysis: derived values only, Unavailable when no coach is configured. */
function LiveAsk({ jobId }: { jobId: string }) {
  const lang = useCourtside((v) => v.lang);
  const t = (k: string) => tr(lang, k);
  // A question prepared on Watch ("Ask about this moment") is taken once, then cleared.
  const [draft, setDraft] = useState(() => useCourtside.getState().askDraft ?? "");
  useEffect(() => { if (useCourtside.getState().askDraft) useCourtside.getState().setAskDraft(null); }, []);
  const coach = useLiveCoach(jobId, lang, "courtside");
  const ask = (q: string) => { if (coach.ask(q)) setDraft(""); };
  const model = coach.availability.kind === "ready" ? coach.availability.model : null;

  return (
    <>
      <p className={x.status} data-tone={coach.unavailable ? "warn" : "ok"}>
        {coach.unavailable ? t("askUnavailable") : model ? `${t("askModel")}: ${model}` : t("loading")}
      </p>
      <div aria-live="polite">
        {coach.contextState === "loading" && <p className={x.muted}>{t("coachContextLoading")}</p>}
        {coach.contextState === "error" && <p className={x.err}>{t("coachContextError")}</p>}
      </div>
      {coach.context && (
        <details className={x.sent}>
          <summary>{t("coachSent").replace("{kb}", (new TextEncoder().encode(JSON.stringify(coach.context)).length / 1024).toFixed(1))}</summary>
          <p className={x.muted}>{t("coachSentDetail")}</p>
        </details>
      )}
      <ol className={x.thread} aria-label={t("askThread")}>
        {coach.messages.length === 0 && <li className={x.muted}>{t("askEmpty")}</li>}
        {coach.messages.map((m, i) => {
          const check = coach.checkOf(m, i);
          return (
            <li key={m.id} className={x.msg} data-role={m.role === "user" ? "user" : "coach"}>
              <span className={x.who}>{m.role === "user" ? t("askYou") : t("askCoach")}</span>
              <p className={x.pre}>{coachText(m) || "…"}</p>
              {check && check.status !== "empty" && (
                <p className={x.mono}>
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
      {(coach.error || coach.timedOut) && !coach.unavailable && <p className={x.err} role="alert">{coach.timedOut ? t("coachTimeout") : coach.error?.message || t("coachError")}</p>}
      {!coach.unavailable && (
        <div className={x.suggest} role="group" aria-label={t("coachSuggestions")}>
          {SUGGESTIONS.map((k) => <button key={k} type="button" className={s.btn} disabled={!coach.canAsk} onClick={() => ask(t(k))}>{t(k)}</button>)}
        </div>
      )}
      <form className={x.askForm} onSubmit={(e) => { e.preventDefault(); ask(draft); }}>
        <label htmlFor="cs-ask" className={x.muted}>{t("askLabel")}</label>
        <div className={x.askRow}>
          <input id="cs-ask" className={x.input} value={draft} maxLength={3000} disabled={coach.unavailable} onChange={(e) => setDraft(e.target.value)} autoComplete="off" />
          {coach.busy
            ? <button type="button" className={s.btn} onClick={coach.stop}><Square size={14} aria-hidden /> {t("coachStop")}</button>
            : <button type="submit" className={s.btnPrimary} disabled={!coach.canAsk || !draft.trim()}><Send size={14} aria-hidden /> {t("coachSend")}</button>}
        </div>
      </form>
    </>
  );
}

export default function AskScreen() {
  const { lang, live } = useCourtside(useShallow((x) => ({ lang: x.lang, live: x.live })));
  const t = (k: string) => tr(lang, k);
  return (
    <section className={x.screen} aria-labelledby="cs-ask-h">
      <header className={x.head}>
        <div>
          <p className={x.kicker}>{t("ch_ask")}</p>
          <h1 id="cs-ask-h" className={x.title}>{t("askTitle")}</h1>
          <p className={x.lead}>{t("askLead")}</p>
        </div>
      </header>
      <div className={x.panel}>
        {live ? <LiveAsk key={live.jobId} jobId={live.jobId} /> : <p className={x.callout} data-tone="warn">{t("askMock")}</p>}
      </div>
      <p className={x.muted}>{t("askPrivacy")} {t("unvalidated")}</p>
    </section>
  );
}

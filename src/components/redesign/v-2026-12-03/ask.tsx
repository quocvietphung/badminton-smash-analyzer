"use client";

import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { Send, Square } from "lucide-react";
import { SUGGESTIONS } from "../../../lib/redesign/live/coach";
import { coachText, useLiveCoach } from "../../../lib/redesign/live/use-live-coach";
import { useAtlas } from "./store";
import { tr } from "./copy";
import s from "./atlas.module.css";

/** The studio's AI Coach for the open analysis: derived numbers only, Unavailable when no coach is configured. */
function LiveAsk({ jobId }: { jobId: string }) {
  const lang = useAtlas((v) => v.lang);
  const t = (k: string, vars: Record<string, string | number> = {}) => tr(lang, k, vars);
  const [draft, setDraft] = useState("");
  const coach = useLiveCoach(jobId, lang, "atlas");
  const ask = (q: string) => { if (coach.ask(q)) setDraft(""); };
  const model = coach.availability.kind === "ready" ? coach.availability.model : null;
  return (
    <div className={s.askPanel}>
      <p className={s.callout} data-tone={coach.unavailable ? "warn" : "info"}>
        {coach.unavailable ? t("askUnavailable") : model ? `${t("askModel")}: ${model}` : t("loading")}
      </p>
      <div aria-live="polite">
        {coach.contextState === "loading" && <p className={s.muted}>{t("coachContextLoading")}</p>}
        {coach.contextState === "error" && <p role="alert">{t("coachContextError")}</p>}
      </div>
      {coach.context && (
        <details>
          <summary>{t("coachSent", { kb: (new TextEncoder().encode(JSON.stringify(coach.context)).length / 1024).toFixed(1) })}</summary>
          <p className={s.muted}>{t("coachSentDetail")}</p>
        </details>
      )}
      <ol className={s.thread} aria-label={t("askThread")}>
        {coach.messages.length === 0 && <li className={s.muted}>{t("askEmpty")}</li>}
        {coach.messages.map((m, i) => {
          const check = coach.checkOf(m, i);
          return (
            <li key={m.id} className={s.msg} data-role={m.role === "user" ? "user" : "coach"}>
              <span className={s.who}>{m.role === "user" ? t("askYou") : t("askCoach")}</span>
              <p className={s.pre}>{coachText(m) || "…"}</p>
              {check && check.status !== "empty" && (
                <p className={s.check}>
                  {check.status === "ok" ? "✓ " : "! "}
                  {t("coachNumbersChecked", { m: check.matched, n: check.checked })}
                  {check.unmatched.length > 0 && ` ${t("coachNumbersUnmatched")} ${check.unmatched.map((u) => u.text).join(", ")}.`}
                  {check.physicalSpeeds.length > 0 && ` ${t("coachSpeedFlag")}`}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {(coach.error || coach.timedOut) && !coach.unavailable && <p role="alert">{coach.timedOut ? t("coachTimeout") : coach.error?.message || t("coachError")}</p>}
      {!coach.unavailable && (
        <div className={s.chips} role="group" aria-label={t("coachSuggestions")}>
          {SUGGESTIONS.map((k) => <button key={k} type="button" className={s.btn} disabled={!coach.canAsk} onClick={() => ask(t(k))}>{t(k)}</button>)}
        </div>
      )}
      <form className={s.askForm} onSubmit={(e) => { e.preventDefault(); ask(draft); }}>
        <label htmlFor="at-ask" className={s.muted}>{t("askLabel")}</label>
        <div className={s.askRow}>
          <input id="at-ask" value={draft} maxLength={3000} disabled={coach.unavailable} onChange={(e) => setDraft(e.target.value)} autoComplete="off" />
          {coach.busy
            ? <button type="button" className={s.btn} onClick={coach.stop}><Square size={14} aria-hidden /> {t("coachStop")}</button>
            : <button type="submit" className={s.btnPrimary} disabled={!coach.canAsk || !draft.trim()}><Send size={14} aria-hidden /> {t("coachSend")}</button>}
        </div>
      </form>
    </div>
  );
}

export default function Ask() {
  const { lang, live } = useAtlas(useShallow((x) => ({ lang: x.lang, live: x.live })));
  const t = (k: string) => tr(lang, k);
  return (
    <section aria-labelledby="at-ask-h">
      <h1 id="at-ask-h" className={s.h1}>{t("askTitle")}</h1>
      <p className={s.muted}>{t("askLead")}</p>
      {live ? <LiveAsk key={live.jobId} jobId={live.jobId} /> : <p className={s.callout} data-tone="warn">{t("askMock")}</p>}
      <p className={s.muted}>{t("askPrivacy")}</p>
    </section>
  );
}

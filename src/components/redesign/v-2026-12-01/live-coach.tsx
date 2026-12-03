"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, CircleSlash, Send, Square, XCircle } from "lucide-react";
import { SUGGESTIONS } from "../../../lib/redesign/live/coach";
import { coachText as textOf, useLiveCoach } from "../../../lib/redesign/live/use-live-coach";
import { useRoom } from "./store";
import { tr } from "./copy";
import { Panel } from "./parts";
import s from "./cutting-room.module.css";
import c from "./coach.module.css";

const kib = (v: unknown) => (new TextEncoder().encode(JSON.stringify(v ?? null)).length / 1024).toFixed(1);

/**
 * The studio's AI Coach for the open real analysis (logic in use-live-coach.ts). Each question goes to /api/ai/chat
 * with the derived snapshot and the coach dataset only. When the server has no coach configured, the screen says
 * Unavailable. Every answer gets the studio's number check.
 */
export default function LiveCoach({ jobId }: { jobId: string }) {
  const { lang } = useRoom();
  const t = (k: string) => tr(lang, k);
  const [draft, setDraft] = useState("");
  const coach = useLiveCoach(jobId, lang, "cr");
  const { availability: avail, context, messages, busy, error, timedOut, unavailable, canAsk, stop } = coach;
  const ctx = { state: coach.contextState };
  const ask = (text: string) => { if (coach.ask(text)) setDraft(""); };

  const chip = avail.kind === "checking" ? t("loading") : unavailable ? t("unavailable") : avail.kind === "ready" ? avail.model : undefined;

  return (
    <Panel title={t("coachTitle")} id="coach-live" chip={chip} chipWarn={unavailable}>
      <div role="status" aria-live="polite">
        {unavailable && (
          <div className={c.notice} data-kind="warn"><CircleSlash size={18} aria-hidden /><p><strong>{t("unavailable")}.</strong> {t("coachUnavailable")}</p></div>
        )}
        {ctx.state === "loading" && <p className={s.note}>{t("coachContextLoading")}</p>}
        {ctx.state === "error" && <div className={c.notice} data-kind="warn"><XCircle size={18} aria-hidden /><p>{t("coachContextError")}</p></div>}
      </div>
      {context && (
        <details className={c.sent}>
          <summary>{t("coachSent").replace("{kb}", kib({ a: context.analysis, d: context.coachDataset }))}</summary>
          <p className={s.note}>{t("coachSentDetail")}</p>
          <dl className={c.sentList}>
            <dt>{t("coachSentSnapshot")}</dt><dd className={s.mono}>{kib(context.analysis)} KiB</dd>
            <dt>{t("coachSentDataset")}</dt><dd className={s.mono}>{context.coachDataset ? `${kib(context.coachDataset)} KiB` : t("unavailable")}</dd>
          </dl>
        </details>
      )}
      {messages.length === 0 && !unavailable && <p className={s.note}>{t("coachEmpty")}</p>}
      <ol className={c.thread} aria-label={t("coachTitle")}>
        {messages.map((m, i) => {
          const text = textOf(m);
          const check = coach.checkOf(m, i);
          return (
            <li key={m.id} className={c.msg} data-role={m.role === "user" ? "user" : "coach"}>
              <p className={c.who}>{m.role === "user" ? t("coachYou") : t("coachTitle")}</p>
              <p className={`${c.text} ${c.pre}`}>{text || "…"}</p>
              {check && check.status !== "empty" && (
                <p className={c.check} data-status={check.status}>
                  {check.status === "ok" ? <CheckCircle2 size={14} aria-hidden /> : <AlertTriangle size={14} aria-hidden />}
                  <span>
                    {t("coachNumbersChecked").replace("{m}", String(check.matched)).replace("{n}", String(check.checked))}
                    {check.unmatched.length > 0 && <> {t("coachNumbersUnmatched")} <span className={s.mono}>{check.unmatched.map((u) => u.text).join(", ")}</span>.</>}
                    {check.physicalSpeeds.length > 0 && <> {t("coachSpeedFlag")}</>}
                  </span>
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {(error || timedOut) && !unavailable && (
        <div className={c.notice} data-kind="warn" role="alert"><XCircle size={18} aria-hidden /><p>{timedOut ? t("coachTimeout") : error?.message || t("coachError")}</p></div>
      )}
      {!unavailable && (
        <div className={c.suggest} role="group" aria-label={t("coachSuggestions")}>
          {SUGGESTIONS.map((k) => <button key={k} type="button" className={s.btn} disabled={!canAsk} onClick={() => ask(t(k))}>{t(k)}</button>)}
        </div>
      )}
      <form className={c.form} onSubmit={(e) => { e.preventDefault(); ask(draft); }}>
        <label className={s.srOnly} htmlFor="coach-live-q">{t("coachAsk")}</label>
        <input id="coach-live-q" className={c.input} value={draft} maxLength={3000} disabled={unavailable} onChange={(e) => setDraft(e.target.value)} placeholder={unavailable ? t("unavailable") : t("coachAsk")} />
        {busy
          ? <button className={s.btn} type="button" onClick={() => void stop()}><Square size={14} aria-hidden />{t("coachStop")}</button>
          : <button className={`${s.btn} ${s.btnPrimary}`} type="submit" disabled={!canAsk || !draft.trim()}><Send size={14} aria-hidden />{t("coachSend")}</button>}
      </form>
      <p className={s.note}>{t("coachPrivacy")} {t("unvalidated")}</p>
    </Panel>
  );
}

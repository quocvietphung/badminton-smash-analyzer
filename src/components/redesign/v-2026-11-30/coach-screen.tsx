"use client";

import { useState } from "react";
import { MOCK_COACH } from "../../../lib/redesign/mock/sessions";
import type { CoachMessage } from "../../../lib/redesign/mock/types";
import { useAlmanac } from "./store";
import { tr } from "./copy";
import { Evi } from "./parts";
import s from "./shell.module.css";
import c from "./coach.module.css";
import AlmanacLiveCoach from "./live-coach";

export default function CoachScreen() {
  const { lang, live } = useAlmanac();
  const t = (k: string) => tr(lang, k);
  const [extra, setExtra] = useState<{ id: string; q: string }[]>([]);
  const [draft, setDraft] = useState("");
  const send = (ev: React.FormEvent) => {
    ev.preventDefault();
    const q = draft.trim();
    if (!q) return;
    setExtra((x) => [...x, { id: `u${x.length}`, q }]);
    setDraft("");
  };
  const thread: CoachMessage[] = MOCK_COACH;
  if (live) {
    return (
      <section aria-labelledby="coach-h" className={s.fade}>
        <h1 id="coach-h" className={s.title}>{t("coachTitle")}</h1>
        <p className={s.lead}>{t("coachLiveLead")}</p>
        <AlmanacLiveCoach key={live.jobId} jobId={live.jobId} />
      </section>
    );
  }
  return (
    <section aria-labelledby="coach-h" className={s.fade}>
      <h1 id="coach-h" className={s.title}>{t("coachTitle")}</h1>
      <p className={s.lead}>{t("coachLead")}</p>
      <ol className={c.thread} aria-label={t("coachTitle")}>
        {thread.map((m) => (
          <li key={m.id} className={c.msg} data-role={m.role}>
            <span className={c.who}>{m.role === "user" ? "▸" : "◂ Coach"}</span>
            <p lang={lang}>{m.text[lang]}</p>
            {m.citations.length > 0 && <p className={s.mono}>{t("citation")}: {m.citations.map((e) => <Evi key={e.frame} e={e} />)}</p>}
          </li>
        ))}
        {extra.map((m) => (
          <li key={m.id} className={c.msg} data-role="user"><span className={c.who}>▸</span><p>{m.q}</p></li>
        )).flatMap((el, i) => [el, (
          <li key={`r${i}`} className={c.msg} data-role="coach"><span className={c.who}>◂ Coach</span><p>{t("coachMockReply")}</p></li>
        )])}
      </ol>
      <form onSubmit={send} className={c.form}>
        <label htmlFor="coach-q" className={s.note}>{t("coachAsk")}</label>
        <div className={c.row}>
          <input id="coach-q" value={draft} onChange={(e) => setDraft(e.target.value)} className={c.input} autoComplete="off" />
          <button className={s.btn} type="submit" disabled={!draft.trim()}>{t("coachSend")}</button>
        </div>
      </form>
    </section>
  );
}

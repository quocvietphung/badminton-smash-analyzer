"use client";

import { useRef, useState } from "react";
import { Send } from "lucide-react";
import { MOCK_COACH } from "../../../lib/redesign/mock/sessions";
import type { CoachMessage } from "../../../lib/redesign/mock/types";
import { useRoom } from "./store";
import { tr } from "./copy";
import { Ev, PageHead, Panel } from "./parts";
import s from "./cutting-room.module.css";
import c from "./coach.module.css";
import LiveCoach from "./live-coach";

export default function CoachScreen() {
  const { lang, live } = useRoom();
  const t = (k: string) => tr(lang, k);
  const [extra, setExtra] = useState<CoachMessage[]>([]);
  const [draft, setDraft] = useState("");
  const n = useRef(0);
  const all = [...MOCK_COACH, ...extra];

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    n.current += 1;
    const l = { en: text, vi: text, de: text };
    const reply = { en: tr("en", "coachMockReply"), vi: tr("vi", "coachMockReply"), de: tr("de", "coachMockReply") };
    setExtra((x) => [...x, { id: `u${n.current}`, role: "user", text: l, citations: [] }, { id: `m${n.current}`, role: "coach", text: reply, citations: [] }]);
    setDraft("");
  };

  if (live) {
    return (
      <>
        <PageHead title={t("coachTitle")} lead={t("coachLiveLead")} />
        <LiveCoach jobId={live.jobId} />
      </>
    );
  }

  return (
    <>
      <PageHead title={t("coachTitle")} lead={t("coachLead")} />
      <Panel title={t("coachTitle")} id="coach-t" chip="mock">
        <ol className={c.thread} aria-live="polite" aria-label={t("coachTitle")}>
          {all.map((m) => (
            <li key={m.id} className={c.msg} data-role={m.role}>
              <p className={c.who}>{m.role === "user" ? "You" : t("coachTitle")}</p>
              <p className={c.text}>{m.text[lang]}</p>
              {m.citations.length > 0 && (
                <p className={c.cites}>{t("citation")}: {m.citations.map((e) => <Ev key={e.frame} e={e} />)}</p>
              )}
            </li>
          ))}
        </ol>
        <form className={c.form} onSubmit={send}>
          <label className={s.srOnly} htmlFor="coach-q">{t("coachAsk")}</label>
          <input id="coach-q" className={c.input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("coachAsk")} />
          <button className={`${s.btn} ${s.btnPrimary}`} type="submit" disabled={!draft.trim()}><Send size={14} aria-hidden />{t("coachSend")}</button>
        </form>
        <p className={s.note}>{t("unvalidated")}</p>
      </Panel>
    </>
  );
}

"use client";

import { useState } from "react";
import { loadLiveAnalysis } from "../../../lib/redesign/live/load";
import { useSessions } from "../../../lib/redesign/live/use-sessions";
import EarlierRuns from "../../../lib/redesign/live/earlier-runs";
import { sessText } from "../../../lib/redesign/live/sessions-copy";
import { useAlmanac } from "./store";
import { tr } from "./copy";
import s from "./shell.module.css";
import x from "./sessions.module.css";

const GLYPH = { queued: "◔", running: "◑", completed: "●", failed: "✕" } as const;
const LOCALE = { en: "en-GB", vi: "vi-VN", de: "de-DE" } as const;

/** One row per video from the backend's sessions: the active analysis, a running job beside it, the number of runs. */
export default function LiveSessions() {
  const { lang, live, openLive, setScreen } = useAlmanac();
  const t = (k: string) => tr(lang, k);
  const { state, reload } = useSessions();
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState(false);

  const open = async (jobId: string, name: string) => {
    setBusy(jobId); setProblem(false);
    const r = await loadLiveAnalysis(jobId, name).catch(() => null);
    setBusy(null);
    if (!r || !r.ok) { setProblem(true); return; }
    openLive(r.source, r.match);
    setScreen("evidence");
  };
  const when = (sec: number | null) => (sec ? new Date(sec * 1000).toLocaleString(LOCALE[lang], { dateStyle: "short", timeStyle: "short" }) : "—");

  return (
    <div className={x.live}>
      <h2 className={s.h2}>{t("liveSessionsTitle")}</h2>
      <p><button className={s.btnGhost} onClick={reload}>{sessText(lang, "sessRefresh")}</button></p>
      <div aria-live="polite">
        {state.kind === "loading" && <p className={s.note}>{t("loading")}</p>}
        {state.kind === "offline" && <p className={s.note}>{t("liveSessionsOffline")}</p>}
        {state.kind === "ready" && state.sessions.length === 0 && <p className={s.note}>{t("liveSessionsEmpty")}</p>}
        {problem && <p className={s.note} role="alert">{t("liveOpenFailed")}</p>}
      </div>
      {state.kind === "ready" && state.sessions.length > 0 && (
        <ul className={x.list}>
          {state.sessions.map((v) => {
            const a = v.active;
            const status = a ? "completed" : v.running ? v.running.status : "failed";
            return (
              <li key={v.sessionId} className={x.liveRow}>
                <span className={x.liveName}>{v.name}<span className={s.mono} style={{ display: "block", fontWeight: 400 }}>{sessText(lang, v.kind === "sample" ? "sessKindSample" : "sessKindUpload")} · {sessText(lang, "sessRuns", { n: v.analysesTotal })}</span></span>
                <span className={s.mono}>
                  <span aria-hidden>{GLYPH[status]} </span>{a ? sessText(lang, "sessActive") : sessText(lang, "sessNoActive")}
                  {v.running && <span style={{ display: "block" }}>{v.running.status === "running" ? sessText(lang, "sessRunning", { pct: v.running.progress != null ? `${Math.round(v.running.progress * 100)}%` : t("unavailable") }) : sessText(lang, "sessQueued")}</span>}
                  {v.failedSinceSuccess > 0 && <span style={{ display: "block" }}>{sessText(lang, "sessFailed", { n: v.failedSinceSuccess })}</span>}
                </span>
                <span className={s.mono}>{a ? when(a.finishedAt ?? a.createdAt) : "—"}</span>
                {a && (
                  <button className={s.btnGhost} disabled={busy != null || live?.jobId === a.jobId} onClick={() => open(a.jobId, a.name)}>
                    {live?.jobId === a.jobId ? t("liveCurrent") : busy === a.jobId ? "…" : t("liveOpen")}
                  </button>
                )}
                <div style={{ gridColumn: "1 / -1" }}><EarlierRuns session={v} refs={state.refs} lang={lang} busy={busy != null} onOpen={open} classes={{ muted: s.note, button: s.btnGhost, mono: s.mono }} /></div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

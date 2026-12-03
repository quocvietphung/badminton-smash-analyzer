"use client";

import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { CircleAlert, CircleCheck, CircleDashed, LoaderCircle, RefreshCw } from "lucide-react";
import { loadLiveAnalysis } from "../../../lib/redesign/live/load";
import { useSessions } from "../../../lib/redesign/live/use-sessions";
import RunPanel from "./run";
import EarlierRuns from "../../../lib/redesign/live/earlier-runs";
import { sessText } from "../../../lib/redesign/live/sessions-copy";
import { useAtlas } from "./store";
import { tr } from "./copy";
import s from "./atlas.module.css";

const ICON = { queued: CircleDashed, running: LoaderCircle, completed: CircleCheck, failed: CircleAlert } as const;
const LOCALE = { en: "en-GB", vi: "vi-VN", de: "de-DE" } as const;

/** One row per video (the backend's sessions): the active analysis, a run in progress beside it, and the run count. */
export default function Videos() {
  const { lang, live } = useAtlas(useShallow((x) => ({ lang: x.lang, live: x.live })));
  const t = (k: string, v?: Record<string, string | number>) => tr(lang, k, v);
  const { state, reload } = useSessions();
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const open = async (jobId: string, name: string) => {
    setBusy(jobId); setProblem(null);
    const r = await loadLiveAnalysis(jobId, name).catch(() => null);
    setBusy(null);
    if (!r || !r.ok) { setProblem(t("cannotOpen")); return; }
    const st = useAtlas.getState();
    st.openLive(r.source, r.match);
    st.setStep("atlas");
  };
  const when = (sec: number | null) => (sec ? new Date(sec * 1000).toLocaleString(LOCALE[lang], { dateStyle: "medium", timeStyle: "short" }) : t("unavailable"));
  const sessions = state.kind === "ready" ? state.sessions : null;

  return (
    <section aria-labelledby="videos-h">
      <header className={s.head}>
        <div>
          <h1 id="videos-h" className={s.h1}>{t("videosTitle")}</h1>
          <p className={s.lead}>{t("videosLead")}</p>
        </div>
        <button type="button" className={s.btn} onClick={reload} disabled={state.kind === "loading"}><RefreshCw size={15} aria-hidden /> {t("refresh")}</button>
      </header>
      <div aria-live="polite">
        {state.kind === "loading" && <div className={s.skeleton} role="status" aria-label={t("loading")}><span /><span /><span /></div>}
        {state.kind === "offline" && <p className={s.callout} data-tone="warn" role="alert">{t("videosOffline")}</p>}
        {sessions && sessions.length === 0 && <p className={s.callout} data-tone="info">{t("videosEmpty")}</p>}
        {problem && <p className={s.callout} data-tone="warn" role="alert">{problem}</p>}
      </div>
      {sessions && sessions.length > 0 && (
        <ul className={s.videoList}>
          {sessions.map((v) => {
            const a = v.active;
            const current = a != null && live?.jobId === a.jobId;
            const Icon = a ? ICON.completed : v.running ? ICON[v.running.status] : ICON.failed;
            return (
              <li key={v.sessionId} className={s.videoRow} data-current={current}>
                <div className={s.videoName}>
                  <strong>{v.name}</strong>
                  <span className={s.mono}>{sessText(lang, v.kind === "sample" ? "sessKindSample" : "sessKindUpload")} · {t("runsOf", { n: v.analysesTotal })}</span>
                </div>
                <div className={s.videoState}>
                  <Icon size={15} aria-hidden />
                  <span>{a ? `${t("activeRun")} · ${when(a.finishedAt ?? a.createdAt)}` : t("noActive")}</span>
                  {v.running && <span className={s.mono}>{v.running.status === "running" ? t("running", { pct: v.running.progress != null ? `${Math.round(v.running.progress * 100)}%` : t("unavailable") }) : t("queued")}</span>}
                  {v.failedSinceSuccess > 0 && <span className={s.mono}>{t("failedSince", { n: v.failedSinceSuccess })}</span>}
                </div>
                <div className={s.videoAct}>
                  {a ? (
                    <button type="button" className={current ? s.btn : s.btnPrimary} disabled={busy != null || current} onClick={() => open(a.jobId, a.name)}>
                      {current ? t("openNow") : busy === a.jobId ? t("opening") : t("open")}
                    </button>
                  ) : <span className={s.muted}>{t(v.running ? "waitHint" : "failedHint")}</span>}
                </div>
                <EarlierRuns session={v} refs={state.kind === "ready" ? state.refs : null} lang={lang} busy={busy != null} onOpen={open} classes={{ wrap: s.earlier, muted: s.muted, list: s.earlierList, button: s.btn, mono: s.mono }} />
              </li>
            );
          })}
        </ul>
      )}
      <RunPanel lang={lang} onFinished={reload} onOpen={(r) => { const st = useAtlas.getState(); st.openLive(r.source, r.match); st.setStep("atlas"); }} />
    </section>
  );
}

"use client";

import { useShallow } from "zustand/react/shallow";
import { useEffect, useState } from "react";
import { CircleAlert, CircleCheck, CircleDashed, LoaderCircle, RefreshCw } from "lucide-react";
import { loadLiveAnalysis } from "../../../lib/redesign/live/load";
import { useSessions } from "../../../lib/redesign/live/use-sessions";
import type { LiveSession } from "../../../lib/redesign/live/sessions";
import EarlierRuns from "../../../lib/redesign/live/earlier-runs";
import { sessText } from "../../../lib/redesign/live/sessions-copy";
import { useCourtside } from "./store";
import { tr } from "./copy";
import ExportPanel from "./export-panel";
import { loadMatchDocument } from "../../../lib/redesign/live/corrections-client";
import { reviewSummary, type ReviewSummary } from "../../../lib/redesign/live/contacts";
import MatchSheet from "./match-sheet";
import s from "./courtside.module.css";
import x from "./screens.module.css";

const ICON = { queued: CircleDashed, running: LoaderCircle, completed: CircleCheck, failed: CircleAlert } as const;
const LOCALE = { en: "en-GB", vi: "vi-VN", de: "de-DE" } as const;

/** How many completed analyses get a review summary, and how many match requests run at once. */
const SUMMARY_LIMIT = 12;
const SUMMARY_PARALLEL = 2;

/**
 * Review summaries for the newest completed analyses: one match-document request each, two at a time, stopped when
 * the list changes or the screen closes. A failed request leaves that row Unavailable.
 */
function useReviewSummaries(sessions: LiveSession[] | null): Record<string, ReviewSummary | "error"> {
  const [out, setOut] = useState<{ key: string; map: Record<string, ReviewSummary | "error"> }>({ key: "", map: {} });
  const ids = (sessions ?? []).flatMap((x) => (x.active ? [x.active.jobId] : [])).slice(0, SUMMARY_LIMIT);
  const key = ids.join(",");
  useEffect(() => {
    if (!key) return;
    const ctrl = new AbortController();
    const queue = key.split(",");
    const worker = async () => {
      for (let id = queue.shift(); id && !ctrl.signal.aborted; id = queue.shift()) {
        const v = await loadMatchDocument(id, ctrl.signal).then((raw) => reviewSummary(raw) ?? ("error" as const), () => "error" as const);
        if (ctrl.signal.aborted) return;
        const jobId = id;
        setOut((o) => ({ key, map: { ...(o.key === key ? o.map : {}), [jobId]: v } }));
      }
    };
    for (let i = 0; i < SUMMARY_PARALLEL; i++) void worker();
    return () => ctrl.abort();
  }, [key]);
  return out.key === key ? out.map : {};
}

/** The saved analyses, one row per video (the backend's sessions): its active analysis, a running job beside it, the run count. */
export default function LibraryScreen() {
  const { lang, live, openLive, setChannel } = useCourtside(useShallow((x) => ({ lang: x.lang, live: x.live, openLive: x.openLive, setChannel: x.setChannel })));
  const t = (k: string) => tr(lang, k);
  const { state, reload } = useSessions();
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const open = async (jobId: string, name: string) => {
    setBusy(jobId); setProblem(null);
    const r = await loadLiveAnalysis(jobId, name).catch(() => null);
    setBusy(null);
    if (!r) { setProblem(t("libOpenOffline")); return; }
    if (!r.ok) { setProblem(r.reason === "missing_files" ? t("libOpenMissing").replace("{files}", r.missing.join(", ")) : t("libOpenNoVideo")); return; }
    openLive(r.source, r.match);
    setChannel("watch");
  };
  const sessions = state.kind === "ready" ? state.sessions : null;
  const summaries = useReviewSummaries(sessions);
  // Only the newest active analyses get a summary; older rows show none rather than a loading line forever.
  const summaryIds = new Set((sessions ?? []).flatMap((v) => (v.active ? [v.active.jobId] : [])).slice(0, SUMMARY_LIMIT));
  const when = (sec: number | null) => (sec ? new Date(sec * 1000).toLocaleString(LOCALE[lang], { dateStyle: "medium", timeStyle: "short" }) : t("unavailable"));

  return (
    <section className={x.screen} aria-labelledby="cs-lib-h">
      <header className={x.head}>
        <div>
          <p className={x.kicker}>{t("ch_library")}</p>
          <h1 id="cs-lib-h" className={x.title}>{t("libTitle")}</h1>
          <p className={x.lead}>{t("libLead")}</p>
        </div>
        <button type="button" className={s.btn} onClick={reload} disabled={state.kind === "loading"}><RefreshCw size={15} aria-hidden /> {t("refresh")}</button>
      </header>
      <div aria-live="polite">
        {state.kind === "loading" && <div className={x.skeletonList} aria-label={t("loading")}><span /><span /><span /></div>}
        {state.kind === "offline" && <p className={x.callout} data-tone="warn">{t("libOffline")}</p>}
        {sessions && sessions.length === 0 && (
          <div className={x.callout}>
            <p>{t("libEmpty")}</p>
            <button type="button" className={s.btnPrimary} onClick={() => setChannel("run")}>{t("libStart")}</button>
          </div>
        )}
        {problem && <p className={x.callout} data-tone="error" role="alert">{problem}</p>}
      </div>
      {sessions && sessions.length > 0 && (
        <ol className={x.guide}>
          {sessions.map((v) => {
            const a = v.active;
            const Icon = a ? ICON.completed : v.running ? ICON[v.running.status] : ICON.failed;
            const current = a != null && live?.jobId === a.jobId;
            return (
              <li key={v.sessionId} className={x.guideRow} data-status={a ? "completed" : v.running ? v.running.status : "failed"} data-current={current}>
                <span className={x.guideWhen}>{a ? when(a.finishedAt ?? a.createdAt) : t("unavailable")}</span>
                <span className={x.guideName}>
                  <strong>{v.name}</strong>
                  <span className={x.mono}>{sessText(lang, v.kind === "sample" ? "sessKindSample" : "sessKindUpload")} · {sessText(lang, "sessRuns", { n: v.analysesTotal })}{a ? ` · ${a.jobId.slice(0, 8)}` : ""}</span>
                </span>
                <span className={x.guideState}>
                  <Icon size={15} aria-hidden /> {a ? sessText(lang, "sessActive") : sessText(lang, "sessNoActive")}
                  {v.running && <span className={x.mono}> · {v.running.status === "running" ? sessText(lang, "sessRunning", { pct: v.running.progress != null ? `${Math.round(v.running.progress * 100)}%` : t("unavailable") }) : sessText(lang, "sessQueued")}</span>}
                  {v.failedSinceSuccess > 0 && <span className={x.mono}> · {sessText(lang, "sessFailed", { n: v.failedSinceSuccess })}</span>}
                </span>
                {a && summaryIds.has(a.jobId) && (
                  <span className={x.guideReview}>
                    {summaries[a.jobId] == null ? <span className={x.muted}>{t("libReviewLoading")}</span>
                      : summaries[a.jobId] === "error" ? <span className={x.muted}>{t("libReviewNa")}</span>
                      : (() => { const r = summaries[a.jobId] as ReviewSummary; return t("libReview").replace("{d}", String(r.decided)).replace("{all}", String(r.all)).replace("{r}", String(r.personRallies)); })()}
                  </span>
                )}
                <span className={x.guideAct}>
                  {a ? (
                    <button type="button" className={current ? s.btn : s.btnPrimary} disabled={busy != null || current} onClick={() => open(a.jobId, a.name)}>
                      {current ? t("libCurrent") : busy === a.jobId ? t("loading") : t("libOpen")}
                    </button>
                  ) : <span className={x.muted}>{v.running ? t("libWaitHint") : t("libFailedHint")}</span>}
                </span>
                <EarlierRuns session={v} refs={state.kind === "ready" ? state.refs : null} lang={lang} busy={busy != null} onOpen={open} classes={{ wrap: x.earlier, muted: x.muted, list: x.earlierList, button: s.btn, mono: x.mono }} />
              </li>
            );
          })}
        </ol>
      )}
      <ExportPanel />
      <MatchSheet />
    </section>
  );
}

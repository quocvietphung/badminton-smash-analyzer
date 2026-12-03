"use client";

import { useState } from "react";
import { CheckCircle2, CircleDashed, Loader, Play, RefreshCw, XCircle } from "lucide-react";
import { loadLiveAnalysis } from "../../../lib/redesign/live/load";
import { useSessions } from "../../../lib/redesign/live/use-sessions";
import EarlierRuns from "../../../lib/redesign/live/earlier-runs";
import { sessText } from "../../../lib/redesign/live/sessions-copy";
import type { Lang } from "../../../lib/redesign/format";
import { useRoom } from "./store";
import { tr } from "./copy";
import { Panel } from "./parts";
import s from "./cutting-room.module.css";
import x from "./sessions.module.css";

const ICON = { queued: CircleDashed, running: Loader, completed: CheckCircle2, failed: XCircle };
const LOCALE: Record<Lang, string> = { en: "en-GB", vi: "vi-VN", de: "de-DE" };

function started(epochSec: number | null, lang: Lang): string {
  if (epochSec == null) return "—";
  return new Date(epochSec * 1000).toLocaleString(LOCALE[lang], { dateStyle: "short", timeStyle: "short" });
}

/**
 * Saved analyses from the local Docker backend, read through the studio's proxy. Opening a completed one puts its
 * evidence files and its video into every screen of the cutting room; the mock stays one click away.
 */
export default function LivePanel() {
  const { lang, live, openLive, closeLive, setScreen } = useRoom();
  const t = (k: string) => tr(lang, k);
  const { state: list, reload } = useSessions();
  const [opening, setOpening] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const refresh = () => { setProblem(null); reload(); };

  const open = async (jobId: string, name: string) => {
    setOpening(jobId);
    setProblem(null);
    const r = await loadLiveAnalysis(jobId, name).catch(() => null);
    setOpening(null);
    if (!r) { setProblem(t("liveOffline")); return; }
    if (!r.ok) { setProblem(r.reason === "missing_files" ? t("liveMissing").replace("{files}", r.missing.join(", ")) : t("liveFailed")); return; }
    openLive(r.source, r.match);
    setScreen("workbench");
  };

  return (
    <Panel title={t("liveTitle")} id="ses-live" chip={list.kind === "ready" ? String(list.sessions.length) : undefined}>
      <p className={s.note} style={{ marginTop: 0 }}>{t("liveLead")}</p>
      <div className={x.liveActions}>
        <button className={s.btn} onClick={refresh}><RefreshCw size={14} aria-hidden />{t("liveRefresh")}</button>
        {live && <button className={s.btn} onClick={closeLive}>{t("liveBack")}</button>}
      </div>
      <div role="status" aria-live="polite">
        {list.kind === "loading" && (
          <div aria-label={t("loading")}>{[0, 1, 2].map((i) => <div key={i} className={s.skeleton} style={{ height: 40, marginBottom: 8 }} />)}</div>
        )}
        {list.kind === "offline" && <div className={x.notice} data-kind="error"><XCircle size={18} aria-hidden /><p>{t("liveOffline")}</p></div>}
        {list.kind === "ready" && list.sessions.length === 0 && <div className={x.notice}><CircleDashed size={18} aria-hidden /><p>{t("liveEmpty")}</p></div>}
        {problem && <div className={x.notice} data-kind="error"><XCircle size={18} aria-hidden /><p>{problem}</p></div>}
      </div>
      {list.kind === "ready" && list.sessions.length > 0 && (
        <div className={x.tableWrap}>
          <table className={x.table}>
            <thead>
              <tr>
                <th scope="col">{t("colName")}</th>
                <th scope="col">{t("colState")}</th>
                <th scope="col">{t("liveStarted")}</th>
                <th scope="col">{t("liveAction")}</th>
              </tr>
            </thead>
            <tbody>
              {list.sessions.map((v) => {
                const a = v.active;
                const status = a ? "completed" : v.running ? v.running.status : "failed";
                const Icon = ICON[status];
                const current = a != null && live?.jobId === a.jobId;
                return (
                  <tr key={v.sessionId} aria-current={current ? "true" : undefined}>
                    <td data-label="name">
                      <span className={x.name}>{v.name}</span>
                      <span className={s.mono} style={{ display: "block" }}>{sessText(lang, v.kind === "sample" ? "sessKindSample" : "sessKindUpload")} · {sessText(lang, "sessRuns", { n: v.analysesTotal })}</span>
                      <EarlierRuns session={v} refs={list.refs} lang={lang} busy={opening != null} onOpen={open} classes={{ muted: s.note, button: s.btn, mono: s.mono }} />
                    </td>
                    <td data-label="state">
                      <span className={x.state} data-state={status}><Icon size={14} aria-hidden />{a ? sessText(lang, "sessActive") : sessText(lang, "sessNoActive")}</span>
                      {v.running && <span className={s.mono} style={{ display: "block" }}>{v.running.status === "running" ? sessText(lang, "sessRunning", { pct: v.running.progress != null ? `${Math.round(v.running.progress * 100)}%` : t("unavailable") }) : sessText(lang, "sessQueued")}</span>}
                      {v.failedSinceSuccess > 0 && <span className={s.mono} style={{ display: "block" }}>{sessText(lang, "sessFailed", { n: v.failedSinceSuccess })}</span>}
                    </td>
                    <td data-label="started"><span className={s.mono}>{a ? started(a.finishedAt ?? a.createdAt, lang) : "—"}</span></td>
                    <td data-label="open">
                      {a && (
                        <button className={`${s.btn} ${current ? "" : s.btnPrimary}`} disabled={current || opening != null} onClick={() => open(a.jobId, a.name)}>
                          {opening === a.jobId ? <Loader size={14} aria-hidden /> : <Play size={14} aria-hidden />}
                          {current ? t("liveCurrent") : t("liveOpen")}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

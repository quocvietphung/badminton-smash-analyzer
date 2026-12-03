"use client";

import { useEffect, useState } from "react";
import { MOCK_SESSIONS, MOCK_SESSIONS_EMPTY } from "../../../lib/redesign/mock/sessions";
import { formatClock } from "../../../lib/redesign/format";
import { useAlmanac, type ViewState } from "./store";
import { tr } from "./copy";
import s from "./shell.module.css";
import x from "./sessions.module.css";
import LiveSessions from "./live-sessions";

const STATE_KEY = { queued: "stateQueued", running: "stateRunning", completed: "stateCompleted", failed: "stateFailed" } as const;
const GLYPH = { queued: "◔", running: "◑", completed: "●", failed: "✕" } as const;

export default function SessionsScreen() {
  const { lang, sessionsView, setSessionsView, setScreen } = useAlmanac();
  const t = (k: string) => tr(lang, k);
  const [loadedView, setLoadedView] = useState<ViewState | null>(null);

  // A short mock load shows the skeleton; the view counts as loaded once the timer for it has fired.
  useEffect(() => {
    const id = setTimeout(() => setLoadedView(sessionsView), 450);
    return () => clearTimeout(id);
  }, [sessionsView]);
  const loading = loadedView !== sessionsView;

  const views: { id: ViewState; key: string }[] = [{ id: "normal", key: "viewNormal" }, { id: "empty", key: "viewEmpty" }, { id: "error", key: "viewError" }];
  const list = sessionsView === "empty" ? MOCK_SESSIONS_EMPTY : MOCK_SESSIONS;

  return (
    <section aria-labelledby="ses-h" className={s.fade}>
      <h1 id="ses-h" className={s.title}>{t("sessionsTitle")}</h1>
      <LiveSessions />
      <div className={x.views} role="group" aria-label="State">
        {views.map((v) => (
          <button key={v.id} className={s.btnGhost} aria-pressed={sessionsView === v.id} onClick={() => setSessionsView(v.id)}>{t(v.key)}</button>
        ))}
      </div>

      <div aria-live="polite" aria-busy={loading}>
        {loading && (
          <ul className={x.list} aria-label={t("loading")}>
            {[0, 1, 2].map((i) => <li key={i} className={x.skel} />)}
          </ul>
        )}
        {!loading && sessionsView === "error" && (
          <div role="alert" className={x.error}>
            <strong>{t("sessionsErrorTitle")}</strong>
            <p>{t("sessionsErrorBody")}</p>
            <button className={s.btn} onClick={() => setSessionsView("normal")}>{t("retry")}</button>
          </div>
        )}
        {!loading && sessionsView === "empty" && (
          <div className={x.empty}>
            <p>{t("sessionsEmpty")}</p>
            <button className={s.btn} onClick={() => setScreen("analyse")}>{t("navAnalyse")}</button>
          </div>
        )}
        {!loading && sessionsView === "normal" && (
          <ul className={x.list}>
            {list.map((se) => (
              <li key={se.id} className={x.item} data-state={se.state}>
                <span className={x.glyph} aria-hidden>{GLYPH[se.state]}</span>
                <div className={x.body}>
                  <strong>{se.name}</strong>
                  <span className={s.mono}>{se.id}{se.durationSec ? ` · ${formatClock(se.durationSec)}` : ""}</span>
                  {se.state === "failed" && <span className={x.err}>{se.error}</span>}
                  {se.state === "running" && se.progress != null && (
                    <span className={x.bar} role="progressbar" aria-label={t("progressLabel")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(se.progress * 100)}>
                      <i style={{ width: `${se.progress * 100}%` }} />
                    </span>
                  )}
                </div>
                <span className={se.state === "failed" ? s.tagWarn : s.tag}>{t(STATE_KEY[se.state])}</span>
                {se.state === "completed" && <button className={s.btnGhost} onClick={() => setScreen("report")}>{t("navReport")} →</button>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

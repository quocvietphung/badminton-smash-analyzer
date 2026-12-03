"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, CircleDashed, Repeat2, Undo2, Trash2, HelpCircle } from "lucide-react";
import { formatEvidence } from "../../../lib/redesign/format";
import { KIND_KEY } from "./kinds";
import { useRoom } from "./store";
import { tr } from "./copy";
import { Ev, PageHead, Panel, PlayerTag } from "./parts";
import { CourtLines } from "./court";
import { applyCorrections, openCount, serializeCorrections, type DerivedStatus } from "./review-logic";
import { coveringCorrection, type CorrectionEntry } from "../../../lib/redesign/live/corrections";
import { listCorrections } from "../../../lib/redesign/live/corrections-client";
import { LiveCorrectionForm, LiveCorrectionsList } from "./live-review";
import ShotSuggestions from "./shot-suggestions";
import { shotText } from "../../../lib/redesign/live/shots/copy";
import s from "./cutting-room.module.css";
import x from "./review.module.css";

const STATUS_KEY: Record<DerivedStatus, string> = {
  uncertain: "statusUncertain", confirmed: "statusConfirmed", swapped: "statusSwapped", resolved_manual: "statusResolved", kept_uncertain: "statusKept", logged: "statusLogged",
};
const ICON = { uncertain: AlertTriangle, kept_uncertain: AlertTriangle, confirmed: CheckCircle2, swapped: Repeat2, resolved_manual: CheckCircle2, logged: CircleDashed };
const CORNERS = [{ x: 0, y: 0 }, { x: 61, y: 0 }, { x: 61, y: 134 }, { x: 0, y: 134 }];

/** Identity and calibration review. Raw output is read-only; corrections live in their own list and file. */
export default function ReviewScreen() {
  const { lang, corrections, addCorrection, undoCorrection, clearCorrections, match, live } = useRoom();
  const t = (k: string) => tr(lang, k);
  const [picked, setSelected] = useState<string>("");
  const derived = useMemo(() => applyCorrections(match.identityEvents, corrections), [match, corrections]);
  // Logged kinds (a start, a loss, a return) stay on the timeline; only events a person must check are listed here.
  const reviewable = useMemo(() => derived.filter((d) => d.status !== "logged"), [derived]);
  // The selection belongs to one match: when another match is open, the first event is selected again.
  const selected = reviewable.some((d) => d.event.id === picked) ? picked : (reviewable[0]?.event.id ?? "");
  const cur = reviewable.find((d) => d.event.id === selected) ?? null;
  const openLocal = openCount(derived);
  const file = useMemo(() => serializeCorrections(corrections), [corrections]);
  const cal = match.calibration;
  const jobId = live?.jobId ?? null;
  const [saved, setSaved] = useState<{ jobId: string | null; state: "loading" | "error" | "ready"; entries: CorrectionEntry[] }>({ jobId: null, state: "loading", entries: [] });
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    if (!jobId) return;
    const ctrl = new AbortController();
    listCorrections(jobId, ctrl.signal).then(
      (entries) => setSaved({ jobId, state: "ready", entries }),
      () => { if (!ctrl.signal.aborted) setSaved({ jobId, state: "error", entries: [] }); },
    );
    return () => ctrl.abort();
  }, [jobId, nonce]);
  const entries = saved.jobId === jobId ? saved.entries : [];
  const savedState = saved.jobId === jobId ? saved.state : "loading";
  // A real analysis: the backend applies saved corrections; an event a correction covers is no longer open.
  const covering = (d: (typeof derived)[number]) => (live ? coveringCorrection(entries, d.event.trackId, d.event.evidence.frame) : null);
  const liveOpen = live ? reviewable.filter((d) => (d.status === "uncertain" || d.status === "kept_uncertain") && !covering(d)).length : 0;
  const open = live ? liveOpen : openLocal;
  const curCover = cur ? covering(cur) : null;
  const idLabel = (id: string | null | undefined) => (id && /^P[1-4]$/.test(id) ? t(`p${id.slice(1)}`) : String(id ?? "?"));

  return (
    <>
      <PageHead title={t("reviewTitle")} lead={t("reviewLead")} />
      {live?.info.partialPlayers && <p className={s.note} style={{ margin: "0 0 var(--sp-4)" }}>{t("livePartial").replace("{n}", String(live.info.identities))}</p>}
      <div className={x.grid}>
        <div className={x.col}>
          <Panel title={t("reviewOpen")} chip={open === 0 ? undefined : `${open}`} chipWarn={open > 0} id="rv-list">
            {open === 0 && <p className={x.muted} role="status">{t("reviewNoneOpen")}</p>}
            <ul className={x.list}>
              {reviewable.map((d) => {
                const cover = covering(d);
                const Icon = cover ? CheckCircle2 : ICON[d.status];
                const warn = !cover && (d.status === "uncertain" || d.status === "kept_uncertain");
                return (
                  <li key={d.event.id}>
                    <button className={x.item} aria-pressed={d.event.id === selected} onClick={() => setSelected(d.event.id)}>
                      <span className={x.itemTop}>
                        <PlayerTag id={d.player} />
                        <span className={`${x.status} ${warn ? x.statusWarn : x.statusOk}`}><Icon size={14} aria-hidden />{cover ? t("corrStatusApplied").replace("{p}", idLabel(cover.identity)) : t(STATUS_KEY[d.status])}</span>
                      </span>
                      <span className={`${s.mono} ${x.muted}`}>{formatEvidence(d.event.evidence)} · {t(KIND_KEY[d.event.kind])}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel title={t("calTitle")} chip={t("estimateTag")} chipWarn id="rv-cal">
            <div className={x.calGrid}>
              <svg viewBox="-6 -6 73 146" className={x.calSvg} role="img" aria-label={`${t("calTitle")}: ${cal.corners}`}>
                <CourtLines />
                {CORNERS.map((c, i) => <g key={i}><circle cx={c.x} cy={c.y} r={3.6} fill="none" stroke="var(--accent-text)" strokeWidth={1.2} strokeDasharray="2 1.4" /><text x={c.x + (c.x === 0 ? 5 : -5)} y={c.y + (c.y === 0 ? 11 : -6)} textAnchor={c.x === 0 ? "start" : "end"} fill="var(--text-dim)" fontSize={7}>{i + 1}</text></g>)}
              </svg>
              <div>
                <dl className={x.dl}>
                  <dt>{t("calStatus")}</dt><dd>{cal.status === "estimated" ? t("estimateTag") : t("unavailable")}</dd>
                  <dt>{t("calCorners")}</dt><dd>{cal.corners}</dd>
                  <dt>{t("calibrationError")}</dt><dd>{cal.reprojectionErrorPx == null ? t("unavailable") : `${cal.reprojectionErrorPx} px`}</dd>
                </dl>
                <p className={x.muted}>{t("calNote")}</p>
                <p className={x.muted}>{t("calAdjust")}</p>
              </div>
            </div>
          </Panel>
        </div>

        <div className={x.col}>
          <Panel title={cur ? `${t("reviewTitle")}` : t("reviewSelect")} id="rv-detail">
            {!cur ? <p className={x.muted}>{t("reviewSelect")}</p> : (
              <>
                <div className={x.compare}>
                  <div className={`${x.cmp} ${x.cmpRaw}`}>
                    <span className={x.cmpHead}>{live ? t("reviewFileValue") : t("reviewRaw")}</span>
                    <PlayerTag id={cur.event.player} />
                    <span>{t(KIND_KEY[cur.event.kind])}</span>
                    <span className={s.mono}>{t("reviewConfidence")}: {cur.event.confidence.toFixed(2)}</span>
                    <Ev e={cur.event.evidence} />
                  </div>
                  <div className={x.cmp}>
                    <span className={x.cmpHead}>{t("reviewDerived")}</span>
                    {live ? (curCover ? (
                      <>
                        <span>{t("corrStatusApplied").replace("{p}", idLabel(curCover.identity))}</span>
                        <span className={s.mono}>{t("corrTrack")} {curCover.track_id} · f{curCover.start_frame}–f{curCover.end_frame}</span>
                      </>
                    ) : <span className={s.mono}>{t("notEvaluated")}</span>) : (
                      <>
                        <PlayerTag id={cur.player} />
                        <span>{t(STATUS_KEY[cur.status])}</span>
                        <span className={s.mono}>{cur.correction ? `#${cur.correction.seq} · ${formatEvidence({ timeSec: cur.correction.timeSec, frame: cur.correction.frame })}` : t("notEvaluated")}</span>
                      </>
                    )}
                  </div>
                </div>
                {live ? <LiveCorrectionForm key={`${live.jobId}:${cur.event.id}`} event={cur.event} onSaved={() => setNonce((n) => n + 1)} /> : <>
                <div className={x.actions}>
                  <button className={`${s.btn} ${s.btnPrimary}`} onClick={() => addCorrection(cur.event.id, "confirm", cur.event.evidence.frame, cur.event.evidence.timeSec)}><CheckCircle2 size={15} aria-hidden />{t("reviewConfirm")}</button>
                  <button className={s.btn} onClick={() => addCorrection(cur.event.id, "swap", cur.event.evidence.frame, cur.event.evidence.timeSec)}><Repeat2 size={15} aria-hidden />{t("reviewSwap")}</button>
                  <button className={s.btn} onClick={() => addCorrection(cur.event.id, "keep_uncertain", cur.event.evidence.frame, cur.event.evidence.timeSec)}><HelpCircle size={15} aria-hidden />{t("reviewKeep")}</button>
                </div>
                <p className={x.muted} style={{ marginBottom: 0 }}>{t("identityNote")}</p>
                </>}
              </>
            )}
          </Panel>

          {live && (
            <Panel title={shotText(lang, "shotHeading")} chip={shotText(lang, "shotAi")} chipWarn id="rv-shots">
              <ShotSuggestions />
            </Panel>
          )}

          {live ? (
            <Panel title={t("corrListTitle")} chip={savedState === "ready" ? `${entries.length}` : undefined} id="rv-file">
              <LiveCorrectionsList entries={entries} state={savedState} />
              <p className={x.muted}>{t("liveCorrectionsNote")}</p>
            </Panel>
          ) : (
          <Panel title={t("reviewFile")} chip={`${corrections.length}`} id="rv-file">
            {corrections.length === 0 ? <p className={x.muted}>{t("reviewFileEmpty")}</p> : <pre className={x.pre} tabIndex={0} aria-label={t("reviewFile")}>{file}</pre>}
            <div className={x.actions}>
              <button className={s.btn} onClick={undoCorrection} disabled={corrections.length === 0}><Undo2 size={15} aria-hidden />{t("reviewUndo")}</button>
              <button className={s.btn} onClick={clearCorrections} disabled={corrections.length === 0}><Trash2 size={15} aria-hidden />{t("reviewClear")}</button>
            </div>
          </Panel>
          )}
        </div>
      </div>
    </>
  );
}

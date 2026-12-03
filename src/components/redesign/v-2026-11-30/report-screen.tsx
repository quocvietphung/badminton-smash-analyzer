"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { rosterOfMatch } from "../../../lib/redesign/live/positions";
import { formatClock } from "../../../lib/redesign/format";
import { useAlmanac } from "./store";
import { tr } from "./copy";
import { Evi, Figure, PlayerMark, Section } from "./parts";
import { OpenItemsLink } from "./open-items";
import { useMatchDoc } from "./match-doc";
import { chapterRallies, parseMatchRallies } from "../../../lib/redesign/live/rally-boundaries";
import CourtMap from "./court-map";
import s from "./shell.module.css";
import r from "./report.module.css";
import v from "./viz.module.css";

const Heatmap = dynamic(() => import("./heatmap"), { loading: () => <p className={s.note} role="status">…</p> });
const DetectionLog = dynamic(() => import("./detection-log"), { loading: () => <p className={s.note} role="status">…</p> });

function Sparkline({ values, label }: { values: number[]; label: string }) {
  const w = 120, h = 40;
  const pts = values.map((y, i) => `${(i / (values.length - 1)) * w},${h - 4 - y * (h - 8)}`);
  const last = pts[pts.length - 1].split(",");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={v.spark} role="img" aria-label={label}>
      <polyline points={pts.join(" ")} className={v.sparkLine} />
      <circle cx={last[0]} cy={last[1]} r="2.5" className={v.sparkDot} />
    </svg>
  );
}

export default function ReportScreen() {
  const lang = useAlmanac((x) => x.lang);
  const t = (k: string) => tr(lang, k);
  const [rally, setRally] = useState(0);
  const M = useAlmanac((x) => x.match);
  const live = useAlmanac((x) => x.live);
  const roster = rosterOfMatch(M);
  const shots = useMemo(() => (rally === 0 ? M.shots : M.shots.filter((x) => x.rally === rally)), [rally, M]);
  const byPlayer = useMemo(() => roster.map((p) => ({ p, pts: M.detections.filter((d) => d.player === p) })), [M, roster]);
  const noCourt = live != null && !live.info.courtPlane;
  // The ledger's source: the pipeline's candidates (rallies.json) or the match document with a person's boundaries.
  const [source, setSource] = useState<"pipeline" | "match">("pipeline");
  const savedRev = useAlmanac((st) => st.savedRev);
  const doc = useMatchDoc(live, savedRev);
  const matchRallies = useMemo(() => {
    const parsed = doc?.ok ? parseMatchRallies(doc.raw) : null;
    return parsed && parsed.items.length ? chapterRallies(parsed.items, M.fps) : null;
  }, [doc, M.fps]);
  // Falls back to the candidates (and says so by the pressed button) when the match document has no rallies.
  const shown = source === "match" && matchRallies ? "match" : "pipeline";
  const ledger = shown === "match" && matchRallies ? matchRallies : M.rallies;
  const idLabel = { uncertain: "idUncertain", swap_candidate: "idSwap", resolved_manual: "idResolved", initialised: "idInitialised", lost: "idLost", recovered: "idRecovered", other: "idOther" } as const;

  return (
    <article aria-labelledby="report-h" className={s.fade}>
      <h1 id="report-h" className={s.title}>{t("reportTitle")}</h1>
      <p className={s.lead}>{t("reportLead")}</p>
      <p><span className={s.tagWarn}>{t("unvalidated")}</span></p>

      <dl className={r.figures}>{M.stats.map((st) => <Figure key={st.key} stat={st} />)}</dl>

      <Section id="ledger-h" title={t("ledgerTitle")} note={t("unvalidated")}
        aside={<>{t("ledgerWinner")}<br />{ledger.length} · {formatClock(M.durationSec)} · {M.frameCount} f</>}>
        {live && (
          <div className={r.sourceSwitch} role="group" aria-label={t("ledgerSource")}>
            <button className={s.btnGhost} aria-pressed={shown === "pipeline"} onClick={() => setSource("pipeline")}>{t("ledgerSourcePipeline")}</button>
            <button className={s.btnGhost} aria-pressed={shown === "match"} disabled={!matchRallies} onClick={() => setSource("match")}>{t("ledgerSourceMatch")}</button>
            {!matchRallies && <span className={s.note}>{doc == null ? t("loading") : t("ledgerSourceNone")}</span>}
          </div>
        )}
        <table className={r.table}>
          <thead>
            <tr><th scope="col">{t("ledgerRally")}</th><th scope="col">{t("ledgerStart")}</th><th scope="col">{t("ledgerEnd")}</th>
              <th scope="col">{t("ledgerShots")}</th><th scope="col">{t("ledgerCoverage")}</th><th scope="col">{t("ledgerWinner")}</th></tr>
          </thead>
          <tbody>
            {ledger.map((ra) => (
              <tr key={ra.index}>
                <th scope="row" data-label={t("ledgerRally")}>{ra.index}{ra.origin === "person" && <> <span className={s.tag}>■ {t("ledgerByPerson")}</span></>}</th>
                <td data-label={t("ledgerStart")}><Evi e={ra.start} /></td>
                <td data-label={t("ledgerEnd")}><Evi e={ra.end} /></td>
                <td data-label={t("ledgerShots")} className={s.mono}>{ra.shots ?? t("unavailable")}</td>
                <td data-label={t("ledgerCoverage")}>
                  {ra.coverageUnknown ? <span className={s.mono}>{t("unavailable")}</span> : <>
                    <span className={r.meter} aria-hidden><i style={{ width: `${ra.shuttleCoverage * 100}%` }} /></span>
                    <span className={s.mono}> {Math.round(ra.shuttleCoverage * 100)}%</span>
                  </>}
                </td>
                <td data-label={t("ledgerWinner")}>{ra.winner ? <PlayerMark id={ra.winner} /> : t("notEvaluated")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section id="court-h" title={t("courtTitle")} note={t("courtNote")} aside={<span className={s.tag}>{t("estimateTag")}</span>}>
        <label className={r.select}>
          {t("ledgerRally")}{" "}
          <select value={rally} onChange={(e) => setRally(Number(e.target.value))}>
            <option value={0}>{M.rallies.length} / {M.rallies.length}</option>
            {M.rallies.map((ra) => <option key={ra.index} value={ra.index}>{ra.index}</option>)}
          </select>
        </label>
        <CourtMap shots={shots} />
      </Section>

      <Section id="heat-h" title={t("heatTitle")} note={t("heatNote")} aside={<span className={s.tag}>{t("estimateTag")}</span>}>
        {noCourt ? <p className={s.note}>{t("liveNoCourt")}</p> : (
          <div className={r.pair}>
            {byPlayer.map(({ p, pts }) => <Heatmap key={p} points={pts} player={p} />)}
          </div>
        )}
      </Section>

      <Section id="move-h" title={t("movementTitle")} aside={<span className={s.tag}>{t("estimateTag")}</span>}>
        <div className={r.pair}>
          {roster.map((p) => {
            const mv = M.movement[p];
            if (!mv) return null;
            return (
              <div key={p} className={r.mv}>
                <PlayerMark id={p} />
                <dl className={r.mvList}>
                  <div><dt>{t("movementDistance")}</dt><dd>{mv.distanceM.value == null ? <span className={s.mono}>{t("unavailable")}</span> : <><span className={r.num2}>{mv.distanceM.value}</span> <span className={r.unit}>{mv.distanceM.unit}</span><br />{mv.distanceM.evidence && <Evi e={mv.distanceM.evidence} />}</>}</dd></div>
                  <div><dt>{t("movementPeakStep")}</dt><dd>{mv.peakStep.value == null ? <span className={s.mono}>{t("unavailable")}</span> : <><span className={r.num2}>{mv.peakStep.value}</span> <span className={r.unit}>{mv.peakStep.unit}</span><br />{mv.peakStep.evidence && <Evi e={mv.peakStep.evidence} />}</>}</dd></div>
                  <div><dt>{t("coverageLabel")}</dt><dd><span className={r.num2}>{Math.round(mv.coverage * 100)}%</span></dd></div>
                </dl>
                {mv.sparkline.length > 1 && <Sparkline values={mv.sparkline} label={`${t("movementTitle")} ${t(p.toLowerCase())}`} />}
              </div>
            );
          })}
        </div>
      </Section>

      <Section id="cal-h" title={t("calibrationTitle")}>
        <p className={s.mono}>{M.calibration.status === "estimated" ? t("calibrationEstimated") : t("unavailable")} · {t("calibrationError")}: {M.calibration.reprojectionErrorPx == null ? t("notEvaluated") : `${M.calibration.reprojectionErrorPx} px`}</p>
        <p className={s.mono}>{t("coverageLabel")}: {roster.map((p) => `${t(p.toLowerCase())} ${Math.round((M.coverage[p.toLowerCase() as "p1" | "p2" | "p3" | "p4"] ?? 0) * 100)}%`).join(" · ")} · {t("shuttle")} {Math.round(M.coverage.shuttle * 100)}%</p>
      </Section>

      <Section id="id-h" title={t("identityTitle")} aside={<OpenItemsLink className={r.openLink} />}>
        <ul className={r.events}>
          {M.identityEvents.map((ev) => (
            <li key={ev.id}>
              <Evi e={ev.evidence} /> <PlayerMark id={ev.player} />{" "}
              <span className={ev.kind === "resolved_manual" ? s.tag : s.tagWarn}>{ev.kind === "resolved_manual" ? "✓ " : "! "}{t(idLabel[ev.kind as keyof typeof idLabel] ?? idLabel.uncertain)}</span>{" "}
              <span className={s.mono}>{ev.confidence.toFixed(2)}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="log-h" title={t("shotLogTitle")} note={`${t("shotLogNote")} (${M.detections.length} ${t("rows")})`}>
        <DetectionLog />
      </Section>
    </article>
  );
}

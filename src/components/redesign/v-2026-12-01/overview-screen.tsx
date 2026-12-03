"use client";

import { useMemo } from "react";
import { statDisplay } from "../../../lib/redesign/format";
import type { IdentityEvent, Stat } from "../../../lib/redesign/mock/types";
import { useRoom } from "./store";
import { tr } from "./copy";
import { lateralSeries, rallyDuration, rosterOf } from "./logic";
import { PLAYER_DASH, PLAYER_KEY, PLAYER_VAR } from "./players";
import { KIND_KEY } from "./kinds";
import { Ev, PageHead, Panel, PlayerTag } from "./parts";
import dynamic from "next/dynamic";
import CourtMap from "./court";
import DensityTabs from "./density-tabs";
import Multiples from "./multiples";
import ShotMix from "./shot-mix";
import s from "./cutting-room.module.css";
import o from "./overview.module.css";

const Chart = dynamic(() => import("./chart"), { ssr: false, loading: () => <div className={s.skeleton} style={{ height: 200 }} aria-hidden /> });

const STAT_KEY: Record<string, string> = {
  rallies: "statRallies", shots: "statShots", longestRally: "statLongest",
  peakImageMotion: "statImageMotion", racketContact: "statRacket", shuttleSpeed: "statSpeed",
};

function StatTile({ stat }: { stat: Stat }) {
  const lang = useRoom((x) => x.lang);
  const missing = stat.value == null;
  const words = { unavailable: tr(lang, "unavailable"), notEvaluated: tr(lang, "notEvaluated") };
  const heuristic = !missing && !["rallies", "shots", "longestRally"].includes(stat.key);
  return (
    <div className={o.stat} data-missing={missing}>
      <dt>{tr(lang, STAT_KEY[stat.key])}</dt>
      <dd>
        <span className={missing ? o.missing : o.num}>{statDisplay(stat, words)}</span>
        {!missing && stat.unit && <span className={o.unit}>{stat.unit === "shots" ? tr(lang, "unitShots") : tr(lang, "unitPxS")}</span>}
      </dd>
      <div className={o.statFoot}>
        {stat.evidence ? <Ev e={stat.evidence} /> : <span className={s.mono}>—</span>}
        {stat.basis === "p99_step" && stat.largest && (
          <span className={o.basis}>
            {tr(lang, "peakBasis").replace("{n}", stat.largest.steps.toLocaleString(lang))}{" "}
            {tr(lang, "peakLargest").replace("{v}", stat.largest.value.toLocaleString(lang))} <Ev e={stat.largest.evidence} />
          </span>
        )}
        {heuristic && <span className={o.est}>{tr(lang, "estimateTag")}</span>}
      </div>
    </div>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

export default function OverviewScreen() {
  const { lang, match: m, live } = useRoom();
  const t = (k: string) => tr(lang, k);
  const series = useMemo(() => lateralSeries(m, 2), [m]);
  const roster = rosterOf(m);
  const chartSeries = useMemo(() => rosterOf(m).map((p) => ({ label: p, values: series.by[p] ?? [], color: PLAYER_VAR[p], dash: PLAYER_DASH[p] })), [series, m]);
  const legend = <div className={o.legendRow}>{roster.map((p) => <PlayerTag key={p} id={p} />)}</div>;
  const longest = Math.max(0.001, ...m.rallies.map(rallyDuration));
  const kind = (k: IdentityEvent["kind"]) => t(KIND_KEY[k]);
  const noCourt = live != null && !live.info.courtPlane;
  const distance = (st: Stat) => st.value == null
    ? <span className={o.missing}>{t("unavailable")}</span>
    : <>{st.value} m {st.evidence && <Ev e={st.evidence} />}</>;

  return (
    <>
      <PageHead title={t("overviewTitle")} lead={t("overviewLead")} />
      <p className={s.note} style={{ margin: "0 0 var(--sp-4)" }}><span className={`${s.chip} ${s.chipWarn}`}>{t("unvalidated")}</span></p>
      {live?.info.partialPlayers && <p className={s.note} style={{ margin: "0 0 var(--sp-4)" }}>{t("livePartial").replace("{n}", String(live.info.identities))}</p>}
      <dl className={o.stats}>{m.stats.map((st) => <StatTile key={st.key} stat={st} />)}</dl>

      <div className={o.bento}>
        <Panel className={o.c5} title={t("tileCourt")} id="t-court" chip={t("estimateTag")} chipWarn>
          <CourtMap />
          {legend}
          <p className={s.note}>{m.shots.length === 0 ? t("liveNoShots") : t("tileCourtNote")}</p>
        </Panel>

        <div className={`${o.c7} ${o.stack}`}>
          <Panel title={t("tileMovement")} id="t-move" chip={t("estimateTag")} chipWarn>
            {noCourt ? <p className={s.note} style={{ marginTop: 0 }}>{t("liveNoCourt")}</p> : (
              <>
                <Chart t={series.t} series={chartSeries} height={200} yRange={[0, 1]} linkPlayhead
                  summary={`${t("tileMovement")}: ${roster.map((p) => t(PLAYER_KEY[p])).join(", ")}`} />
                {legend}
                <p className={s.note}>{t("tileMovementNote")}</p>
              </>
            )}
          </Panel>
          <Panel title={t("tileDensity")} id="t-dens" chip={t("estimateTag")} chipWarn>
            {noCourt ? <p className={s.note} style={{ marginTop: 0 }}>{t("liveNoCourt")}</p> : <DensityTabs />}
          </Panel>
        </div>

        <Panel className={o.c4} title={t("tileCoverage")} id="t-cov">
          <div className={o.meter}>
            {[...roster.map((p) => [PLAYER_KEY[p], m.coverage[PLAYER_KEY[p] as "p1" | "p2" | "p3" | "p4"] ?? 0, PLAYER_VAR[p]] as const), ["laneMotion", m.coverage.shuttle, "var(--accent)"] as const].map(([k, v, c]) => (
              <div className={o.meterRow} key={k}>
                <span>{t(k === "laneMotion" ? "laneMotion" : k)}</span>
                <span className={o.meterTrack}><span className={o.meterFill} style={{ width: pct(v), background: c, display: "block" }} /></span>
                <span className={s.mono}>{pct(v)}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className={o.c4} title={t("tileCalibration")} id="t-cal" chip={t("estimateTag")} chipWarn>
          <dl className={o.kv}>
            <dt>{t("tileCalibration")}</dt><dd>{m.calibration.status === "estimated" ? t("calibrationValue") : t("unavailable")}</dd>
            <dt>{t("calibrationError")}</dt><dd>{t("notEvaluated")}</dd>
            {roster.map((p) => {
              const mv = m.movement[p];
              return [<dt key={`${p}t`}>{t("distance")} · {t(PLAYER_KEY[p])}</dt>, <dd key={`${p}d`}>{mv ? distance(mv.distanceM) : <span className={o.missing}>{t("unavailable")}</span>}</dd>];
            })}
          </dl>
        </Panel>

        <Panel className={o.c4} title={t("tileIdentity")} id="t-id">
          <ul className={o.idList}>
            {m.identityEvents.map((e) => (
              <li key={e.id} className={o.idItem}>
                <span><PlayerTag id={e.player} /> · {kind(e.kind)} <span className={s.mono}>({Math.round(e.confidence * 100)}%)</span></span>
                <Ev e={e.evidence} />
              </li>
            ))}
          </ul>
        </Panel>

        <Panel className={o.c12} title={t("tileMultiples")} id="t-multi" chip={t("estimateTag")} chipWarn>
          <p className={s.note} style={{ marginTop: 0 }}>{t("tileMultiplesNote")}</p>
          <Multiples />
        </Panel>

        <Panel className={o.c12} title={t("tileShotMix")} id="t-mix" chip={t("unvalidated")} chipWarn>
          <ShotMix />
        </Panel>

        <Panel className={o.c12} title={t("tileRallies")} id="t-rallies" chip={t("unvalidated")} chipWarn>
          <ol className={o.rallies}>
            {m.rallies.map((r) => (
              <li key={r.index} className={o.rally}>
                <span className={s.mono}>R{r.index}</span>
                <span className={o.rallyBar} role="img" aria-label={`${Math.round(rallyDuration(r))} s`}>
                  <span className={o.rallyBarFill} style={{ width: `${(rallyDuration(r) / longest) * 100}%` }} />
                </span>
                <span className={s.mono}>{r.shots == null ? t("notEvaluated") : `${r.shots} ${t("unitShots")}`}</span>
                <span>{r.winner ? <PlayerTag id={r.winner} /> : t("notEvaluated")}</span>
                <Ev e={r.start} />
              </li>
            ))}
          </ol>
        </Panel>
      </div>
    </>
  );
}

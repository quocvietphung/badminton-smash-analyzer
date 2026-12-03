"use client";

import { useMemo } from "react";
import { shotEvidenceCopy } from "@/lib/match/shot-classification";
import { useShallow } from "zustand/react/shallow";
import { formatClock } from "../../../lib/redesign/format";
import { SHOT_CLASSES } from "../../../lib/redesign/live/shots/rules";
import { percent, shotClassName } from "../../../lib/redesign/live/shots/copy";
import { plateOf, sharedExtent } from "../../../lib/redesign/live/shots/plates";
import EvaluationView from "../../../lib/redesign/live/shots/evaluation-view";
import type { ContactRow } from "../../../lib/redesign/live/contacts";
import { useAtlasData } from "./atlas";
import { filterPlates, labelCounts, personLabel, wallRows } from "./logic";
import { STATUS_FILTERS, useAtlas } from "./store";
import { tr } from "./copy";
import ExportPanel from "./export-panel";
import Plate from "./plate";
import s from "./atlas.module.css";

export const statusKey = (r: ContactRow) => (r.status === "confirmed" ? (r.source === "manual" ? "stAdded" : "stConfirmed") : "stCandidate");

export default function Wall() {
  const { lang, statusFilter, labelFilter, match, selected } = useAtlas(useShallow((x) => ({ lang: x.lang, statusFilter: x.statusFilter, labelFilter: x.labelFilter, match: x.match, selected: x.selected })));
  const { classification, sug, docState, raw } = useAtlasData();
  const evidenceText = shotEvidenceCopy(lang);
  const t = (k: string, v?: Record<string, string | number>) => tr(lang, k, v);

  const rows = useMemo(() => (sug.kind === "ready" ? wallRows(sug.contacts.rows) : []), [sug]);
  const aiLabelOf = (id: string): string | null => {
    const row = rows.find((r) => r.id === id);
    return (row ? classification.at(id, row.frame)?.best_guess_label : null)
      ?? (sug.kind === "ready" ? sug.suggestionFor(id)?.label ?? null : null);
  };
  const shuttle = sug.kind === "ready" ? sug.input.overlay.shuttle : null;
  const plates = useMemo(() => new Map(rows.map((r) => [r.id, shuttle ? plateOf(r.frame, shuttle) : null])), [rows, shuttle]);
  const extent = useMemo(() => sharedExtent([...plates.values()]), [plates]);
  const counts = labelCounts(rows, aiLabelOf);
  const shown = filterPlates(rows, statusFilter, labelFilter, aiLabelOf);
  const labelChips = ["all", ...SHOT_CLASSES.filter((c) => (counts[c] ?? 0) > 0), ...(counts.none > 0 ? ["none"] : [])];
  const chipName = (c: string) => (c === "all" ? t("fAll") : c === "none" ? t("fNone") : shotClassName(lang, c));

  return (
    <section aria-labelledby="atlas-h">
      <header className={s.head}>
        <div>
          <h1 id="atlas-h" className={s.h1}>{t("atlasTitle")}</h1>
          <p className={s.lead}>{t("atlasLead")}</p>
        </div>
      </header>
      <div aria-live="polite">
        {(sug.kind === "loading" || (docState === "loading" && raw == null)) && <div className={s.skeleton} role="status" aria-label={t("loading")}><span /><span /><span /></div>}
        {sug.kind === "unavailable" && <p className={s.callout} data-tone="warn" role="alert">{t("atlasUnreadable")}</p>}
        {sug.kind === "ready" && rows.length === 0 && <p className={s.callout} data-tone="info">{t("atlasNoContacts")}</p>}
      </div>
      {sug.kind === "ready" && rows.length > 0 && (
        <>
          <div className={s.filters}>
            <div role="group" aria-label={t("filterStatus")} className={s.chips}>
              <span className={s.filterName}>{t("filterStatus")}</span>
              {STATUS_FILTERS.map((f) => (
                <button key={f} type="button" className={s.chip} aria-pressed={statusFilter === f} onClick={() => useAtlas.getState().setStatusFilter(f)}>
                  {t(f === "all" ? "fAll" : f === "open" ? "fOpen" : "fPerson")}
                </button>
              ))}
            </div>
            <div role="group" aria-label={t("filterLabel")} className={s.chips}>
              <span className={s.filterName}>{t("filterLabel")}</span>
              {labelChips.map((c) => (
                <button key={c} type="button" className={s.chip} aria-pressed={labelFilter === c} onClick={() => useAtlas.getState().setLabelFilter(c)}>
                  {chipName(c)} <span className={s.count}>{counts[c] ?? 0}</span>
                </button>
              ))}
            </div>
          </div>
          <p className={s.meta} aria-live="polite">
            {t("atlasPlates", { n: shown.length })} · {extent == null ? t("scaleUnavailable") : t("scaleNote", { px: Math.round(extent) })}
          </p>
          <ul className={s.legend} aria-label={t("pathLegend")}>
            <li><svg width="28" height="8" aria-hidden><line x1="0" y1="4" x2="28" y2="4" className={s.lineBefore} /></svg> {t("pathLegendBefore")}</li>
            <li><svg width="28" height="8" aria-hidden><line x1="0" y1="4" x2="28" y2="4" className={s.lineAfter} /></svg> {t("pathLegendAfter")}</li>
          </ul>
          {shown.length === 0 ? <p className={s.callout} data-tone="info">{t("atlasNoPlates")}</p> : (
            <ul className={s.wall}>
              {shown.map((r) => {
                const estimate = classification.at(r.id, r.frame);
                const sg = sug.suggestionFor(r.id);
                const recommended = estimate?.best_guess_label ?? sg?.label;
                const mine = personLabel(r);
                const who = r.player ? match.players[r.player as "P1"]?.label ?? r.player : t("noPlayer");
                return (
                  <li key={r.id}>
                    <button type="button" className={s.plate} aria-current={selected === r.id ? "true" : undefined} onClick={() => useAtlas.getState().select(r.id)}
                      aria-label={`${formatClock(r.timeSec)}, ${t("frameWord")} ${r.frame}, ${who}. ${mine ? `${t("labelledBy")}: ${shotClassName(lang, mine)}` : recommended ? `${t("aiLabel")}: ${shotClassName(lang, recommended)}` : t("unlabelledPlate")}`}>
                      <Plate plate={plates.get(r.id) ?? null} extent={extent} noPath={t("noPath")} />
                      <span className={s.plateMeta}>
                        <span className={s.mono}>{formatClock(r.timeSec)} · {t("frameWord")} {r.frame}</span>
                        <span>{who} · {t(statusKey(r))}</span>
                        {mine ? <strong className={s.mine}>■ {t("labelledBy")}: {shotClassName(lang, mine)}</strong>
                          : recommended ? <span className={s.ai}>◇ {t("aiLabel")}: <b>{shotClassName(lang, recommended)}</b>{!estimate && sg?.confidence != null && <> · {percent(sg.confidence)}</>}</span>
                          : <span className={s.muted}>{t("fNone")}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {classification.data ? (
            <div className={s.row}>
              {(classification.busy || classification.failed || classification.data.records.some((r) => r.pose.reason === "not_computed")) && (
                <button type="button" className={s.btn} disabled={classification.busy} onClick={classification.refreshPose}>
                  {classification.busy ? evidenceText.building : evidenceText.build}
                </button>
              )}
              {classification.failed && <p className={s.small} role="status">{evidenceText.failed}</p>}
            </div>
          ) : <EvaluationView state={sug} lang={lang} classes={{ box: s.evalBox, text: s.small, table: s.table, mono: s.mono, details: s.details }} />}
          <ExportPanel lang={lang} jobId={sug.jobId} rows={rows} suggestionFor={sug.suggestionFor} classification={classification} raw={raw} />
        </>
      )}
    </section>
  );
}

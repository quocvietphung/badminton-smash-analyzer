"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { formatEvidence } from "../../../lib/redesign/format";
import type { Evidence, PlayerId } from "../../../lib/redesign/mock/types";
import { useRoom } from "./store";
import { tr } from "./copy";
import { PageHead, Panel, PlayerTag } from "./parts";
import { rosterOf } from "./logic";
import { PLAYER_KEY } from "./players";
import { filterDetections, filterShots, LOW_CONFIDENCE, lowConfidenceShare, nextRowIndex, rowNearFrame, type LogFilter, type LogTab, type PlayerFilter } from "./log-logic";
import s from "./cutting-room.module.css";
import x from "./log.module.css";

interface Row { key: string; ev: Evidence; player: PlayerId; detail: string; confidence: number | null }
const ROW_H = 40;

/** Virtualised evidence log. TanStack Virtual renders only the visible rows, as Grafana's tables do. */
export default function LogScreen() {
  const { lang, frame, setFrame, setScreen, match } = useRoom();
  const t = (k: string) => tr(lang, k);
  const [tab, setTab] = useState<LogTab>("detections");
  const [player, setPlayer] = useState<PlayerFilter>("all");
  const [lowOnly, setLowOnly] = useState(false);
  const [active, setActive] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);

  const filter: LogFilter = useMemo(() => ({ player, lowOnly: tab === "detections" && lowOnly }), [player, lowOnly, tab]);
  const rows: Row[] = useMemo(() => {
    if (tab === "shots") {
      return filterShots(match, filter).map((sh) => ({
        key: sh.id, ev: sh.evidence, player: sh.player, confidence: null,
        detail: `${t("logShotDetail").replace("{r}", String(sh.rally)).replace("{n}", String(sh.indexInRally))} · ${sh.imageMotionPxPerSec == null ? t("unavailable") : t("logImageMotion").replace("{v}", String(Math.round(sh.imageMotionPxPerSec)))}`,
      }));
    }
    return filterDetections(match, filter).map((d) => ({
      key: `${d.player}-${d.frame}`, ev: { timeSec: d.timeSec, frame: d.frame }, player: d.player, confidence: d.confidence,
      detail: `${d.x.toFixed(2)}, ${d.y.toFixed(2)}`,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, filter, lang, match]);
  const share = tab === "detections" ? lowConfidenceShare(filterDetections(match, { player, lowOnly: false })) : null;

  // eslint-disable-next-line react-hooks/incompatible-library -- the virtualizer is only read in this component
  const virt = useVirtualizer({ count: rows.length, getScrollElement: () => scroller.current, estimateSize: () => ROW_H, overscan: 8, scrollPaddingStart: 32 });

  // Follow the shared playhead when the list or the playhead changes.
  useEffect(() => {
    const i = rowNearFrame(rows.map((r) => r.ev.frame), frame);
    if (i >= 0) { setActive(i); virt.scrollToIndex(i, { align: "center" }); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const open = (r: Row) => { setFrame(r.ev.frame); setScreen("workbench"); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && rows[active]) { e.preventDefault(); open(rows[active]); return; }
    const n = nextRowIndex(active, e.key, rows.length);
    if (n !== active) { e.preventDefault(); setActive(n); virt.scrollToIndex(n, { align: "auto" }); }
  };

  return (
    <>
      <PageHead title={t("logTitle")} lead={t("logLead")} />
      <Panel title={t("logTitle")} chip={t("unvalidated")} chipWarn id="log-panel">
        <div className={x.bar}>
          <div className={s.seg} role="group" aria-label={t("logTitle")}>
            {(["detections", "shots"] as LogTab[]).map((k) => (
              <button key={k} className={s.segBtn} aria-pressed={tab === k} onClick={() => { setTab(k); setActive(0); }}>
                {t(k === "shots" ? "logTabShots" : "logTabDetections")}
              </button>
            ))}
          </div>
          <div className={s.seg} role="group" aria-label={t("logPlayer")}>
            {(["all", ...rosterOf(match)] as PlayerFilter[]).map((k) => (
              <button key={k} className={s.segBtn} aria-pressed={player === k} onClick={() => setPlayer(k)}>
                {k === "all" ? t("logAll") : t(PLAYER_KEY[k])}
              </button>
            ))}
          </div>
          {tab === "detections" && (
            <label className={x.check}><input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />{t("logLowOnly")}</label>
          )}
          <span className={x.count} role="status">{rows.length.toLocaleString(lang)} {t("logRows")}{share != null ? ` · ${t("logLowShare")} ${share > 0 && share < 0.01 ? "<1" : Math.round(share * 100)}%` : ""}</span>
        </div>
        <div ref={scroller} className={x.scroller} tabIndex={0} onKeyDown={onKey} role="grid" aria-label={t("logTitle")} aria-rowcount={rows.length + 1}
          aria-describedby="log-hint" aria-activedescendant={rows[active] ? `log-row-${rows[active].key}` : undefined}>
          <div role="row" aria-rowindex={1} className={x.head}>
            <span role="columnheader">{t("logColEvidence")}</span>
            <span role="columnheader">{t("logColPlayer")}</span>
            <span role="columnheader">{t("logColDetail")}</span>
            <span role="columnheader">{t("logColConfidence")}</span>
          </div>
          {rows.length === 0 ? <p className={x.empty}>{t("logEmpty")}</p> : (
            <div role="rowgroup" className={x.inner} style={{ height: virt.getTotalSize() }}>
              {virt.getVirtualItems().map((v) => {
                const r = rows[v.index];
                const low = r.confidence != null && r.confidence < LOW_CONFIDENCE;
                return (
                  <div key={r.key} ref={virt.measureElement} data-index={v.index} id={`log-row-${r.key}`} role="row" aria-rowindex={v.index + 2} aria-selected={v.index === active}
                    className={x.row} style={{ transform: `translateY(${v.start}px)`, top: 0 }}
                    onClick={() => { setActive(v.index); open(r); }} title={t("logOpen")}>
                    <span role="gridcell" className={`${x.cell} ${x.mono}`}>{formatEvidence(r.ev)}</span>
                    <span role="gridcell" className={x.cell}><PlayerTag id={r.player} /></span>
                    <span role="gridcell" className={`${x.cell} ${x.mono}`}>{r.detail}</span>
                    <span role="gridcell" className={x.cell}>
                      {r.confidence == null ? <span className={s.mono}>{t("notEvaluated")}</span> : (
                        <span className={x.conf}>
                          <span className={x.meter} aria-hidden><span className={`${x.meterFill} ${low ? x.meterLow : ""}`} style={{ width: `${r.confidence * 100}%` }} /></span>
                          <span className={`${x.mono} ${low ? x.low : ""}`}>{r.confidence.toFixed(2)}</span>
                          {low && <span className={x.lowTag}><AlertTriangle size={13} aria-hidden /><span className={x.lowWord}>{t("logLowChip")}</span><span className={x.srOnly}>{t("logLowChip")}</span></span>}
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <p className={x.hint} id="log-hint">{t("logHint")} {t("logVirtual")}</p>
      </Panel>
    </>
  );
}

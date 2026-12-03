"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef } from "react";
import type { Virtualizer } from "@tanstack/react-virtual";
import { formatClock } from "../../../lib/redesign/format";
import { useAlmanac } from "./store";
import { tr } from "./copy";
import { PlayerMark } from "./parts";
import r from "./report.module.css";

const ROW = 36;

/** Virtualised detection log (TanStack Virtual). Rows follow the shared playhead. */
export default function DetectionLog() {
  const { lang, frame, setFrame, match: M } = useAlmanac();
  const ref = useRef<HTMLDivElement>(null);
  const rows = M.detections;
  // TanStack Virtual returns unmemoisable functions; the React Compiler lint rule warns, and nothing here is memoised.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virt = useVirtualizer({ count: rows.length, getScrollElement: () => ref.current, estimateSize: () => ROW, overscan: 8 });
  const t = (k: string) => tr(lang, k);

  // The last row at or before the playhead (rows are sorted by frame).
  let current = 0;
  for (let lo = 0, hi = rows.length - 1; lo <= hi;) { const mid = (lo + hi) >> 1; if (rows[mid].frame <= frame) { current = mid; lo = mid + 1; } else hi = mid - 1; }
  const virtRef = useRef<Virtualizer<HTMLDivElement, Element> | null>(null);
  useEffect(() => { virtRef.current = virt; });
  useEffect(() => { virtRef.current?.scrollToIndex(current, { align: "auto" }); }, [current]);

  return (
    <div role="table" aria-label={t("shotLogTitle")} aria-rowcount={rows.length + 1} className={r.log}>
      <div role="row" className={r.logHead}>
        <span role="columnheader">{t("colFrame")}</span><span role="columnheader">{t("colTime")}</span><span role="columnheader">{t("colPlayer")}</span>
        <span role="columnheader">{t("colPos")}</span><span role="columnheader">{t("colConf")}</span>
      </div>
      <div ref={ref} className={r.logBody} tabIndex={0} aria-label={`${t("shotLogTitle")} (${rows.length} ${t("rows")})`}>
        <div style={{ height: virt.getTotalSize(), position: "relative" }}>
          {virt.getVirtualItems().map((vi) => {
            const d = rows[vi.index];
            return (
              <div key={vi.key} role="row" aria-rowindex={vi.index + 2} className={r.logRow} data-current={vi.index === current || vi.index === current + 1}
                style={{ transform: `translateY(${vi.start}px)`, height: ROW }} onClick={() => setFrame(d.frame)}>
                <span role="cell" className={r.mono}>f{d.frame}</span>
                <span role="cell" className={r.mono}>{formatClock(d.timeSec)}</span>
                <span role="cell"><PlayerMark id={d.player} /></span>
                <span role="cell" className={r.mono}>{d.x.toFixed(2)}, {d.y.toFixed(2)}</span>
                <span role="cell" className={r.mono}>{d.confidence.toFixed(2)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

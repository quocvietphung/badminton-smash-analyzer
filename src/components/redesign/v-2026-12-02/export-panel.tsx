"use client";

import { useShallow } from "zustand/react/shallow";
import { useMemo } from "react";
import { Download, FileCheck2, FileSpreadsheet } from "lucide-react";
import { artifactUrl, correctionsUrl, LOCAL_AI_PROXY_BASE, sourceVideoUrl } from "@/lib/local-ai/client";
import { groundTruthFrom, groundTruthName } from "../../../lib/redesign/live/ground-truth";
import { saveText } from "../../../lib/redesign/live/files";
import { EXPORT_GROUPS, rundown, rundownCsv } from "./feed-logic";
import { useMatchDoc } from "./use-match-doc";
import { useCourtside, usesMatchChapters, watchMatchOf } from "./store";
import { tr } from "./copy";
import x from "./screens.module.css";

/**
 * The files of the analysis on screen, by role: the backend's own files read-only through the local proxy (raw
 * outputs are never edited; derived files are rebuilt from raw + corrections), the saved corrections, and a rundown
 * CSV made in this browser. Plain-file export as in VIA (BSD-2-Clause, idea only).
 */
export default function ExportPanel() {
  const { lang, live, match, fromMatch } = useCourtside(useShallow((x) => ({ lang: x.lang, live: x.live, match: watchMatchOf(x), fromMatch: usesMatchChapters(x) })));
  const t = (k: string) => tr(lang, k);
  const csv = useMemo(() => (live ? rundownCsv(rundown(match), live.jobId, fromMatch ? "match" : "pipeline") : ""), [live, match, fromMatch]);
  const { doc } = useMatchDoc(live?.jobId ?? null);
  // The summary is built with a fixed time; the file gets the real export time when it is saved.
  const truth = useMemo(() => (live && doc.raw ? groundTruthFrom(doc.raw, live.jobId, "") : null), [live, doc.raw]);
  if (!live) return null;
  const saveTruth = () => {
    const fresh = groundTruthFrom(doc.raw, live.jobId, new Date().toISOString());
    if (fresh) saveText(groundTruthName(live.jobId), JSON.stringify(fresh.payload, null, 2), "application/json");
  };
  const job8 = live.jobId.slice(0, 8);
  return (
    <section className={x.panel} aria-labelledby="cs-export-h">
      <h2 id="cs-export-h" className={x.panelTitle}>{t("exportTitle")}: {live.name}</h2>
      <p className={x.muted}>{t("exportLead")}</p>
      <div className={x.exportGrid}>
        {EXPORT_GROUPS.map((g) => (
          <div key={g.id} className={x.exportGroup} data-role={g.id}>
            <h3>{t(`export_${g.id}`)}</h3>
            <p className={x.muted}>{t(`export_${g.id}_note`)}</p>
            <ul>
              {g.files.map((f) => (
                <li key={f}>
                  <a href={artifactUrl(LOCAL_AI_PROXY_BASE, live.jobId, f)} download={`${job8}-${f}`} className={x.fileLink}>
                    <Download size={14} aria-hidden /> <span className={x.mono}>{f}</span>
                  </a>
                </li>
              ))}
              {g.id === "video" && (
                <li>
                  <a href={sourceVideoUrl(LOCAL_AI_PROXY_BASE, live.jobId)} download={`${job8}-source`} className={x.fileLink}>
                    <Download size={14} aria-hidden /> <span className={x.mono}>{t("exportSource")}</span>
                  </a>
                </li>
              )}
            </ul>
          </div>
        ))}
        <div className={x.exportGroup} data-role="corrections">
          <h3>{t("export_corrections")}</h3>
          <p className={x.muted}>{t("export_corrections_note")}</p>
          <ul>
            <li>
              <a href={correctionsUrl(LOCAL_AI_PROXY_BASE, live.jobId)} download={`${job8}-corrections.json`} className={x.fileLink}>
                <Download size={14} aria-hidden /> <span className={x.mono}>corrections.json</span>
              </a>
            </li>
          </ul>
        </div>
        <div className={x.exportGroup} data-role="made">
          <h3>{t("export_made")}</h3>
          <p className={x.muted}>{t("export_made_note")}</p>
          <ul>
            <li>
              <button type="button" className={x.fileLink} onClick={() => saveText(`courtside-${job8}-rundown.csv`, csv, "text/csv")}>
                <FileSpreadsheet size={14} aria-hidden /> <span className={x.mono}>rundown.csv</span> <span className={x.muted}>({match.rallies.length} {t("exportRows")})</span>
              </button>
            </li>
            <li>
              <button type="button" className={x.fileLink} onClick={saveTruth} disabled={!truth || doc.state !== "ready"}>
                <FileCheck2 size={14} aria-hidden /> <span className={x.mono}>ground-truth.json</span>
              </button>
              {doc.state === "loading" && !truth && <p className={x.muted}>{t("loading")}</p>}
              {doc.state !== "loading" && !truth && <p className={x.muted}>{t("gtUnavailable")}</p>}
              {truth && (
                <p className={x.muted}>
                  {t("gtSummary")
                    .replace("{r}", String(truth.summary.rallies)).replace("{c}", String(truth.summary.confirmed))
                    .replace("{x}", String(truth.summary.rejected)).replace("{o}", String(truth.summary.candidates))
                    .replace("{l}", String(truth.summary.labels)).replace("{h}", String(truth.summary.hitFrames))}
                </p>
              )}
            </li>
          </ul>
          <p className={x.muted}>{t("gtNote")}</p>
        </div>
      </div>
      <p className={x.muted}>{t("exportLocal")}</p>
    </section>
  );
}

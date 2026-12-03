"use client";

import { useMemo } from "react";
import { Download } from "lucide-react";
import { shotEvidenceCopy, type useShotClassification } from "@/lib/match/shot-classification";
import { artifactUrl, LOCAL_AI_PROXY_BASE } from "@/lib/local-ai/client";
import { EXPORT_GROUPS, saveText } from "../../../lib/redesign/live/files";
import { groundTruthFrom, groundTruthName } from "../../../lib/redesign/live/ground-truth";
import type { ContactRow } from "../../../lib/redesign/live/contacts";
import type { Suggestion } from "../../../lib/redesign/live/shots/suggest";
import type { Lang } from "../../../lib/redesign/format";
import { shotCsv, shotCsvName } from "./export";
import { tr } from "./copy";
import s from "./atlas.module.css";

/** Files made in the browser (shot table, ground truth) and the backend's own files, read-only through the proxy. */
export default function ExportPanel({ lang, jobId, rows, suggestionFor, classification, raw }: { lang: Lang; jobId: string; rows: readonly ContactRow[]; suggestionFor: (id: string) => Suggestion | null; classification: ReturnType<typeof useShotClassification>; raw: unknown }) {
  const t = (k: string, v?: Record<string, string | number>) => tr(lang, k, v);
  const truth = useMemo(() => (raw == null ? null : groundTruthFrom(raw, jobId, new Date().toISOString())), [raw, jobId]);
  return (
    <section className={s.runPanel} aria-labelledby="export-h">
      <h2 id="export-h" className={s.h2}>{t("exportTitle")}</h2>
      <p className={s.small}>{t("exportLead")}</p>
      <div className={s.row}>
        {classification.data && (
          <button type="button" className={s.btn} onClick={() => saveText(`smashlab-shot-evidence-${jobId}.json`, JSON.stringify(classification.data, null, 2), "application/json")}>
            <Download size={15} aria-hidden /> {shotEvidenceCopy(lang).export}
          </button>
        )}
        <button type="button" className={s.btn} onClick={() => saveText(shotCsvName(jobId), shotCsv(jobId, rows, suggestionFor, classification.at), "text/csv")}>
          <Download size={15} aria-hidden /> {t("exportCsv")} · {t("exportRows", { n: rows.length })}
        </button>
        <button type="button" className={s.btn} disabled={!truth} onClick={() => truth && saveText(groundTruthName(jobId), `${JSON.stringify(truth.payload, null, 2)}\n`, "application/json")}>
          <Download size={15} aria-hidden /> {t("exportTruth")}
        </button>
      </div>
      <p className={s.small}>{truth ? t("exportTruthSummary", { labels: truth.summary.labels, confirmed: truth.summary.confirmed, rallies: truth.summary.rallies }) : t("exportTruthNone")}</p>
      <h3 className={s.h3}>{t("exportFiles")}</h3>
      <ul className={s.fileList}>
        {EXPORT_GROUPS.flatMap((g) => g.files).map((f) => (
          <li key={f}><a href={artifactUrl(LOCAL_AI_PROXY_BASE, jobId, f)} download={f} className={s.mono}>{f}</a></li>
        ))}
      </ul>
    </section>
  );
}

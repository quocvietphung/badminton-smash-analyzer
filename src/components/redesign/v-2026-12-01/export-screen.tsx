"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileCheck2 } from "lucide-react";
import { artifactUrl, correctionsUrl, LOCAL_AI_PROXY_BASE, type LocalAiArtifactName } from "@/lib/local-ai/client";
import type { LiveSource } from "../../../lib/redesign/live/adapter";
import { loadMatchDocument } from "../../../lib/redesign/live/corrections-client";
import { groundTruthFrom, groundTruthName } from "../../../lib/redesign/live/ground-truth";
import { useRoom } from "./store";
import { tr } from "./copy";
import { buildExportFiles, byteLength, formatBytes, type ExportFile } from "./export-logic";
import { PageHead, Panel } from "./parts";
import s from "./cutting-room.module.css";
import x from "./export.module.css";

const NOTE: Record<ExportFile["id"], string> = { raw: "exportRawNote", corrections: "exportCorrNote", derived: "exportDerivedNote", shots: "exportShotsNote" };

/** Saves text as a file from the browser. No request is made. */
function saveText(file: ExportFile) {
  const url = URL.createObjectURL(new Blob([file.text], { type: `${file.mime};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The files the backend wrote for this analysis, read-only. Downloading them goes through the local proxy only. */
const LIVE_FILES: LocalAiArtifactName[] = [
  "annotated.mp4", "analysis.json", "results.json", "rallies.json", "shots.json",
  "identity_events.json", "player_tracks.json", "shuttle_trajectory.json", "metrics.json",
];

/**
 * ground-truth.json for the open analysis: a person's decisions only, built by the studio's own builder from the match
 * document (shared `live/ground-truth.ts`). Unavailable when the match document cannot be read.
 */
function GroundTruthItem({ live }: { live: LiveSource }) {
  const lang = useRoom((x) => x.lang);
  const t = (k: string) => tr(lang, k);
  const [doc, setDoc] = useState<{ jobId: string; raw: unknown; ok: boolean } | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    loadMatchDocument(live.jobId, ctrl.signal).then(
      (raw) => setDoc({ jobId: live.jobId, raw, ok: true }),
      () => { if (!ctrl.signal.aborted) setDoc({ jobId: live.jobId, raw: null, ok: false }); },
    );
    return () => ctrl.abort();
  }, [live.jobId]);
  const held = doc?.jobId === live.jobId ? doc : null;
  const truth = held?.ok ? groundTruthFrom(held.raw, live.jobId, "") : null;
  const save = () => {
    const fresh = held?.ok ? groundTruthFrom(held.raw, live.jobId, new Date().toISOString()) : null;
    if (fresh) saveText({ id: "corrections", name: groundTruthName(live.jobId), mime: "application/json", text: JSON.stringify(fresh.payload, null, 2), rows: fresh.payload.shots.length });
  };
  return (
    <li>
      <span className={s.mono}>ground-truth.json</span>
      <button type="button" className={s.btn} onClick={save} disabled={!truth}>
        <FileCheck2 size={14} aria-hidden /> {t("exportDownload")}
      </button>
      <span className={`${s.note} ${x.liveNote}`}>
        {!held ? t("crGtLoading") : !truth ? t("crGtUnavailable") : t("crGtSummary")
          .replace("{r}", String(truth.summary.rallies)).replace("{c}", String(truth.summary.confirmed))
          .replace("{o}", String(truth.summary.candidates)).replace("{x}", String(truth.summary.rejected))
          .replace("{l}", String(truth.summary.labels)).replace("{h}", String(truth.summary.hitFrames))}
      </span>
    </li>
  );
}

function LiveExport({ live }: { live: LiveSource }) {
  const lang = useRoom((x) => x.lang);
  const t = (k: string) => tr(lang, k);
  return (
    <>
      <PageHead title={t("exportTitle")} lead={t("liveExportLead")} />
      <Panel title={live.name} id="ex-live" chip={live.jobId}>
        <ul className={x.liveList}>
          {LIVE_FILES.map((name) => (
            <li key={name}>
              <span className={s.mono}>{name}</span>
              <a className={s.btn} href={artifactUrl(LOCAL_AI_PROXY_BASE, live.jobId, name)} download={`${live.jobId}-${name}`}>
                <Download size={14} aria-hidden /> {t("exportDownload")}
              </a>
            </li>
          ))}
          <li>
            <span className={s.mono}>corrections.json</span>
            <a className={s.btn} href={correctionsUrl(LOCAL_AI_PROXY_BASE, live.jobId)} download={`${live.jobId}-corrections.json`}>
              <Download size={14} aria-hidden /> {t("exportDownload")}
            </a>
          </li>
          <GroundTruthItem live={live} />
        </ul>
        <p className={s.note}>{t("liveCorrectionsNote")}</p>
      </Panel>
    </>
  );
}

export default function ExportScreen() {
  const { lang, corrections, match, live } = useRoom();
  const [saved, setSaved] = useState<string | null>(null);
  const t = (k: string) => tr(lang, k);
  const files = useMemo(() => buildExportFiles(match, corrections), [match, corrections]);
  // With a local analysis open, the raw files are the backend's own; a file rebuilt here would not be raw output.
  if (live) return <LiveExport live={live} />;
  return (
    <>
      <PageHead title={t("exportTitle")} lead={t("exportLead")} />
      <p className={s.note} style={{ margin: "0 0 var(--sp-4)" }}>
        <span className={`${s.chip} ${s.chipWarn}`}>{t("unvalidated")}</span>{" "}
        <span className={s.mono}>{corrections.length} {t("exportCorrCount")}</span>
      </p>
      <div className={x.grid}>
        {files.map((f) => (
          <Panel key={f.id} title={f.name} id={`ex-${f.id}`} chip={`${f.rows} ${t("exportRows")} · ${formatBytes(byteLength(f.text))}`}>
            <p className={s.note} style={{ marginTop: 0 }}>{t(NOTE[f.id])}</p>
            <details className={x.preview}>
              <summary>{t("exportPreview")}</summary>
              <pre tabIndex={0} aria-label={`${f.name}: ${t("exportPreview")}`}>{f.text.split("\n").slice(0, 10).join("\n")}</pre>
            </details>
            <button className={`${s.btn} ${s.btnPrimary}`} onClick={() => { saveText(f); setSaved(f.name); }}>
              <Download size={14} aria-hidden /> {t("exportDownload")}
            </button>
          </Panel>
        ))}
      </div>
      <p className={s.note} role="status">{saved ? `${t("exportDone")} ${saved}` : ""}</p>
    </>
  );
}

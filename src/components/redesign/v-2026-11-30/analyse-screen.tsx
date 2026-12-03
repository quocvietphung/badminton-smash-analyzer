"use client";

import { useEffect, useRef, useState } from "react";
import LiveAnalyse from "./live-analyse";
import { useAlmanac } from "./store";
import { tr } from "./copy";
import s from "./shell.module.css";
import a from "./analyse.module.css";

const SAMPLES = [{ id: "A", key: "sampleA" }, { id: "B", key: "sampleB" }];
const STAGES = ["stageDetect", "stageTrack", "stageIdentity", "stageExport"];

/** Stage index and fraction for a 0..1 progress value. Pure, so it can be reasoned about. */
export function stageOf(progress: number): number {
  return Math.min(STAGES.length - 1, Math.floor(progress * STAGES.length));
}

/** The design-study simulation, shown only when the local backend does not answer. */
function MockAnalyse() {
  const { lang, setScreen } = useAlmanac();
  const t = (k: string) => tr(lang, k);
  const [sample, setSample] = useState("A");
  const [fileName, setFileName] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const start = () => {
    if (timer.current) clearInterval(timer.current);
    setProgress(0);
    timer.current = setInterval(() => {
      setProgress((p) => {
        const next = (p ?? 0) + 0.04;
        if (next >= 1) { if (timer.current) clearInterval(timer.current); return 1; }
        return next;
      });
    }, 220);
  };
  const running = progress !== null && progress < 1;
  const done = progress === 1;
  const stage = progress === null ? -1 : stageOf(progress);

  return (
    <section aria-labelledby="analyse-h" className={s.fade}>
      <h1 id="analyse-h" className={s.title}>{t("analyseTitle")}</h1>
      <p className={s.lead}>{t("analyseLead")}</p>

      <fieldset className={a.fieldset} disabled={running}>
        <legend className={s.h2}>{t("sampleHeading")}</legend>
        {SAMPLES.map((sm) => (
          <label key={sm.id} className={a.sample} data-on={sample === sm.id && !fileName}>
            <input type="radio" name="sample" checked={sample === sm.id && !fileName} onChange={() => { setSample(sm.id); setFileName(null); }} />
            <span className={a.sampleId} aria-hidden>{sm.id}</span>
            <span>{t(sm.key)}</span>
          </label>
        ))}
        <label className={a.drop}>
          <span>{fileName ?? t("upload")}</span>
          <input type="file" accept="video/*" className={a.file} onChange={(e) => setFileName(e.target.files?.[0]?.name ?? null)} />
        </label>
        <p className={s.note}>{t("uploadNote")}</p>
      </fieldset>

      <div className={a.actions}>
        <button className={s.btn} onClick={start} disabled={running}>{done ? t("restart") : t("start")}</button>
        {done && <button className={s.btnGhost} onClick={() => setScreen("report")}>{t("navReport")} →</button>}
      </div>

      {progress !== null && (
        <div className={a.progress} aria-live="polite">
          <div className={a.bar} role="progressbar" aria-label={t("progressLabel")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
            <div className={a.fill} style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <ol className={a.stages}>
            {STAGES.map((k, i) => (
              <li key={k} data-state={i < stage || done ? "done" : i === stage ? "active" : "todo"}>
                <span className={a.mark} aria-hidden>{i < stage || done ? "✓" : i === stage ? "…" : "·"}</span> {t(k)}
              </li>
            ))}
          </ol>
          <p className={s.note}>{t("progressLabel")}: {Math.round(progress * 100)}%</p>
        </div>
      )}
    </section>
  );
}

/** Real by default: the backend's samples and uploads; the simulation only when the backend does not answer. */
export default function AnalyseScreen() {
  const [offline, setOffline] = useState(false);
  return offline ? <MockAnalyse /> : <LiveAnalyse onOffline={() => setOffline(true)} />;
}

"use client";

import { useEffect, useState } from "react";
import {
  checkUpload, DEFAULT_MAX_UPLOAD_BYTES, FAIL_KEY, firstAvailable, remainingSec, RUN_MODES, STAGES, START_ERROR_KEY, stageStates,
  type JobBody, type RunMode, type SampleView, type UploadCheck,
} from "../../../lib/redesign/live/ingest";
import { lookupFileSession, lookupSampleSession } from "../../../lib/redesign/live/load";
import { useStartGate } from "../../../lib/redesign/live/use-start-gate";
import StartOfferCard from "../../../lib/redesign/live/start-offer";
import { sessText } from "../../../lib/redesign/live/sessions-copy";
import { loadLiveAnalysis } from "../../../lib/redesign/live/load";
import { errorCode, fetchLimits, fetchSamples, sampleThumb, startSample, startUpload } from "../../../lib/redesign/live/ingest-client";
import { useAlmanac } from "./store";
import { tr } from "./copy";
import s from "./shell.module.css";
import a from "./analyse.module.css";

const STAGE_KEY: Record<string, string> = { probe: "ingStageProbe", background: "ingStageBackground", analyse: "ingStageAnalyse", refine: "ingStageRefine", analytics: "ingStageAnalytics", done: "ingStageDone" };
const MODE_KEY: Record<RunMode, string> = { auto: "ingModeAuto", singles: "ingModeSingles", doubles: "ingModeDoubles" };
const MARK = { done: "✓", running: "…", failed: "✕", waiting: "·" } as const;
const clock = (sec: number | null) => (sec == null ? "—" : `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`);

/**
 * Analyse for real, in the Almanac's paper style: the backend's samples with licence and attribution, an upload to the
 * local backend only (the studio's ticket path), and the job's real stages. Following the job happens in the shell.
 */
export default function LiveAnalyse({ onOffline }: { onOffline: () => void }) {
  const { lang, run, setRun, openLive, setScreen } = useAlmanac();
  const t = (k: string) => tr(lang, k);
  const gate = useStartGate();
  const [samples, setSamples] = useState<SampleView[] | null>(null);
  const [maxBytes, setMaxBytes] = useState(DEFAULT_MAX_UPLOAD_BYTES);
  const [maxSec, setMaxSec] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [mode, setMode] = useState<RunMode>("auto");
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<UploadCheck | null>(null);
  const [sending, setSending] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchSamples(ctrl.signal).then((list) => setSamples(list), () => { if (!ctrl.signal.aborted) onOffline(); });
    fetchLimits(ctrl.signal).then((l) => { if (l && !ctrl.signal.aborted) { setMaxBytes(l.maxBytes); setMaxSec(l.maxDurationSec); } });
    return () => ctrl.abort();
  }, [onOffline]);

  const selected = picked ?? (samples ? firstAvailable(samples) : null);
  const sample = samples?.find((x) => x.id === selected) ?? null;
  const active = run != null && !run.failed && !run.ready;
  const busy = sending != null || active || gate.checking;
  const started = (job: JobBody) => setRun({ jobId: job.job_id, view: null, pollError: false, ready: null, readyMatch: null, failed: false });
  const failed = (e: unknown, key: string) => {
    const { code, message } = errorCode(e);
    const k = code ? START_ERROR_KEY[code] : undefined;
    setFormError(`${t(k ?? key)}${message && !k ? ` (${code}: ${message})` : ""}`);
  };
  const sendSample = async () => {
    if (!sample) return;
    setFormError(null); setSending(0);
    try { started(await startSample(sample.id, mode)); } catch (e) { failed(e, "ingErrStart"); } finally { setSending(null); }
  };
  const sendUpload = async () => {
    if (!file || !check?.ok) return;
    setFormError(null); setSending(0);
    try { started(await startUpload(file, setSending)); setFile(null); setCheck(null); } catch (e) { failed(e, "ingErrUpload"); } finally { setSending(null); }
  };
  // One analysis per video: a video that already has a session first offers "Open the analysis" and "Run again".
  const runSample = () => { if (sample) void gate.gate(() => lookupSampleSession(sample.id), sendSample); };
  const runUpload = () => { if (file && check?.ok) void gate.gate(() => lookupFileSession(file), sendUpload); };
  const openExisting = async (jobId: string, name: string) => {
    gate.dismiss(); setFormError(null);
    const r = await loadLiveAnalysis(jobId, name).catch(() => null);
    if (!r || !r.ok) { setFormError(t("liveOpenFailed")); return; }
    openLive(r.source, r.match); setScreen("evidence");
  };

  const pick = async (f: File | null) => {
    setFile(f); setCheck(null); setFormError(null);
    if (f) setCheck(checkUpload({ name: f.name, type: f.type, size: f.size }, new Uint8Array(await f.slice(0, 16).arrayBuffer()), maxBytes));
  };

  const view = run?.view ?? null;
  const states = view ? stageStates(view.stage, view.phase) : STAGES.map(() => "waiting" as const);
  const pct = view ? Math.round(view.progress * 100) : 0;
  const left = view?.phase === "running" ? remainingSec(view.progress, view.elapsedSec) : null;

  return (
    <section aria-labelledby="analyse-h" className={s.fade}>
      <h1 id="analyse-h" className={s.title}>{t("analyseTitle")}</h1>
      <p className={s.lead}>{t("ingLead")}</p>

      <fieldset className={a.fieldset} disabled={busy}>
        <legend className={s.h2}>{t("sampleHeading")}</legend>
        {samples === null && <p className={s.note} aria-live="polite">{t("loading")}</p>}
        {samples?.length === 0 && <p className={s.note}>{t("ingNoSamples")}</p>}
        {samples?.map((sm) => (
          <label key={sm.id} className={a.sample} data-on={selected === sm.id} data-missing={!sm.available}>
            <input type="radio" name="sample" checked={selected === sm.id} disabled={!sm.available} onChange={() => setPicked(sm.id)} />
            {/* eslint-disable-next-line @next/next/no-img-element -- local backend thumbnail */}
            {sm.available ? <img src={sampleThumb(sm.id)} alt="" width={72} height={40} className={a.thumb} loading="lazy" /> : <span className={a.sampleId} aria-hidden>–</span>}
            <span>
              <strong>{sm.title}</strong><br />
              <span className={s.mono}>{sm.available ? [clock(sm.durationSec), sm.fps ? `${Math.round(sm.fps)} fps` : null].filter(Boolean).join(" · ") : t("ingSampleMissing")}</span>
            </span>
          </label>
        ))}
        {sample && (
          <p className={s.note}>
            {t("liveLicence")}: {sample.licence ?? t("unavailable")} · {t("ingAttribution")}: {sample.attribution ?? t("unavailable")}
            {sample.sourceUrl && <> · <span className={s.mono}>{sample.sourceUrl}</span></>}
          </p>
        )}
        <div className={a.modes} role="radiogroup" aria-label={t("ingMode")}>
          <span className={s.note}>{t("ingMode")}:</span>
          {RUN_MODES.map((m) => (
            <label key={m} className={a.mode}><input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} /> {t(MODE_KEY[m])}</label>
          ))}
        </div>
        <div className={a.actions}><button type="button" className={s.btn} onClick={runSample} disabled={!sample?.available || busy}>{t("ingRunSample")}</button></div>

        <h2 className={s.h2}>{t("ingUploadTitle")}</h2>
        <label className={a.drop}>
          <span>{file?.name ?? t("ingChoose")}</span>
          <input type="file" accept=".mp4,.mov,video/mp4,video/quicktime" className={a.file} onChange={(e) => pick(e.target.files?.[0] ?? null)} />
        </label>
        <p className={s.note}>{t("ingUploadLimits").replace("{mb}", String(Math.round(maxBytes / 1048576))).replace("{sec}", maxSec ? String(Math.round(maxSec)) : "—")} {t("ingUploadLocal")}</p>
        {file && check && <p className={check.ok ? s.note : a.err} role="status">{check.ok ? t("ingFileOk") : t({ empty: "ingErrEmpty", type: "ingErrFormat", tooLarge: "ingErrTooLarge", signature: "ingErrSignature" }[check.reason])}</p>}
        <div className={a.actions}><button type="button" className={s.btn} onClick={runUpload} disabled={!file || !check?.ok || busy}>{t("ingRunUpload")}</button></div>
      </fieldset>

      {sending != null && file && <p className={s.mono} role="status">{t("ingUploading")} {Math.round(sending * 100)}%</p>}
      <div aria-live="polite">
        {gate.checking && <p className={s.note}>{sessText(lang, "offerChecking")}</p>}
        {gate.unchecked && <p className={s.note}>{sessText(lang, "offerUnchecked")}</p>}
      </div>
      {gate.offer && (
        <div className={a.progress}>
          <StartOfferCard session={gate.offer} lang={lang} busy={busy} onOpen={openExisting} onRerun={() => void gate.rerun()} onCancel={gate.dismiss}
            onFollow={(jobId) => { gate.dismiss(); started({ job_id: jobId, status: "running" }); }}
            classes={{ text: s.note, primary: s.btn, button: s.btnGhost }} />
        </div>
      )}
      {formError && <p className={a.err} role="alert">{formError}</p>}

      {run && (
        <div className={a.progress} aria-live="polite">
          <h2 className={s.h2}>{t("ingProgressTitle")}</h2>
          <p className={s.mono}>{view?.name ?? "…"} · {run.jobId.slice(0, 8)} · {view ? t(`state${view.phase[0].toUpperCase()}${view.phase.slice(1)}`) : t("loading")}</p>
          <div className={a.bar} role="progressbar" aria-label={t("ingProgressTitle")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className={a.fill} style={{ width: `${pct}%` }} />
          </div>
          <ol className={a.stages}>
            {STAGES.map((st, i) => (
              <li key={st.id} data-state={states[i] === "running" ? "active" : states[i] === "waiting" ? "todo" : "done"}>
                <span className={a.mark} aria-hidden>{MARK[states[i]]}</span> {t(STAGE_KEY[st.id])} <span className={s.mono}>({t(states[i] === "done" ? "stageDone" : states[i] === "running" ? "stageRunning" : states[i] === "failed" ? "stateFailed" : "stageWaiting")})</span>
              </li>
            ))}
          </ol>
          <p className={s.mono}>{pct}% · {t("ingElapsed")} {clock(view?.elapsedSec ?? null)} · {t("ingRemaining")} {left == null ? t("unavailable") : `≈ ${clock(left)}`}</p>
          {run.pollError && <p className={s.note}>{t("ingPollError")}</p>}
          {run.failed && view?.error && (
            <p className={a.err} role="alert">{t(FAIL_KEY[view.error.code] ?? "ingFailed")} <span className={s.mono}>{view.error.code}</span>{view.error.message ? ` · ${view.error.message}` : ""}{" "}
              <button className={s.btnGhost} onClick={() => setRun(null)}>{t("ingAnother")}</button></p>
          )}
          {run.ready && run.readyMatch && (
            <p className={s.note}>{t("ingReady")} <button className={s.btn} onClick={() => { openLive(run.ready!, run.readyMatch!); setRun(null); setScreen("evidence"); }}>{t("ingOpenEvidence")}</button></p>
          )}
          <p className={s.note}>{t("ingStagesNote")}</p>
        </div>
      )}
    </section>
  );
}

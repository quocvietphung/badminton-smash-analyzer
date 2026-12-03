"use client";

import { useShallow } from "zustand/react/shallow";
import { useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, Circle, LoaderCircle, Upload } from "lucide-react";
import {
  checkUpload, DEFAULT_MAX_UPLOAD_BYTES, FAIL_KEY, firstAvailable, remainingSec, RUN_MODES, STAGES, START_ERROR_KEY, stageStates,
  type JobBody, type RunMode, type SampleView, type UploadCheck,
} from "../../../lib/redesign/live/ingest";
import { lookupFileSession, lookupSampleSession, loadLiveAnalysis } from "../../../lib/redesign/live/load";
import { useStartGate } from "../../../lib/redesign/live/use-start-gate";
import StartOfferCard from "../../../lib/redesign/live/start-offer";
import { sessText } from "../../../lib/redesign/live/sessions-copy";
import { errorCode, fetchLimits, fetchSamples, sampleThumb, startSample, startUpload } from "../../../lib/redesign/live/ingest-client";
import { useCourtside } from "./store";
import { tr } from "./copy";
import s from "./courtside.module.css";
import x from "./screens.module.css";

const STAGE_ICON = { done: CircleCheck, running: LoaderCircle, failed: CircleAlert, waiting: Circle } as const;
const clock = (sec: number | null) => (sec == null ? "—" : `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`);
const CHECK_KEY = { empty: "ingErrEmpty", type: "ingErrFormat", tooLarge: "ingErrTooLarge", signature: "ingErrSignature" } as const;

/**
 * New run: the backend's samples (licence and attribution), or the reader's own MP4 or MOV sent only to the local
 * backend (the studio's ticket path), with the same limits as the studio. The run is followed from the shell.
 */
export default function RunScreen() {
  const { lang, run, setRun, openLive, setChannel } = useCourtside(useShallow((x) => ({ lang: x.lang, run: x.run, setRun: x.setRun, openLive: x.openLive, setChannel: x.setChannel })));
  const t = (k: string) => tr(lang, k);
  const [samples, setSamples] = useState<SampleView[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [maxBytes, setMaxBytes] = useState(DEFAULT_MAX_UPLOAD_BYTES);
  const [maxSec, setMaxSec] = useState<number | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [mode, setMode] = useState<RunMode>("auto");
  const [file, setFile] = useState<File | null>(null);
  const picking = useRef<File | null>(null);
  const [check, setCheck] = useState<UploadCheck | null>(null);
  const [sending, setSending] = useState<number | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const gate = useStartGate();

  useEffect(() => {
    const ctrl = new AbortController();
    fetchSamples(ctrl.signal).then((list) => setSamples(list), () => { if (!ctrl.signal.aborted) setOffline(true); });
    fetchLimits(ctrl.signal).then((l) => { if (l && !ctrl.signal.aborted) { setMaxBytes(l.maxBytes); setMaxSec(l.maxDurationSec); } });
    return () => ctrl.abort();
  }, []);

  const selected = picked ?? (samples ? firstAvailable(samples) : null);
  const sample = samples?.find((m) => m.id === selected) ?? null;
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
    if (!r || !r.ok) { setFormError(t("libOpenOffline")); return; }
    openLive(r.source, r.match); setChannel("watch");
  };
  const pick = async (f: File | null) => {
    picking.current = f;
    setFile(f); setCheck(null); setFormError(null);
    if (!f) return;
    const head = new Uint8Array(await f.slice(0, 16).arrayBuffer());
    // A later pick may have replaced this file while its header was read.
    if (picking.current === f) setCheck(checkUpload({ name: f.name, type: f.type, size: f.size }, head, maxBytes));
  };

  const view = run?.view ?? null;
  const states = view ? stageStates(view.stage, view.phase) : STAGES.map(() => "waiting" as const);
  const pct = view ? Math.round(view.progress * 100) : 0;
  const left = view?.phase === "running" ? remainingSec(view.progress, view.elapsedSec) : null;

  return (
    <section className={x.screen} aria-labelledby="cs-run-h">
      <header className={x.head}>
        <div>
          <p className={x.kicker}>{t("ch_run")}</p>
          <h1 id="cs-run-h" className={x.title}>{t("runTitle")}</h1>
          <p className={x.lead}>{t("runLead")}</p>
        </div>
      </header>

      {offline && <p className={x.callout} data-tone="warn" role="alert">{t("runOffline")}</p>}

      <div className={x.runGrid}>
        <fieldset className={x.panel} disabled={busy || offline}>
          <legend className={x.panelTitle}>{t("runSamples")}</legend>
          {samples === null && !offline && <div className={x.skeletonList} aria-label={t("loading")}><span /><span /></div>}
          {samples?.length === 0 && <p className={x.muted}>{t("runNoSamples")}</p>}
          <div className={x.sampleList} role="radiogroup" aria-label={t("runSamples")}>
            {samples?.map((sm) => (
              <label key={sm.id} className={x.sample} data-on={selected === sm.id} data-missing={!sm.available}>
                <input type="radio" name="cs-sample" checked={selected === sm.id} disabled={!sm.available} onChange={() => setPicked(sm.id)} className={x.radio} />
                {sm.available
                  // eslint-disable-next-line @next/next/no-img-element -- thumbnail from the local backend through the proxy
                  ? <img src={sampleThumb(sm.id)} alt="" width={112} height={63} className={x.thumb} loading="lazy" />
                  : <span className={x.thumbMissing} aria-hidden>—</span>}
                <span className={x.sampleText}>
                  <strong>{sm.title}</strong>
                  <span className={x.mono}>{sm.available ? [clock(sm.durationSec), sm.fps ? `${Math.round(sm.fps)} fps` : null, sm.width && sm.height ? `${sm.width}×${sm.height}` : null].filter(Boolean).join(" · ") : t("runSampleMissing")}</span>
                  {sm.scenario && <span className={x.muted}>{sm.scenario}</span>}
                </span>
              </label>
            ))}
          </div>
          {sample && (
            <p className={x.credit}>
              <span>{t("licence")}: <b>{sample.licence ?? t("unavailable")}</b></span>
              <span>{t("attribution")}: {sample.attribution ?? t("unavailable")}</span>
              {sample.sourceUrl && <span className={x.mono}>{sample.sourceUrl}</span>}
            </p>
          )}
          <div className={x.modes} role="radiogroup" aria-label={t("runMode")}>
            <span className={x.muted}>{t("runMode")}</span>
            {RUN_MODES.map((m) => (
              <label key={m} className={x.mode}><input type="radio" name="cs-mode" checked={mode === m} onChange={() => setMode(m)} /> {t(`mode_${m}`)}</label>
            ))}
          </div>
          <button type="button" className={s.btnPrimary} onClick={runSample} disabled={!sample?.available || busy}>{t("runSample")}</button>
        </fieldset>

        <fieldset className={x.panel} disabled={busy || offline}>
          <legend className={x.panelTitle}>{t("runUpload")}</legend>
          <label className={x.drop}>
            <Upload size={20} aria-hidden />
            <span>{file?.name ?? t("runChoose")}</span>
            <input type="file" accept=".mp4,.mov,video/mp4,video/quicktime" className={x.file} onChange={(e) => pick(e.target.files?.[0] ?? null)} />
          </label>
          <p className={x.muted}>{t("runLimits").replace("{mb}", String(Math.round(maxBytes / 1048576))).replace("{sec}", maxSec ? String(Math.round(maxSec)) : "—")} {t("runLocal")}</p>
          {file && check && <p className={check.ok ? x.ok : x.err} role="status">{check.ok ? t("runFileOk") : t(CHECK_KEY[check.reason])}</p>}
          <button type="button" className={s.btnPrimary} onClick={runUpload} disabled={!file || !check?.ok || busy}>{t("runUploadGo")}</button>
          {sending != null && file && (
            <div className={x.bar} role="progressbar" aria-label={t("runUploading")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(sending * 100)}>
              <span style={{ width: `${Math.round(sending * 100)}%` }} />
            </div>
          )}
        </fieldset>
      </div>

      <div aria-live="polite">
        {gate.checking && <p className={x.muted}>{sessText(lang, "offerChecking")}</p>}
        {gate.unchecked && <p className={x.muted}>{sessText(lang, "offerUnchecked")}</p>}
      </div>
      {gate.offer && (
        <StartOfferCard session={gate.offer} lang={lang} busy={busy} onOpen={openExisting} onRerun={() => void gate.rerun()} onCancel={gate.dismiss}
          onFollow={(jobId) => { gate.dismiss(); started({ job_id: jobId, status: "running" }); }}
          classes={{ box: x.callout, text: x.muted, primary: s.btnPrimary, button: s.btn }} />
      )}
      {formError && <p className={x.callout} data-tone="error" role="alert">{formError}</p>}

      {run ? (
        <section className={x.panel} aria-labelledby="cs-prog-h" aria-live="polite">
          <h2 id="cs-prog-h" className={x.panelTitle}>{t("runProgress")}</h2>
          <p className={x.mono}>{view?.name ?? "…"} · {run.jobId.slice(0, 8)} · {view ? t(`state_${view.phase}`) : t("loading")}</p>
          <div className={x.bar} role="progressbar" aria-label={t("runProgress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <span style={{ width: `${pct}%` }} />
          </div>
          <ol className={x.stages}>
            {STAGES.map((st, i) => {
              const Icon = STAGE_ICON[states[i]];
              return (
                <li key={st.id} data-state={states[i]}>
                  <Icon size={16} aria-hidden /> <span>{t(`stage_${st.id}`)}</span> <span className={x.muted}>{t(`stageState_${states[i]}`)}</span>
                </li>
              );
            })}
          </ol>
          <p className={x.mono}>{pct}% · {t("runElapsed")} {clock(view?.elapsedSec ?? null)} · {t("runRemaining")} {left == null ? t("unavailable") : `≈ ${clock(left)}`}</p>
          {run.pollError && <p className={x.muted}>{t("runPollError")}</p>}
          {run.failed && (
            <div className={x.callout} data-tone="error" role="alert">
              <p>{t(view?.error ? FAIL_KEY[view.error.code] ?? "runFailed" : "runFailed")} {view?.error && <span className={x.mono}>{view.error.code}{view.error.message ? ` · ${view.error.message}` : ""}</span>}</p>
              <button type="button" className={s.btn} onClick={() => setRun(null)}>{t("runAnother")}</button>
            </div>
          )}
          {run.ready && run.readyMatch && (
            <div className={x.callout}>
              <p>{t("runReady")} {run.ready.name}</p>
              <button type="button" className={s.btnPrimary} onClick={() => { openLive(run.ready!, run.readyMatch!); setRun(null); setChannel("watch"); }}>{t("runOpen")}</button>
            </div>
          )}
          <p className={x.muted}>{t("runStagesNote")}</p>
        </section>
      ) : (
        !offline && <p className={x.muted}>{t("runIdle")}</p>
      )}
    </section>
  );
}

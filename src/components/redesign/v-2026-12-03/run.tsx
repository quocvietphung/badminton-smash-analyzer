"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Play, Upload } from "lucide-react";
import { checkUpload, DEFAULT_MAX_UPLOAD_BYTES, firstAvailable, RUN_MODES, type JobView, type RunMode, type SampleView, type UploadCheck } from "../../../lib/redesign/live/ingest";
import { errorCode, fetchLimits, fetchSamples, startSample, startUpload } from "../../../lib/redesign/live/ingest-client";
import { lookupFileSession, lookupSampleSession, loadLiveAnalysis, type LiveLoad } from "../../../lib/redesign/live/load";
import { useJobPoll } from "../../../lib/redesign/live/use-job-poll";
import { useStartGate } from "../../../lib/redesign/live/use-start-gate";
import StartOfferCard from "../../../lib/redesign/live/start-offer";
import type { Lang } from "../../../lib/redesign/format";
import { runErrorKey } from "./logic";
import { tr } from "./copy";
import s from "./atlas.module.css";

const CHECK_KEY = { empty: "ingErrEmpty", type: "ingErrFormat", tooLarge: "ingErrTooLarge", signature: "ingErrSignature" } as const;

/** Start (or run again) a sample. One analysis per video: a video that has one first offers "Open" or "Run again". */
export default function RunPanel({ lang, onFinished, onOpen }: { lang: Lang; onFinished: () => void; onOpen: (r: Extract<LiveLoad, { ok: true }>) => void }) {
  const t = (k: string, v?: Record<string, string | number>) => tr(lang, k, v);
  const [samples, setSamples] = useState<SampleView[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [mode, setMode] = useState<RunMode>("auto");
  const [jobId, setJobId] = useState<string | null>(null);
  const [view, setView] = useState<JobView | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [done, setDone] = useState<Extract<LiveLoad, { ok: true }> | null>(null);
  const [starting, setStarting] = useState(false);
  const [maxBytes, setMaxBytes] = useState(DEFAULT_MAX_UPLOAD_BYTES);
  const [maxSec, setMaxSec] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const picking = useRef<File | null>(null);
  const [check, setCheck] = useState<UploadCheck | null>(null);
  const [sending, setSending] = useState<number | null>(null);
  const gate = useStartGate();

  useEffect(() => {
    const ctrl = new AbortController();
    fetchSamples(ctrl.signal).then(setSamples, () => { if (!ctrl.signal.aborted) setOffline(true); });
    fetchLimits(ctrl.signal).then((l) => { if (l && !ctrl.signal.aborted) { setMaxBytes(l.maxBytes); setMaxSec(l.maxDurationSec); } });
    return () => ctrl.abort();
  }, []);

  useJobPoll(jobId, {
    onView: (v) => { setView(v); setNote(null); },
    onPollError: () => setNote(t("runPollError")),
    onFailed: () => { setNote(null); setJobId(null); onFinished(); },
    onUnknown: () => { setJobId(null); setNote(t("runUnknown")); onFinished(); },
    onDone: (loaded) => { setJobId(null); setDone(loaded); onFinished(); },
  });

  const selected = picked ?? (samples ? firstAvailable(samples) : null);
  const sample = samples?.find((m) => m.id === selected) ?? null;
  const active = jobId != null;
  const busy = starting || sending != null || active || gate.checking;
  const failed = view?.phase === "failed" && !active;

  const send = async () => {
    if (!sample) return;
    setNote(null); setDone(null); setView(null); setStarting(true);
    try { setJobId((await startSample(sample.id, mode)).job_id); onFinished(); }
    catch (e) {
      const { code, message } = errorCode(e);
      const k = runErrorKey(code);
      setNote(t(k.key, { code: code ?? "" }) + (k.withCode && message ? `: ${message}` : ""));
      onFinished();
    } finally { setStarting(false); }
  };
  const sendUpload = async () => {
    if (!file || !check?.ok) return;
    setNote(null); setDone(null); setView(null); setSending(0);
    try { setJobId((await startUpload(file, setSending)).job_id); setFile(null); setCheck(null); onFinished(); }
    catch (e) {
      const { code, message } = errorCode(e);
      const k = code ? runErrorKey(code) : { key: "ingErrUpload", withCode: false };
      setNote(t(k.key, { code: code ?? "" }) + (k.withCode && message ? `: ${message}` : ""));
      onFinished();
    } finally { setSending(null); }
  };
  // The file is read in this browser only to check its header and its SHA-256; it goes to the local backend alone.
  const pick = async (f: File | null) => {
    picking.current = f; setFile(f); setCheck(null); setNote(null);
    if (!f) return;
    const head = new Uint8Array(await f.slice(0, 16).arrayBuffer());
    if (picking.current === f) setCheck(checkUpload({ name: f.name, type: f.type, size: f.size }, head, maxBytes));
  };
  const open = async (id: string, name: string) => {
    gate.dismiss();
    const r = await loadLiveAnalysis(id, name).catch(() => null);
    if (!r || !r.ok) { setNote(t("cannotOpen")); return; }
    onOpen(r);
  };

  return (
    <section className={s.runPanel} aria-labelledby="run-h">
      <h2 id="run-h" className={s.h2}>{t("runTitle")}</h2>
      <p className={s.small}>{t("runLead")}</p>
      {offline && <p className={s.callout} data-tone="warn" role="alert">{t("errOffline")}</p>}
      {samples?.length === 0 && <p className={s.muted}>{t("runNoSamples")}</p>}
      <fieldset className={s.runFields} disabled={busy || offline}>
        <legend className={s.hidden}>{t("runTitle")}</legend>
        <div className={s.sampleList} role="radiogroup" aria-label={t("runTitle")}>
          {samples?.map((sm) => (
            <label key={sm.id} className={s.sample} data-on={selected === sm.id} data-missing={!sm.available}>
              <input type="radio" name="atlas-sample" checked={selected === sm.id} disabled={!sm.available} onChange={() => setPicked(sm.id)} />
              <span>
                <strong>{sm.title}</strong>
                <span className={s.mono}> {sm.available ? [sm.durationSec != null ? `${sm.durationSec.toFixed(1)} s` : null, sm.width && sm.height ? `${sm.width}×${sm.height}` : null].filter(Boolean).join(" · ") : t("runSampleMissing")}</span>
                {(sm.licence || sm.attribution) && <span className={s.small} style={{ display: "block" }}>{t("licenceBy", { licence: sm.licence ?? t("unavailable"), attribution: sm.attribution ?? t("unavailable") })}</span>}
              </span>
            </label>
          ))}
        </div>
        <label className={s.runMode}>{t("runModeLabel")}
          <select className={s.select} value={mode} onChange={(e) => setMode(e.target.value as RunMode)}>
            {RUN_MODES.map((m) => <option key={m} value={m}>{t(`mode_${m}`)}</option>)}
          </select>
        </label>
        <button type="button" className={s.btnPrimary} disabled={!sample?.available} onClick={() => sample && void gate.gate(() => lookupSampleSession(sample.id), send)}>
          <Play size={15} aria-hidden /> {gate.checking ? t("runChecking") : t("runStart")}
        </button>
      </fieldset>
      <fieldset className={s.runFields} disabled={busy || offline}>
        <legend className={s.strong}>{t("runUpload")}</legend>
        <label className={s.btn}>
          <Upload size={15} aria-hidden /> <span>{file?.name ?? t("runChoose")}</span>
          <input type="file" className={s.hidden} accept=".mp4,.mov,video/mp4,video/quicktime" onChange={(e) => void pick(e.target.files?.[0] ?? null)} />
        </label>
        <p className={s.small}>{t("runLimits", { mb: Math.round(maxBytes / 1048576), sec: maxSec ? Math.round(maxSec) : "—" })} {t("runLocal")}</p>
        {file && check && <p className={s.small} role="status">{check.ok ? t("runFileOk") : t(CHECK_KEY[check.reason])}</p>}
        {sending != null && sending > 0 && <p className={s.small} role="status">{t("ingUploading")} {Math.round(sending * 100)}%</p>}
        <button type="button" className={s.btnPrimary} disabled={!file || !check?.ok} onClick={() => file && void gate.gate(() => lookupFileSession(file), sendUpload)}>
          <Upload size={15} aria-hidden /> {gate.checking ? t("runChecking") : t("runUploadGo")}
        </button>
      </fieldset>
      <div aria-live="polite">
        {gate.unchecked && <p className={s.callout} data-tone="warn">{t("runUnchecked")}</p>}
        {gate.offer && (
          <StartOfferCard session={gate.offer} lang={lang} busy={false} onOpen={open} onRerun={() => void gate.rerun()}
            onFollow={(id) => { gate.dismiss(); setJobId(id); setView(null); }} onCancel={gate.dismiss}
            classes={{ box: s.callout, title: s.strong, text: s.small, row: s.row, primary: s.btnPrimary, button: s.btn }} />
        )}
        {active && (
          <p className={s.callout} role="status"><LoaderCircle size={15} aria-hidden /> {t("runPhase", { pct: view ? `${Math.round(view.progress * 100)}%` : t("unavailable"), stage: view?.stage ?? t("queued") })}</p>
        )}
        {failed && view?.error && <p className={s.callout} data-tone="warn" role="alert">{t("runFailed", { code: view.error.code })} {t("runFailedRetry")}</p>}
        {note && <p className={s.callout} data-tone="warn" role="alert">{note}</p>}
        {done && (
          <p className={s.callout} role="status">{t("runDone")}{" "}
            <button type="button" className={s.btnPrimary} onClick={() => onOpen(done)}>{t("runOpenNew")}</button>
          </p>
        )}
      </div>
    </section>
  );
}

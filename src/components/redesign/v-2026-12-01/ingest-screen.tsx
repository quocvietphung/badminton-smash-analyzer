"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, CircleDashed, Loader, Play, RefreshCw, Upload, X, XCircle } from "lucide-react";
import {
  checkUpload, DEFAULT_MAX_UPLOAD_BYTES, FAIL_KEY, firstAvailable, remainingSec, RUN_MODES, STAGES, START_ERROR_KEY, stageStates,
  type JobBody, type RunMode, type SampleView, type UploadCheck,
} from "../../../lib/redesign/live/ingest";
import { lookupFileSession, lookupSampleSession, loadLiveAnalysis } from "../../../lib/redesign/live/load";
import { useStartGate } from "../../../lib/redesign/live/use-start-gate";
import StartOfferCard from "../../../lib/redesign/live/start-offer";
import { sessText } from "../../../lib/redesign/live/sessions-copy";
import { errorCode, fetchLimits, fetchSamples, sampleThumb, startSample, startUpload } from "../../../lib/redesign/live/ingest-client";
import { formatBytes } from "./clip-check";
import { openPending } from "./run-watcher";
import { useRoom } from "./store";
import { tr } from "./copy";
import { PageHead, Panel } from "./parts";
import s from "./cutting-room.module.css";
import x from "./ingest.module.css";

type Samples = { kind: "loading" } | { kind: "offline" } | { kind: "ready"; list: SampleView[] };
const STAGE_KEY: Record<string, string> = { probe: "ingStageProbe", background: "ingStageBackground", analyse: "ingStageAnalyse", refine: "ingStageRefine", analytics: "ingStageAnalytics", done: "ingStageDone" };
const MODE_KEY: Record<RunMode, string> = { auto: "ingModeAuto", singles: "ingModeSingles", doubles: "ingModeDoubles" };
const PHASE_KEY = { queued: "stateQueued", running: "stateRunning", completed: "stateCompleted", failed: "stateFailed" } as const;

const clock = (sec: number | null) => (sec == null ? "—" : `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`);

/**
 * Ingest for real: the backend's samples with their licence and attribution, a local upload that goes only to the
 * local Docker backend, and the job's real progress. The poll loop lives in the shell (run-watcher.tsx), so the run
 * continues while the user looks at other screens.
 */
export default function IngestScreen() {
  const { lang, run, setRun, openLive, setScreen } = useRoom();
  const gate = useStartGate();
  const t = (k: string) => tr(lang, k);
  const [samples, setSamples] = useState<Samples>({ kind: "loading" });
  const [limits, setLimits] = useState<{ maxBytes: number; maxDurationSec: number } | null>(null);
  const [nonce, setNonce] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [mode, setMode] = useState<RunMode>("auto");
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<UploadCheck | null>(null);
  const [uploading, setUploading] = useState<number | null>(null);
  const [starting, setStarting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchSamples(ctrl.signal).then(
      (list) => { setSamples({ kind: "ready", list }); setSelected((cur) => cur ?? firstAvailable(list)); },
      () => { if (!ctrl.signal.aborted) setSamples({ kind: "offline" }); },
    );
    fetchLimits(ctrl.signal).then((l) => { if (!ctrl.signal.aborted) setLimits(l); });
    return () => ctrl.abort();
  }, [nonce]);

  const maxBytes = limits?.maxBytes ?? DEFAULT_MAX_UPLOAD_BYTES;
  const busy = starting || gate.checking || uploading != null || (run != null && run.view?.phase !== "failed" && !run.ready);
  const sample = samples.kind === "ready" ? samples.list.find((v) => v.id === selected) ?? null : null;

  const started = (job: JobBody) => setRun({ jobId: job.job_id, view: null, pollError: false, ready: false });
  const failedStart = (e: unknown, fallbackKey: string) => {
    const { code, message } = errorCode(e);
    const key = code ? START_ERROR_KEY[code] : undefined;
    setFormError(`${t(key ?? fallbackKey)}${message && !key ? ` (${code}: ${message})` : ""}`);
  };

  const sendSample = async () => {
    if (!sample) return;
    setFormError(null); setStarting(true);
    try { started(await startSample(sample.id, mode)); } catch (e) { failedStart(e, "ingErrStart"); } finally { setStarting(false); }
  };

  const sendUpload = async () => {
    if (!file || !check?.ok) return;
    setFormError(null); setUploading(0);
    try { started(await startUpload(file, setUploading)); setFile(null); setCheck(null); } catch (e) { failedStart(e, "ingErrUpload"); } finally { setUploading(null); }
  };

  // One analysis per video: a video that already has a session first offers "Open the analysis" and "Run again".
  const runSample = () => { if (sample) void gate.gate(() => lookupSampleSession(sample.id), sendSample); };
  const runUpload = () => { if (file && check?.ok) void gate.gate(() => lookupFileSession(file), sendUpload); };
  const openExisting = async (jobId: string, name: string) => {
    gate.dismiss(); setFormError(null);
    const r = await loadLiveAnalysis(jobId, name).catch(() => null);
    if (!r || !r.ok) { setFormError(t("liveOffline")); return; }
    openLive(r.source, r.match); setScreen("workbench");
  };

  const pick = async (f: File | null) => {
    setFormError(null);
    setFile(f);
    setCheck(null);
    if (!f) return;
    const head = new Uint8Array(await f.slice(0, 16).arrayBuffer());
    setCheck(checkUpload({ name: f.name, type: f.type, size: f.size }, head, maxBytes));
  };

  const view = run?.view ?? null;
  const states = view ? stageStates(view.stage, view.phase) : STAGES.map(() => "waiting" as const);
  const pct = view ? Math.round(view.progress * 100) : null;
  const left = view && view.phase === "running" ? remainingSec(view.progress, view.elapsedSec) : null;
  const limitText = t("ingUploadLimits").replace("{mb}", String(Math.round(maxBytes / 1024 / 1024))).replace("{sec}", limits ? String(Math.round(limits.maxDurationSec)) : "—");

  return (
    <>
      <PageHead title={t("ingestTitle")} lead={t("ingLead")} />
      <div className={s.ingestGrid}>
        <div className={x.col}>
          <Panel title={t("samples")} id="ing-src" chip={samples.kind === "ready" ? String(samples.list.length) : undefined}>
            <div role="status" aria-live="polite">
              {samples.kind === "loading" && <div aria-label={t("loading")}>{[0, 1].map((i) => <div key={i} className={s.skeleton} style={{ height: 60, marginBottom: 8 }} />)}</div>}
              {samples.kind === "offline" && (
                <div className={x.notice} data-kind="error">
                  <XCircle size={18} aria-hidden /><p>{t("ingOffline")}</p>
                  <button className={s.btn} onClick={() => { setSamples({ kind: "loading" }); setNonce((n) => n + 1); }}><RefreshCw size={14} aria-hidden />{t("bootRetry")}</button>
                </div>
              )}
              {samples.kind === "ready" && samples.list.length === 0 && <div className={x.notice}><CircleDashed size={18} aria-hidden /><p>{t("ingNoSamples")}</p></div>}
            </div>
            {samples.kind === "ready" && samples.list.length > 0 && (
              <ul className={s.sampleList} aria-label={t("samples")}>
                {samples.list.map((v) => (
                  <li key={v.id}>
                    <button className={`${s.sample} ${x.sample}`} aria-pressed={selected === v.id} disabled={!v.available} onClick={() => setSelected(v.id)}>
                      {v.available
                        // eslint-disable-next-line @next/next/no-img-element -- a local thumbnail from the backend, not an optimisable asset
                        ? <img className={x.thumb} src={sampleThumb(v.id)} alt="" loading="lazy" width={96} height={54} />
                        : <span className={s.sampleThumb} aria-hidden />}
                      <span className={x.sampleText}>
                        <span className={x.sampleTitle}>{v.title}</span>
                        <span className={x.meta}>
                          {v.available ? [clock(v.durationSec), v.fps ? `${Math.round(v.fps)} fps` : null, v.width && v.height ? `${v.width}×${v.height}` : null].filter(Boolean).join(" · ") : t("ingSampleMissing")}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {sample && (
              <dl className={x.credit} aria-label={t("ingCredit")}>
                <dt>{t("liveLicence")}</dt><dd>{sample.licence ?? t("unavailable")}</dd>
                <dt>{t("ingAttribution")}</dt><dd>{sample.attribution ?? t("unavailable")}</dd>
                {sample.sourceUrl && <><dt>{t("ingSource")}</dt><dd className={x.url}>{sample.sourceUrl}</dd></>}
                {sample.scenario && <><dt>{t("ingScenario")}</dt><dd>{sample.scenario}</dd></>}
              </dl>
            )}
            <fieldset className={x.modes}>
              <legend className={x.legend}>{t("ingMode")}</legend>
              <div className={s.seg} role="group">
                {RUN_MODES.map((m) => <button key={m} type="button" className={s.segBtn} aria-pressed={mode === m} onClick={() => setMode(m)}>{t(MODE_KEY[m])}</button>)}
              </div>
              <p className={s.note}>{t("ingModeNote")}</p>
            </fieldset>
            <div className={s.actions}>
              <button className={`${s.btn} ${s.btnPrimary}`} onClick={runSample} disabled={!sample?.available || busy}>
                {starting ? <Loader size={14} aria-hidden /> : <Play size={14} aria-hidden />}{t("ingRunSample")}
              </button>
            </div>
          </Panel>

          <Panel title={t("ingUploadTitle")} id="ing-up">
            <label className={s.drop} style={{ position: "relative" }}>
              <Upload size={20} aria-hidden />
              <span>{file?.name ?? t("ingChoose")}</span>
              <input type="file" accept=".mp4,.mov,video/mp4,video/quicktime" disabled={busy} onChange={(e) => pick(e.target.files?.[0] ?? null)} />
            </label>
            <p className={s.note}>{limitText} {t("ingUploadLocal")}</p>
            {file && check && (
              <p className={s.verdict} role="status" data-ok={check.ok}>
                {check.ok
                  ? <><CheckCircle2 size={16} aria-hidden /><span>{t("ingFileOk")} {t("clipSize")}: {formatBytes(file.size)}.</span></>
                  : <><AlertTriangle size={16} aria-hidden /><span>{t(check.reason === "empty" ? "ingErrEmpty" : check.reason === "type" ? "ingErrFormat" : check.reason === "tooLarge" ? "ingErrTooLarge" : "ingErrSignature")}</span></>}
                <button className={s.btn} onClick={() => pick(null)} aria-label={t("clipRemove")}><X size={14} aria-hidden /></button>
              </p>
            )}
            {uploading != null && (
              <div className={x.upload}>
                <div className={s.bar} role="progressbar" aria-label={t("ingUploading")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(uploading * 100)}>
                  <div className={s.barFill} style={{ width: `${uploading * 100}%` }} />
                </div>
                <span className={s.mono}>{t("ingUploading")} {Math.round(uploading * 100)}%</span>
              </div>
            )}
            <div className={s.actions}>
              <button className={`${s.btn} ${s.btnPrimary}`} onClick={runUpload} disabled={!file || !check?.ok || busy}>
                <Upload size={14} aria-hidden />{t("ingRunUpload")}
              </button>
            </div>
          </Panel>
          <div role="status" aria-live="polite">
            {gate.checking && <p className={s.note}>{sessText(lang, "offerChecking")}</p>}
            {gate.unchecked && <p className={s.note}>{sessText(lang, "offerUnchecked")}</p>}
          </div>
          {gate.offer && (
            <div className={x.notice}>
              <StartOfferCard session={gate.offer} lang={lang} busy={busy} onOpen={openExisting} onRerun={() => void gate.rerun()} onCancel={gate.dismiss}
                onFollow={(jobId) => { gate.dismiss(); started({ job_id: jobId, status: "running" }); }}
                classes={{ text: s.note, primary: `${s.btn} ${s.btnPrimary}`, button: s.btn }} />
            </div>
          )}
          {formError && <div className={x.notice} data-kind="error" role="alert"><XCircle size={18} aria-hidden /><p>{formError}</p></div>}
        </div>

        <Panel title={t("ingProgressTitle")} id="ing-progress" chip={view ? t(PHASE_KEY[view.phase]) : run ? t("loading") : t("stageWaiting")} chipWarn={view?.phase === "failed"}>
          {!run && <p className={s.note} style={{ marginTop: 0 }}>{t("ingIdle")}</p>}
          {run && (
            <>
              <p className={x.jobLine}><span className={x.sampleTitle}>{view?.name ?? "…"}</span> <span className={s.mono}>{t("liveJob")} {run.jobId.slice(0, 8)}</span></p>
              <div className={s.bar} role="progressbar" aria-labelledby="ing-progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? 0} aria-valuetext={pct == null ? t("loading") : `${pct}%`}>
                <div className={s.barFill} style={{ width: `${pct ?? 0}%` }} />
              </div>
              <dl className={x.facts}>
                <dt>{t("ingProgress")}</dt><dd className={s.mono}>{pct == null ? "—" : `${pct}%`}</dd>
                <dt>{t("ingElapsed")}</dt><dd className={s.mono}>{clock(view?.elapsedSec ?? null)}</dd>
                <dt>{t("ingRemaining")}</dt><dd className={s.mono}>{left == null ? t("unavailable") : `≈ ${clock(left)}`}</dd>
                <dt>{t("ingStage")}</dt><dd className={s.mono}>{view?.stage ?? "—"}</dd>
              </dl>
              {run.pollError && <p className={s.note} role="status">{t("ingPollError")}</p>}
            </>
          )}
          <ol className={s.stages} style={{ marginTop: 16 }}>
            {STAGES.map((st, i) => {
              const state = states[i];
              return (
                <li key={st.id} className={s.stage} data-state={state}>
                  <span className={s.stageIcon} aria-hidden>{state === "done" ? <Check size={14} /> : state === "failed" ? <X size={14} /> : i + 1}</span>
                  <span>{t(STAGE_KEY[st.id])}</span>
                  <span className={s.chip}>{t(state === "done" ? "stageDone" : state === "running" ? "stageRunning" : state === "failed" ? "stateFailed" : "stageWaiting")}</span>
                </li>
              );
            })}
          </ol>
          {view?.phase === "failed" && view.error && (
            <div className={x.notice} data-kind="error" role="alert" style={{ marginTop: 16 }}>
              <XCircle size={18} aria-hidden />
              <p>{t(FAIL_KEY[view.error.code] ?? "ingFailed")} <span className={s.mono}>{view.error.code}</span>{view.error.message ? ` · ${view.error.message}` : ""}</p>
              <button className={s.btn} onClick={() => setRun(null)}>{t("ingAnother")}</button>
            </div>
          )}
          {run?.ready && (
            <div className={x.notice} role="status" style={{ marginTop: 16 }}>
              <CheckCircle2 size={18} aria-hidden /><p>{t("ingReady")}</p>
              <button className={`${s.btn} ${s.btnPrimary}`} onClick={() => openPending(run.jobId)}>{t("ingOpen")}</button>
            </div>
          )}
          <p className={s.note}>{t("ingStagesNote")}</p>
        </Panel>
      </div>
    </>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import ShotClassificationEvidence from "@/components/shot-classification-evidence";
import { ArrowLeft, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, StepBack, StepForward } from "lucide-react";
import { clamp, formatClock, formatEvidence } from "../../../lib/redesign/format";
import { LensCanvas, type LensTokens } from "../../../lib/redesign/live/lens-canvas";
import { useFrameVideo } from "../../../lib/redesign/live/use-frame-video";
import { saveCorrection } from "../../../lib/redesign/live/corrections-client";
import { buildContactReview, buildShotLabel, type ContactDecision } from "../../../lib/redesign/live/contacts";
import ShotSuggestion from "../../../lib/redesign/live/shots/suggestion-view";
import { plateOf, sharedExtent } from "../../../lib/redesign/live/shots/plates";
import { shotClassName } from "../../../lib/redesign/live/shots/copy";
import type { ShotClass } from "../../../lib/redesign/live/shots/rules";
import { useAtlasData } from "./atlas";
import { nextUnlabelled, personLabel, wallRows } from "./logic";
import { statusKey } from "./wall";
import { useAtlas } from "./store";
import { tr } from "./copy";
import Plate from "./plate";
import s from "./atlas.module.css";

const TOKENS: LensTokens = { players: { P1: "--p1", P2: "--p2", P3: "--p3", P4: "--p4" }, unassigned: "--unassigned", ink: "--ink", shuttle: "--shuttle" };
const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

export default function Study() {
  const { lang, live, match, selected } = useAtlas(useShallow((x) => ({ lang: x.lang, live: x.live, match: x.match, selected: x.selected })));
  const { classification, sug, reload } = useAtlasData();
  const t = useCallback((k: string, v?: Record<string, string | number>) => tr(lang, k, v), [lang]);
  const rows = useMemo(() => (sug.kind === "ready" ? wallRows(sug.contacts.rows) : []), [sug]);
  const index = rows.findIndex((r) => r.id === selected);
  const row = index >= 0 ? rows[index] : null;

  const videoRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const last = Math.max(0, match.frameCount - 1);
  const [frame, setFrameRaw] = useState(row?.frame ?? 0);
  const [playing, setPlaying] = useState(false);
  const [lens, setLens] = useState<"loading" | "ready" | "missing">("loading");
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState("");
  const setFrame = useCallback((f: number) => setFrameRaw(clamp(Math.round(f), 0, last)), [last]);
  // A new contact moves the preview to its frame; state is derived from the selection, not synchronised in an effect.
  const [shownId, setShownId] = useState(selected);
  if (shownId !== selected) { setShownId(selected); setFrameRaw(row?.frame ?? 0); setPlaying(false); setNotice(null); setPick(""); }

  useFrameVideo(videoRef, { frame, playing, fps: match.fps, frameCount: match.frameCount, src: live?.sourceUrl ?? "", setFrame, setPlaying });

  const shuttle = sug.kind === "ready" ? sug.input.overlay.shuttle : null;
  const plate = row && shuttle ? plateOf(row.frame, shuttle) : null;
  const extent = useMemo(() => (shuttle ? sharedExtent(rows.map((r) => plateOf(r.frame, shuttle))) : null), [rows, shuttle]);

  const go = useCallback((delta: number) => { const r = rows[clamp(index + delta, 0, rows.length - 1)]; if (r) useAtlas.getState().select(r.id); }, [rows, index]);
  const types = useMemo(() => (sug.kind === "ready" ? sug.contacts.types : []), [sug]);
  const players = useMemo(() => (sug.kind === "ready" ? sug.contacts.players : []), [sug]);

  const send = useCallback(async (built: ReturnType<typeof buildShotLabel> | ReturnType<typeof buildContactReview>, ok: string) => {
    if (!live) return;
    setNotice(null);
    if (!built.ok) { setNotice({ ok: false, text: `${t("saveFailed")} (${built.problem})` }); return; }
    setBusy(true);
    const r = await saveCorrection(live.jobId, built.payload);
    setBusy(false);
    if (!r.ok) { setNotice({ ok: false, text: `${t("saveFailed")}: ${r.code}${r.message ? ` (${r.message})` : ""}` }); return; }
    setNotice({ ok: true, text: ok });
    reload();
  }, [live, reload, t]);
  const label = useCallback((type: string) => { if (row) void send(buildShotLabel({ frame: row.frame, shotType: type, player: row.player }, match.frameCount, players, types), t("saved")); }, [row, send, match.frameCount, players, types, t]);
  const decide = (d: ContactDecision) => { if (row) void send(buildContactReview({ frame: row.frame, decision: d, player: row.player }, match.frameCount, players), t("savedDecision")); };

  const estimate = row ? classification.at(row.id, row.frame) : null;
  const suggestedLabel = estimate?.best_guess_label ?? (row && sug.kind === "ready" ? sug.suggestionFor(row.id)?.label : null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || e.repeat) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      else if (e.key === "Escape") useAtlas.getState().setStep("atlas");
      else if (e.key.toLowerCase() === "n") { const n = nextUnlabelled(rows, selected); if (n) useAtlas.getState().select(n.id); }
      else if (e.key.toLowerCase() === "a" && suggestedLabel && row && !personLabel(row) && !busy) label(suggestedLabel);
      else if (e.key === ",") { setPlaying(false); setFrame(frame - 1); }
      else if (e.key === ".") { setPlaying(false); setFrame(frame + 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, rows, selected, suggestedLabel, row, busy, label, setFrame, frame]);

  if (!live || !row) return <p className={s.callout} data-tone="info">{t("stepStudyNeed")}</p>;
  const mine = personLabel(row);
  const who = row.player ? match.players[row.player as "P1"]?.label ?? row.player : t("noPlayer");
  const nextOpen = nextUnlabelled(rows, selected);
  const chosen = pick || mine || suggestedLabel || "";

  return (
    <section aria-labelledby="study-h" className={s.study}>
      <header className={s.head}>
        <div>
          <button type="button" className={s.btn} onClick={() => useAtlas.getState().setStep("atlas")}><ArrowLeft size={15} aria-hidden /> {t("studyBack")}</button>
          <h1 id="study-h" className={s.h1}>{t("studyTitle")}</h1>
          <p className={s.lead}><span className={s.mono}>{formatClock(row.timeSec)} · {t("frameWord")} {row.frame}</span> · {who} · {t(statusKey(row))}</p>
        </div>
        <div className={s.navBtns}>
          <button type="button" className={s.btn} onClick={() => go(-1)} disabled={index <= 0}><ChevronLeft size={15} aria-hidden /> {t("prev")}</button>
          <button type="button" className={s.btn} onClick={() => go(1)} disabled={index >= rows.length - 1}>{t("next")} <ChevronRight size={15} aria-hidden /></button>
        </div>
      </header>
      <div className={s.studyGrid}>
        <figure className={s.preview}>
          <div ref={stageRef} className={s.stage}>
            <video ref={videoRef} key={live.sourceUrl} className={s.video} src={live.sourceUrl} preload="auto" playsInline muted aria-label={t("studyVideo")} />
            <LensCanvas live={live} frame={frame} frameCount={match.frameCount} stageRef={stageRef} tokens={TOKENS} className={s.lens}
              label={(p) => (p ? match.players[p]?.label ?? p : "?")} onState={setLens} layers={{ boxes: true, trail: true, uncertainOnly: false, tentative: false }} />
          </div>
          <div className={s.bar}>
            <button type="button" className={s.tBtn} onClick={() => { setPlaying(false); setFrame(frame - 1); }} aria-label={t("stepBack")}><StepBack size={16} aria-hidden /></button>
            <button type="button" className={s.tBtn} onClick={() => setPlaying(!playing)} aria-label={t(playing ? "pause" : "play")}>{playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}</button>
            <button type="button" className={s.tBtn} onClick={() => { setPlaying(false); setFrame(frame + 1); }} aria-label={t("stepFwd")}><StepForward size={16} aria-hidden /></button>
            <button type="button" className={s.tBtn} onClick={() => { setPlaying(false); setFrame(row.frame); }} aria-label={t("toContact")} title={t("toContact")}><RotateCcw size={16} aria-hidden /></button>
            <span className={s.mono}>{formatEvidence({ frame, timeSec: frame / match.fps })}</span>
          </div>
          <figcaption className={s.small}>{t("previewCaption")} {lens === "loading" ? t("lensLoading") : lens === "missing" ? t("lensMissing") : ""}</figcaption>
        </figure>
        <div className={s.side}>
          <div className={s.bigPlate}><Plate plate={plate} extent={extent} noPath={t("noPath")} size={120} /></div>
          {estimate ? <ShotClassificationEvidence result={estimate} lang={lang} labelName={(type) => shotClassName(lang, type)} className={s.aiBox} /> : sug.kind === "ready" && (
            <ShotSuggestion state={sug} contactId={row.id} lang={lang} personLabel={mine} disabled={busy} onAccept={(l: ShotClass) => label(l)}
              classes={{ box: s.aiBox, chip: s.aiChip, head: s.small, label: s.aiLabel, text: s.small, button: s.btnPrimary, list: s.list, details: s.details, mono: s.mono }} />
          )}
          <div className={s.form}>
            <label htmlFor="study-label" className={s.fieldLabel}>{t("chooseLabel")}{mine ? `: ${shotClassName(lang, mine)}` : ""}</label>
            <div className={s.formRow}>
              <select id="study-label" className={s.select} value={chosen} onChange={(e) => setPick(e.target.value)}>
                <option value="" disabled>—</option>
                {types.map((x) => <option key={x} value={x}>{shotClassName(lang, x)}</option>)}
              </select>
              <button type="button" className={s.btn} disabled={busy || !chosen} onClick={() => label(chosen)}>{t("saveLabel")}</button>
            </div>
            <p className={s.fieldLabel}>{t("decide")}</p>
            <div className={s.formRow}>
              <button type="button" className={s.btn} disabled={busy} onClick={() => decide("confirmed")}>{t("confirm")}</button>
              <button type="button" className={s.btn} disabled={busy} onClick={() => decide("rejected")}>{t("reject")}</button>
            </div>
            <div aria-live="polite">{notice && <p className={s.notice} data-ok={notice.ok} role={notice.ok ? "status" : "alert"}>{notice.text}</p>}</div>
            <p className={s.formRow}>
              <button type="button" className={s.btn} disabled={!nextOpen} onClick={() => nextOpen && useAtlas.getState().select(nextOpen.id)}>{t("nextOpen")}</button>
              {!nextOpen && <span className={s.small}>{t("noneLeft")}</span>}
            </p>
            <p className={s.small}>{t("keys")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

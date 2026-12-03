"use client";

import { useShallow } from "zustand/react/shallow";
import { memo, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Camera, ChevronFirst, ChevronLast, Columns2, Keyboard, Link2, Maximize, MessageCircleQuestion, Pause, Play, StepBack, StepForward } from "lucide-react";
import { loadOverlayFor } from "../../../lib/redesign/live/overlay-load";
import type { OverlayIndex } from "../../../lib/redesign/live/overlay";
import { useFrameVideo } from "../../../lib/redesign/live/use-frame-video";
import { frameAtTime } from "../../../lib/redesign/live/adapter";
import { withFrameParam } from "../../../lib/redesign/live/select";
import { formatClock } from "../../../lib/redesign/format";
import type { Rally, Stat } from "../../../lib/redesign/mock/types";
import { parseMatchContacts } from "../../../lib/redesign/live/contacts";
import { adjacentRallyStart, atRallyEnd, rallyKindKey, filterFeed, feedItems, momentQuestion, rallyAt, rallyForPlayback, type PlayMode } from "./feed-logic";
import Rundown from "./rundown";
import { RATES, useCourtside, usesMatchChapters, type Feed, watchMatchOf } from "./store";
import { tr } from "./copy";
import { radioKeyDown } from "./radio-keys";
import { EvidenceLink } from "./parts";
import Theater from "./theater";
import Scrubber from "./scrubber";
import Rail from "./rail";
import { lensPaint } from "./theater";
import { snapshotName, snapshotStamp } from "./lens-draw";
import { saveSnapshot } from "./snapshot";
import s from "./courtside.module.css";
import w from "./watch.module.css";

const FEEDS: Feed[] = ["annotated", "source"];
const MODES: PlayMode[] = ["through", "stop", "loop"];

function Transport({ videoRef, overlay }: { videoRef: RefObject<HTMLVideoElement | null>; overlay: OverlayIndex | null }) {
  const { lang, match, frame, playing, rate, live, feed, layers, playMode, setPlaying, stepFrame, setFrame, setRate, setFeed, setLayers, setKeysOpen, setPlayMode } = useCourtside(useShallow((x) => ({ lang: x.lang, match: watchMatchOf(x), frame: x.frame, playing: x.playing, rate: x.rate, live: x.live, feed: x.feed, layers: x.layers, playMode: x.playMode, setPlaying: x.setPlaying, stepFrame: x.stepFrame, setFrame: x.setFrame, setRate: x.setRate, setFeed: x.setFeed, setLayers: x.setLayers, setKeysOpen: x.setKeysOpen, setPlayMode: x.setPlayMode })));
  const t = (k: string) => tr(lang, k);
  const [snap, setSnap] = useState<{ ok: boolean; text: string } | null>(null);
  const save = async () => {
    const v = videoRef.current;
    if (!v || !live) return;
    // Pause the element itself and wait for a pending seek, then stamp the frame the picture shows.
    v.pause();
    setPlaying(false);
    if (v.seeking) await new Promise<void>((resolve) => v.addEventListener("seeked", () => resolve(), { once: true }));
    const shown = frameAtTime(v.currentTime, match.fps, match.frameCount);
    setFrame(shown);
    const withLens = feed === "source" && overlay != null;
    const name = snapshotName(live.jobId, shown, withLens);
    const ok = await saveSnapshot({
      video: v, index: overlay, frame: shown, withLens, layers,
      paint: (px) => lensPaint(v, lang, px),
      stamp: snapshotStamp({ name: live.name, clock: formatClock(shown / match.fps), frame: shown, feedLabel: t(`feed_${feed}`), note: t("snapNote") }),
      fileName: name,
    });
    setSnap({ ok, text: ok ? t("snapSaved").replace("{file}", name) : t("snapFailed") });
  };
  // Fullscreen on the stage, so the scorebug, lens and lower thirds stay with the video.
  const fullscreen = () => {
    const el = document.getElementById("cs-stage");
    if (el && typeof el.requestFullscreen === "function") el.requestFullscreen().catch(() => setSnap({ ok: false, text: t("fullscreenFailed") }));
  };
  const copyLink = async () => {
    setPlaying(false);
    const url = `${window.location.origin}${withFrameParam(window.location.href, frame)}`;
    try {
      await navigator.clipboard.writeText(url);
      setSnap({ ok: true, text: t("linkCopied").replace("{frame}", String(frame)) });
    } catch {
      setSnap({ ok: false, text: `${t("linkCopyFailed")} ${url}` });
    }
  };
  const askMoment = () => {
    const st = useCourtside.getState();
    const at = rallyAt(match.rallies, frame);
    const rallyLabel = at ? `${t("rally")} ${at.ordinal} (${t(rallyKindKey(at.rally))})` : t("betweenRallies").toLowerCase();
    setPlaying(false);
    st.setAskDraft(momentQuestion(t("askMomentTemplate"), formatClock(frame / match.fps), frame, rallyLabel));
    st.setChannel("ask");
  };
  const jump = (dir: 1 | -1) => { const f = adjacentRallyStart(match.rallies, frame, dir); if (f != null) { setPlaying(false); setFrame(f); } };
  return (
    <div className={w.transport}>
      <div className={w.buttons} role="group" aria-label={t("transport")}>
        <button type="button" className={w.tBtn} onClick={() => jump(-1)} aria-label={t("prevRally")} title={`${t("prevRally")} ([)`}><ChevronFirst size={18} aria-hidden /></button>
        <button type="button" className={w.tBtn} onClick={() => stepFrame(-1)} aria-label={t("prevFrame")} title={`${t("prevFrame")} (←)`}><StepBack size={18} aria-hidden /></button>
        <button type="button" className={`${w.tBtn} ${w.play}`} onClick={() => setPlaying(!playing)} aria-label={playing ? t("pause") : t("play")} title={`${playing ? t("pause") : t("play")} (K)`} disabled={!live}>
          {playing ? <Pause size={20} aria-hidden /> : <Play size={20} aria-hidden />}
        </button>
        <button type="button" className={w.tBtn} onClick={() => stepFrame(1)} aria-label={t("nextFrame")} title={`${t("nextFrame")} (→)`}><StepForward size={18} aria-hidden /></button>
        <button type="button" className={w.tBtn} onClick={() => jump(1)} aria-label={t("nextRally")} title={`${t("nextRally")} (])`}><ChevronLast size={18} aria-hidden /></button>
      </div>
      <p className={w.clock}>
        <span>{formatClock(frame / match.fps)}</span><span className={w.clockDim}> / {formatClock(match.durationSec)}</span>
        <span className={w.clockFrame}>f{frame}<span className={w.clockDim}> / {match.frameCount - 1}</span></span>
      </p>
      <div className={w.tools}>
        <label className={w.tool}>
          <span>{t("rate")}</span>
          <select className={s.select} value={rate} onChange={(e) => setRate(Number(e.target.value))} disabled={!live}>
            {RATES.map((r) => <option key={r} value={r}>{r}×</option>)}
          </select>
        </label>
        {live && (
          <div className={w.tool}>
            <span id="cs-playmode">{t("playModeLabel")}</span>
            <div className={w.seg} role="radiogroup" aria-labelledby="cs-playmode" onKeyDown={radioKeyDown}>
              {MODES.map((m) => (
                <button key={m} type="button" role="radio" aria-checked={playMode === m} tabIndex={playMode === m ? 0 : -1} className={w.segBtn} onClick={() => setPlayMode(m)} title={t(`playMode_${m}_hint`)}>{t(`playMode_${m}`)}</button>
              ))}
            </div>
          </div>
        )}
        {live && (
          <button type="button" className={w.toolBtn} onClick={save}><Camera size={15} aria-hidden /> {t("snapSave")}</button>
        )}
        {live && <CompareToggle />}
        {live && <button type="button" className={w.toolBtn} onClick={fullscreen}><Maximize size={15} aria-hidden /> {t("fullscreen")}</button>}
        {live && <button type="button" className={w.toolBtn} onClick={copyLink}><Link2 size={15} aria-hidden /> {t("copyLink")}</button>}
        {live && <button type="button" className={w.toolBtn} onClick={askMoment}><MessageCircleQuestion size={15} aria-hidden /> {t("askMoment")}</button>}
        <button type="button" className={w.toolBtn} onClick={() => setKeysOpen(true)} aria-haspopup="dialog"><Keyboard size={15} aria-hidden /> {t("keysOpen")}</button>
        {live && (
          <div className={w.seg} role="radiogroup" aria-label={t("feedLabel")} onKeyDown={radioKeyDown}>
            {FEEDS.map((f) => (
              <button key={f} type="button" role="radio" aria-checked={feed === f} tabIndex={feed === f ? 0 : -1} className={w.segBtn} onClick={() => { setPlaying(false); setFeed(f); }}>{t(`feed_${f}`)}</button>
            ))}
          </div>
        )}
      </div>
      {live && (feed === "source" || live.info.courtPlane) && (
        <fieldset className={w.layers}>
          <legend className={w.kicker}>{t("lensTitle")}</legend>
          {feed === "source" && <>
            <label><input type="checkbox" checked={layers.boxes} onChange={(e) => setLayers({ boxes: e.target.checked })} /> {t("layerBoxes")}</label>
            <label><input type="checkbox" checked={layers.uncertainOnly} disabled={!layers.boxes} onChange={(e) => setLayers({ uncertainOnly: e.target.checked })} /> {t("layerUncertain")}</label>
            <label><input type="checkbox" checked={layers.tentative} disabled={!layers.boxes} onChange={(e) => setLayers({ tentative: e.target.checked })} /> {t("layerTentative")}</label>
            <label><input type="checkbox" checked={layers.trail} onChange={(e) => setLayers({ trail: e.target.checked })} /> {t("layerTrail")}</label>
          </>}
          {live.info.courtPlane && <label><input type="checkbox" checked={layers.court} onChange={(e) => setLayers({ court: e.target.checked })} /> {t("layerCourt")}</label>}
        </fieldset>
      )}
      <p className={w.snapMsg} role="status" aria-live="polite">{snap && <span data-ok={snap.ok}>{snap.text}</span>}</p>
    </div>
  );
}

const LOCALE = { en: "en-GB", vi: "vi-VN", de: "de-DE" } as const;

function statText(st: Stat | undefined, t: (k: string) => string, lang: keyof typeof LOCALE): string {
  if (!st || st.value == null) return st?.status === "not_evaluated" ? t("notEvaluated") : t("unavailable");
  return st.unit ? `${st.value.toLocaleString(LOCALE[lang])} ${st.unit}` : st.value.toLocaleString(LOCALE[lang]);
}

/** Side by side on or off: a toggle button (aria-pressed), so its state is announced. */
function CompareToggle() {
  const { lang, compare, setCompare } = useCourtside(useShallow((x) => ({ lang: x.lang, compare: x.compare, setCompare: x.setCompare })));
  return (
    <button type="button" className={w.toolBtn} aria-pressed={compare} onClick={() => setCompare(!compare)} title={tr(lang, "compareHint")}>
      <Columns2 size={15} aria-hidden /> {tr(lang, "compare")}
    </button>
  );
}

/** The numbers strip: each figure with its frame, or Unavailable / Not evaluated. Nothing is filled in. */
function Facts() {
  const { lang, match, fromMatch } = useCourtside(useShallow((x) => ({ lang: x.lang, match: watchMatchOf(x), fromMatch: usesMatchChapters(x) })));
  const t = (k: string) => tr(lang, k);
  const stat = (k: string) => match.stats.find((x) => x.key === k);
  const firstRally = [...match.rallies].sort((a, b) => a.start.frame - b.start.frame)[0] ?? null;
  const personRallies = match.rallies.filter((r) => r.origin === "person").length;
  const rallies = stat("rallies");
  const peak = stat("peakImageMotion");
  const review = filterFeed(feedItems(match), "review");
  const firstReview = review[0]?.evidence ?? null;
  const doc = useCourtside((x) => (x.live && x.matchDoc?.jobId === x.live.jobId ? x.matchDoc.raw : null));
  const contacts = useMemo(() => parseMatchContacts(doc), [doc]);
  const counted = contacts?.rows.filter((r) => r.status !== "rejected") ?? [];
  const byPerson = counted.filter((r) => r.status === "confirmed").length;
  const tiles: { key: string; label: string; value: string; sub?: React.ReactNode; muted?: boolean }[] = [
    fromMatch
      // With the match document's rallies, the tile counts the chapters Watch shows and says how many a person set.
      ? { key: "rallies", label: t("factRallies"), value: String(match.rallies.length), sub: <>{firstRally && <EvidenceLink e={firstRally.start} />} <span>{t("factRalliesMatch").replace("{n}", String(personRallies))}</span></> }
      : { key: "rallies", label: t("factRallies"), value: statText(rallies, t, lang), sub: <>{rallies?.evidence && <EvidenceLink e={rallies.evidence} />} <span>{t("unvalidated")}</span></> },
    { key: "review", label: t("factReview"), value: String(review.length), sub: firstReview ? <EvidenceLink e={firstReview} /> : <span>{t("none")}</span> },
    { key: "shuttle", label: t("factShuttle"), value: `${Math.round(match.coverage.shuttle * 100)}%`, sub: <span>{t("factShuttleSub")}</span> },
    {
      key: "peak", label: t("factPeak"), value: statText(peak, t, lang),
      sub: peak?.evidence ? (
        <>
          <EvidenceLink e={peak.evidence} /> <span>{peak.basis === "p99_step" ? t("factPeakBasis") : t("imageSpace")}</span>
          {peak.largest && <span className={w.factAside}>{t("factPeakLargest").replace("{v}", peak.largest.value.toLocaleString(LOCALE[lang])).replace("{n}", String(peak.largest.steps))} <EvidenceLink e={peak.largest.evidence} /></span>}
        </>
      ) : <span>{t("imageSpace")}</span>,
      muted: !peak || peak.value == null,
    },
    { key: "shots", label: t("factShots"), value: statText(stat("shots"), t, lang), muted: stat("shots")?.value == null, sub: <span>{stat("shots")?.value == null ? t("factShotsSub") : t("unvalidated")}</span> },
    {
      key: "contacts", label: t("factContacts"), value: contacts ? counted.length.toLocaleString(LOCALE[lang]) : t("unavailable"), muted: !contacts,
      sub: contacts ? (
        <>
          {counted[0] && <EvidenceLink e={{ frame: counted[0].frame, timeSec: counted[0].timeSec }} />}{" "}
          <span>{t("factContactsSub").replace("{n}", byPerson.toLocaleString(LOCALE[lang]))}</span>
        </>
      ) : <span>{t("factContactsNone")}</span>,
    },
    { key: "contact", label: t("factContact"), value: statText(stat("racketContact"), t, lang), muted: true, sub: <span>{t("factContactSub")}</span> },
    { key: "speed", label: t("factSpeed"), value: statText(stat("shuttleSpeed"), t, lang), muted: true, sub: <span>{t("factSpeedSub")}</span> },
  ];
  return (
    <section className={w.facts} aria-labelledby="cs-facts-h">
      <h2 id="cs-facts-h" className={w.kicker}>{t("factsTitle")}</h2>
      <dl className={w.factGrid}>
        {tiles.map((x) => (
          <div key={x.key} className={w.fact} data-muted={x.muted}>
            <dt>{x.label}</dt>
            <dd className={w.factValue}>{x.value}</dd>
            {x.sub && <dd className={w.factSub}>{x.sub}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

/**
 * Keeps the video and the shared playhead in step and applies the rally-end mode. It is the only part of Watch that
 * subscribes to every frame, so the rest of the page re-renders only when its own values change.
 */
function VideoSync({ videoRef, src }: { videoRef: RefObject<HTMLVideoElement | null>; src: string }) {
  const { match, frame, playing, rate, playMode, setFrame, setPlaying } = useCourtside(useShallow((x) => ({ match: watchMatchOf(x), frame: x.frame, playing: x.playing, rate: x.rate, playMode: x.playMode, setFrame: x.setFrame, setPlaying: x.setPlaying })));
  useFrameVideo(videoRef, { frame, playing, fps: match.fps, frameCount: match.frameCount, rate, src, setFrame, setPlaying });
  // Stop or loop at the end of the rally playback started in (rundown "Play", or the transport's mode).
  const playRally = useRef<Rally | null>(null);
  useEffect(() => {
    // Only the start of playback picks the rally; starting on its last frame plays on.
    if (playing) playRally.current = rallyForPlayback(match.rallies, useCourtside.getState().frame);
    else useCourtside.getState().setPlayOnce(false);
  }, [playing, match]);
  const playOnce = useCourtside((x) => x.playOnce);
  useEffect(() => {
    if (!playing) return;
    const step = atRallyEnd(playOnce && playMode === "through" ? "stop" : playMode, playRally.current, frame);
    if (step.kind === "none") return;
    setPlaying(false);
    setFrame(step.frame);
    if (step.kind === "loop") requestAnimationFrame(() => useCourtside.getState().setPlaying(true));
  }, [frame, playing, playMode, playOnce, setFrame, setPlaying]);
  return null;
}

const MemoFacts = memo(Facts);
const MemoRundown = memo(Rundown);
const MemoRail = memo(Rail);

export default function WatchScreen() {
  const { lang, match, live, feed, boot } = useCourtside(useShallow((x) => ({ lang: x.lang, match: watchMatchOf(x), live: x.live, feed: x.feed, boot: x.boot })));
  const t = (k: string) => tr(lang, k);
  const videoRef = useRef<HTMLVideoElement>(null);
  const src = live ? (feed === "annotated" ? live.annotatedUrl : live.sourceUrl) : "";

  const [overlay, setOverlay] = useState<{ jobId: string; index: OverlayIndex | null } | null>(null);
  useEffect(() => {
    if (!live) return;
    let on = true;
    loadOverlayFor(live, match.frameCount).then((index) => { if (on) setOverlay({ jobId: live.jobId, index }); });
    return () => { on = false; };
  }, [live, match.frameCount]);
  const index = live && overlay?.jobId === live.jobId ? overlay.index : null;

  if (boot === "probing") {
    return (
      <div className={w.layout} aria-busy="true">
        <div className={w.main}><div className={`${w.stage} ${s.skeleton}`} /><p className={s.muted} role="status">{t("bootProbing")}</p></div>
      </div>
    );
  }

  return (
    // One column on phones and tablets in reading order (video, controls, chapters, evidence, numbers, rundown); on
    // wide screens the evidence rail moves to the right column. The DOM order is the focus order in both.
    <div className={`${w.layout} ${w.flow}`}>
        <Theater videoRef={videoRef} overlay={index} />
        <p className={w.credit}>
          {live
            ? <>{t(feed === "annotated" ? "creditAnnotated" : "creditSource")}{live.credit ? <> · {t("licence")}: {live.credit.licence} · {t("attribution")}: {live.credit.attribution}</> : <> · {t("ownUpload")}</>}</>
            : t("creditMock")}
        </p>
        <Transport videoRef={videoRef} overlay={index} />
        <Scrubber overlay={index} />
        {live && feed === "source" && !index && <p className={w.fine} role="status">{overlay ? t("lensMissing") : t("lensLoading")}</p>}
        <MemoRail />
        <MemoFacts />
        <MemoRundown />
      <VideoSync videoRef={videoRef} src={src} />
    </div>
  );
}

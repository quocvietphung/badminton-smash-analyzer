"use client";

import { useShallow } from "zustand/react/shallow";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { boxesAt, containFit, type OverlayIndex } from "../../../lib/redesign/live/overlay";
import { lastPositions, rosterOfMatch } from "../../../lib/redesign/live/positions";
import { useEventCues, useVttUrl } from "../../../lib/redesign/live/use-vtt-tracks";
import { chaptersVtt, eventsVtt, type EventCuePayload } from "../../../lib/redesign/live/vtt";
import { formatClock, type Lang } from "../../../lib/redesign/format";
import type { MockMatch, PlayerId } from "../../../lib/redesign/mock/types";
import { NEEDS_REVIEW, rallyAt, rallyKindKey } from "./feed-logic";
import { useFollowerVideo } from "../../../lib/redesign/live/use-follower-video";
import { contactsAt, parseMatchContacts, type ContactRow } from "../../../lib/redesign/live/contacts";
import { useCourtside, watchMatchOf } from "./store";
import { tr } from "./copy";
import { PLAYER_VAR, PlayerBadge } from "./parts";
import { drawLens, type LensFocus, type LensPaint } from "./lens-draw";
import type { Layers } from "./store";
import w from "./watch.module.css";

const EVENT_HOLD_SEC = 1.5;

/** Reads a CSS custom property from the theatre so the canvas uses the same tokens as the page. */
function cssVar(el: HTMLElement, name: string, fallback: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}

/** The lens colours and words from the page's tokens, for the live lens and the snapshot. */
export function lensPaint(el: HTMLElement, lang: Lang, fontPx = 12): LensPaint {
  return {
    player: (p) => cssVar(el, PLAYER_VAR[p], "#888888"),
    unassigned: cssVar(el, "--unassigned", "#888888"),
    badgeInk: cssVar(el, "--badge-ink", "#ffffff"),
    shuttle: cssVar(el, "--shuttle", "#ffd400"),
    label: (p) => (p ? tr(lang, `p${p.slice(1)}short`) : tr(lang, "unassignedShort")),
    fontPx,
  };
}

/** The lab's own lens over the source video, redrawn for each frame at the device pixel ratio. */
export function Lens({ index, frame, stageRef, focus, layersOverride }: {
  index: OverlayIndex; frame: number; stageRef: RefObject<HTMLDivElement | null>; focus?: LensFocus; layersOverride?: Layers;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const storeLayers = useCourtside((x) => x.layers);
  const layers = layersOverride ?? storeLayers;
  const lang = useCourtside((x) => x.lang);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [stageRef]);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !index.width || !index.height || size.w === 0) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(size.w * dpr);
    c.height = Math.round(size.h * dpr);
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    drawLens(ctx, index, frame, containFit(index.width, index.height, size.w, size.h), layers, lensPaint(c, lang), focus);
  }, [index, frame, size, layers, lang, focus]);
  return <canvas ref={canvasRef} className={w.lens} aria-hidden />;
}

/** Court plane: each player's last court position at or before the frame (normalised doubles template). */
function CourtView({ match, frame, inset = false }: { match: MockMatch; frame: number; inset?: boolean }) {
  const lang = useCourtside((x) => x.lang);
  const t = (k: string) => tr(lang, k);
  const pos = lastPositions(match, frame);
  const W = 61, L = 134;
  const any = pos.some((p) => p.d);
  return (
    <figure className={inset ? w.courtInset : w.courtFig}>
      <svg viewBox={`-6 -6 ${W + 12} ${L + 12}`} className={w.court} role="img" aria-label={t("courtAria")}>
        <rect x={0} y={0} width={W} height={L} className={w.courtLines} />
        <line x1={0} x2={W} y1={L / 2} y2={L / 2} className={w.courtNet} />
        <line x1={0} x2={W} y1={L / 2 - 19.8} y2={L / 2 - 19.8} className={w.courtLines} />
        <line x1={0} x2={W} y1={L / 2 + 19.8} y2={L / 2 + 19.8} className={w.courtLines} />
        <line x1={W / 2} x2={W / 2} y1={0} y2={L / 2 - 19.8} className={w.courtLines} />
        <line x1={W / 2} x2={W / 2} y1={L / 2 + 19.8} y2={L} className={w.courtLines} />
        <line x1={4.6} x2={4.6} y1={0} y2={L} className={w.courtLines} />
        <line x1={W - 4.6} x2={W - 4.6} y1={0} y2={L} className={w.courtLines} />
        {pos.map(({ player, d }) => d && (
          <g key={player} transform={`translate(${d.x * W} ${d.y * L})`}>
            <circle r={4.2} style={{ fill: `var(${PLAYER_VAR[player]})` }} stroke="var(--court-bg)" strokeWidth={0.8} />
            <text textAnchor="middle" dy={1.6} className={w.courtNum}>{player.slice(1)}</text>
          </g>
        ))}
      </svg>
      <figcaption className={inset ? w.visuallyHidden : w.courtCap}>
        {any ? t("courtCaption") : t("courtNone")}
      </figcaption>
    </figure>
  );
}

/** A contact caption in words: what it is (candidate or a person's decision), who, and the shot label with its source. */
function contactLine(lang: "en" | "vi" | "de", r: ContactRow): string {
  const t = (k: string) => tr(lang, k);
  const what = r.status === "confirmed" ? t(r.source === "manual" ? "ctStatusAdded" : "ctStatusConfirmed") : t("ctStatusCandidate");
  const label = !r.shot ? "" : r.shot.source === "manual" ? ` · ${t(`shot_${r.shot.type}`)} (${t("ctLabelPerson")})`
    : r.shot.source === "trajectory_estimate" ? ` · ${t(`shot_${r.shot.type}`)} (${t("ctLabelEstimate")})` : "";
  return `${t("lowerContact")} · ${what}${label}`;
}

function eventLine(lang: "en" | "vi" | "de", p: EventCuePayload): string {
  return `${tr(lang, `p${p.player.slice(1)}`)} · ${tr(lang, `kind_${p.kind}`)} · ${Math.round(p.confidence * 100)}%`;
}

/**
 * The theatre: the video (annotated, or source with the lens), or the court plane; the scorebug; the lower third
 * driven by the WebVTT metadata track's cuechange; the chapters track for the browser's own chapter support.
 */
export default function Theater({ videoRef, overlay }: { videoRef: RefObject<HTMLVideoElement | null>; overlay: OverlayIndex | null }) {
  const compare = useCourtside((x) => x.compare);
  const { lang, match, live, frame, feed, layers, setPlaying } = useCourtside(useShallow((x) => ({ lang: x.lang, match: watchMatchOf(x), live: x.live, frame: x.frame, feed: x.feed, layers: x.layers, setPlaying: x.setPlaying })));
  const t = (k: string) => tr(lang, k);
  const stageRef = useRef<HTMLDivElement>(null);
  const src = live ? (feed === "annotated" ? live.annotatedUrl : feed === "source" ? live.sourceUrl : null) : null;
  const [errorSrc, setErrorSrc] = useState<string | null>(null);
  const videoError = src != null && errorSrc === src;

  const chapters = useMemo(() => chaptersVtt(match.rallies, match.fps, (r) => `${tr(lang, "rally")} ${r.index} · ${tr(lang, rallyKindKey(r))}`), [match, lang]);
  const events = useMemo(() => eventsVtt(match.identityEvents, EVENT_HOLD_SEC), [match]);
  const chaptersUrl = useVttUrl(live ? chapters : null);
  const eventsUrl = useVttUrl(live ? events : null);
  const cues = useEventCues(videoRef, "identity-events", src, eventsUrl);

  // Without a video (court view, or the offline example) the lower third comes from the same events by frame.
  const fromData = useMemo(() => {
    if (src) return [] as EventCuePayload[];
    const hold = Math.round(EVENT_HOLD_SEC * match.fps);
    return match.identityEvents
      .filter((e) => frame >= e.evidence.frame && frame < e.evidence.frame + hold)
      .map((e) => ({ id: e.id, frame: e.evidence.frame, player: e.player, kind: e.kind, confidence: e.confidence }));
  }, [src, match, frame]);
  const lower = (src ? cues : fromData).slice(-2);
  const docRaw = useCourtside((x) => (x.live && x.matchDoc?.jobId === x.live.jobId ? x.matchDoc.raw : null));
  const contactRows = useMemo(() => parseMatchContacts(docRaw)?.rows ?? [], [docRaw]);
  const contactNow = contactsAt(contactRows, frame, Math.round(EVENT_HOLD_SEC * match.fps));

  const at = rallyAt(match.rallies, frame);
  const time = frame / match.fps;
  const present: PlayerId[] = overlay ? boxesAt(overlay, frame).flatMap((b) => (b.player ? [b.player] : [])) : [];
  const roster = rosterOfMatch(match);

  return (
    <div className={w.theater} data-compare={compare && live && src ? "true" : undefined}>
      <div ref={stageRef} className={w.stage} data-feed={src ? "video" : "court"} id="cs-stage">
        {src ? (
          <>
            <video
              key={src}
              ref={videoRef}
              className={w.video}
              src={src}
              preload="auto"
              playsInline
              muted
              onEnded={() => setPlaying(false)}
              onError={() => setErrorSrc(src)}
              aria-label={feed === "annotated" ? t("videoAnnotated") : t("videoSource")}
            >
              {chaptersUrl && <track kind="chapters" label="rallies" srcLang={lang} src={chaptersUrl} default />}
              {eventsUrl && <track kind="metadata" label="identity-events" src={eventsUrl} />}
            </video>
            {feed === "source" && overlay && <Lens index={overlay} frame={frame} stageRef={stageRef} />}
            {layers.court && live?.info.courtPlane && <CourtView match={match} frame={frame} inset />}
            {videoError && (
              <div className={w.stageMsg} role="alert">
                <p>{t("videoError")}</p>
                <button type="button" className={w.stageBtn} onClick={() => useCourtside.getState().setFeed(feed === "annotated" ? "source" : "annotated")}>
                  {t(feed === "annotated" ? "videoTrySource" : "videoTryAnnotated")}
                </button>
              </div>
            )}
          </>
        ) : (
          <CourtView match={match} frame={frame} />
        )}
        <div className={w.bug} role="group" aria-label={t("scorebug")}>
          <span className={w.bugRally}>{at ? `${t("rallyShort")} ${at.ordinal}/${match.rallies.length}` : t("betweenRallies")}</span>
          <span className={w.bugTime}>{formatClock(time)}</span>
          <span className={w.bugFrame}>f{frame}</span>
          {overlay && src && (
            <span className={w.bugPlayers} role="group" aria-label={t("onScreen")}>
              {roster.map((p) => <PlayerBadge key={p} player={p} dim={!present.includes(p)} small />)}
            </span>
          )}
        </div>
        <ul className={w.lower} aria-live="polite" aria-label={t("lowerThird")}>
          {lower.map((p) => (
            <li key={p.id} className={w.lowerItem} data-review={NEEDS_REVIEW.has(p.kind)}>
              <PlayerBadge player={p.player} small />
              <span>{eventLine(lang, p)}</span>
              <span className={w.mono}>f{p.frame}</span>
            </li>
          ))}
          {contactNow.map((r) => (
            <li key={`c-${r.id}`} className={w.lowerItem} data-contact={r.status === "confirmed" ? "decided" : "candidate"}>
              {r.player === "P1" || r.player === "P2" || r.player === "P3" || r.player === "P4" ? <PlayerBadge player={r.player} small /> : <span className={w.lowerNoPlayer} aria-hidden>?</span>}
              <span className={w.lowerDiamond} data-decided={r.status === "confirmed" ? "true" : undefined} aria-hidden />
              <span>{contactLine(lang, r)}</span>
              <span className={w.mono}>f{r.frame}</span>
            </li>
          ))}
        </ul>
      </div>
      {compare && live && src && <CompareStage other={feed === "annotated" ? "source" : "annotated"} overlay={overlay} />}
    </div>
  );
}

/**
 * The other video beside the main one (side by side): the source with the lens next to the annotated video, or the
 * other way round. It follows the shared playhead and never drives it; muted, no controls of its own.
 */
function CompareStage({ other, overlay }: { other: "annotated" | "source"; overlay: OverlayIndex | null }) {
  const { lang, live, match, frame, playing, rate } = useCourtside(useShallow((x) => ({ lang: x.lang, live: x.live, match: x.match, frame: x.frame, playing: x.playing, rate: x.rate })));
  const ref = useRef<HTMLVideoElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const src = live ? (other === "annotated" ? live.annotatedUrl : live.sourceUrl) : "";
  useFollowerVideo(ref, { frame, playing, fps: match.fps, rate, src });
  const [failed, setFailed] = useState<string | null>(null);
  if (!live) return null;
  return (
    <figure className={w.compare}>
      <div ref={stage} className={w.stage}>
        <video ref={ref} key={src} className={w.video} src={src} preload="auto" playsInline muted onError={() => setFailed(src)} aria-label={tr(lang, other === "annotated" ? "videoAnnotated" : "videoSource")} />
        {other === "source" && overlay && failed !== src && <Lens index={overlay} frame={frame} stageRef={stage} />}
        {failed === src && <div className={w.stageMsg} role="alert"><p>{tr(lang, "compareFailed")}</p></div>}
      </div>
      <figcaption className={w.compareCap}>{tr(lang, `feed_${other}`)} · {tr(lang, "compareFollows")}</figcaption>
    </figure>
  );
}

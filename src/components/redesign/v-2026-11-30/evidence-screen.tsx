"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useRef, useState } from "react";
import type { LiveSource } from "../../../lib/redesign/live/adapter";
import { lastPositions } from "../../../lib/redesign/live/positions";
import { useFrameVideo } from "../../../lib/redesign/live/use-frame-video";
import { LensCanvas, type LensTokens } from "../../../lib/redesign/live/lens-canvas";
import type { PlayerId } from "../../../lib/redesign/mock/types";
import { adjacentEvent, shotLabelKey, eventsNear, formatEvidence, frameToTime } from "../../../lib/redesign/format";
import { useAlmanac } from "./store";
import { OpenItemsLink, useOpenFrames } from "./open-items";
import { tr } from "./copy";
import { PlayerMark, PlayerShape } from "./parts";
import { CourtLines, COURT } from "./court-map";
import s from "./shell.module.css";
import e from "./evidence.module.css";
import v from "./viz.module.css";

const Waveform = dynamic(() => import("./waveform"), { ssr: false, loading: () => <div className={e.skeleton} role="status" aria-label="loading" /> });
const LENS_TOKENS: LensTokens = { players: { P1: "--p1", P2: "--p2", P3: "--p3", P4: "--p4" }, unassigned: "--ink-2", ink: "--paper", shuttle: "--accent" };

/**
 * The backend's annotated video, or the original with the shared lens (image-space boxes and shuttle trail), kept on
 * the shared playhead frame by frame.
 */
function LiveVideo({ live }: { live: LiveSource }) {
  const { lang, frame, playing, setFrame, setPlaying } = useAlmanac();
  const t = (k: string) => tr(lang, k);
  const ref = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<"annotated" | "lens">("annotated");
  const [failed, setFailed] = useState(false);
  const [lensState, setLensState] = useState<"loading" | "ready" | "missing">("loading");
  const src = view === "annotated" ? live.annotatedUrl : live.sourceUrl;
  const label = useCallback((p: PlayerId | null) => (p ? tr(lang, `lens${p}`) : tr(lang, "lensTrack")), [lang]);
  useFrameVideo(ref, { frame, playing, fps: live.info.fps, frameCount: live.info.frameCount, src, setFrame, setPlaying });
  return (
    <figure className={e.video}>
      <div className={e.viewSwitch} role="group" aria-label={t("evViewLabel")}>
        <button className={s.btnGhost} aria-pressed={view === "annotated"} onClick={() => { setFailed(false); setView("annotated"); }}>{t("evAnnotated")}</button>
        <button className={s.btnGhost} aria-pressed={view === "lens"} onClick={() => { setFailed(false); setView("lens"); }}>{t("evLens")}</button>
      </div>
      {failed ? <p className={s.note} role="alert">{t("liveVideoFailed")}</p> : (
        <div ref={stageRef} className={e.videoBox}>
          <video key={src} ref={ref} src={src} preload="auto" playsInline muted aria-label={`${t("liveVideoLabel")}: ${live.name}`}
            onLoadedMetadata={(ev) => { ev.currentTarget.currentTime = (useAlmanac.getState().frame + 0.5) / live.info.fps; }}
            onEnded={() => setPlaying(false)} onError={() => { setPlaying(false); setFailed(true); }} />
          {view === "lens" && (
            <LensCanvas live={live} frame={frame} frameCount={live.info.frameCount} stageRef={stageRef} tokens={LENS_TOKENS} label={label} className={e.lens} onState={setLensState} />
          )}
          {view === "lens" && lensState !== "ready" && <p className={e.lensState} role="status">{t(lensState === "loading" ? "lensLoading" : "lensMissing")}</p>}
        </div>
      )}
      <figcaption className={s.note}>
        {view === "lens" ? t("evLensNote") : t("liveVideoNote")}
        {live.credit && <> {t("liveLicence")}: {live.credit.licence}. {live.credit.attribution}</>}
      </figcaption>
    </figure>
  );
}

export default function EvidenceScreen() {
  const { lang, frame, setFrame, stepFrame, match: M, live, playing, setPlaying } = useAlmanac();
  const { frames: openFrames, known: openKnown } = useOpenFrames();
  const prevOpen = openFrames.filter((f) => f < frame).at(-1);
  const nextOpen = openFrames.find((f) => f > frame);
  const EVENT_FRAMES = useMemo(() => [...M.shots.map((x) => x.evidence.frame), ...M.identityEvents.map((x) => x.evidence.frame)], [M]);
  const t = (k: string) => tr(lang, k);
  const now = { timeSec: frameToTime(frame, M.fps), frame };
  const near = eventsNear(M.shots.map((x) => ({ frame: x.evidence.frame, shot: x })), frame, M.fps);
  const nearId = eventsNear(M.identityEvents.map((x) => ({ frame: x.evidence.frame, ev: x })), frame, M.fps);
  // Each player's last detection at or before the playhead (court-plane estimate); none before the first.
  const pos = lastPositions(M, frame);
  const seen = pos.map((p) => p.d?.frame).filter((f): f is number => f != null);
  const idLabel = { uncertain: "idUncertain", swap_candidate: "idSwap", resolved_manual: "idResolved", initialised: "idInitialised", lost: "idLost", recovered: "idRecovered", other: "idOther" } as const;

  return (
    <section aria-labelledby="ev-h" className={s.fade}>
      <h1 id="ev-h" className={s.title}>{t("evidenceTitle")}</h1>
      <p className={s.lead}>{t("evidenceLead")}</p>

      {live && <LiveVideo key={live.jobId} live={live} />}
      <p className={e.readout} aria-live="off"><span className={s.mono}>{formatEvidence(now)}</span></p>
      <Waveform />

      <div className={e.transport} role="group" aria-label={t("playhead")}>
        <button className={s.btnGhost} onClick={() => setFrame(adjacentEvent(EVENT_FRAMES, frame, -1))}>⏮ {t("prevEvent")}</button>
        <button className={s.btnGhost} onClick={() => stepFrame(-10)} aria-label="−10 f">−10</button>
        <button className={s.btnGhost} onClick={() => stepFrame(-1)} aria-label="−1 f">−1</button>
        {live && <button className={s.btnGhost} onClick={() => setPlaying(!playing)} aria-pressed={playing}>{playing ? `⏸ ${t("pause")}` : `▶ ${t("play")}`}</button>}
        <button className={s.btnGhost} onClick={() => stepFrame(1)} aria-label="+1 f">+1</button>
        <button className={s.btnGhost} onClick={() => stepFrame(10)} aria-label="+10 f">+10</button>
        <button className={s.btnGhost} onClick={() => setFrame(adjacentEvent(EVENT_FRAMES, frame, 1))}>{t("nextEvent")} ⏭</button>
      </div>

      <div className={e.openNav} role="group" aria-label={t("evOpenLabel")}>
        <button className={s.btnGhost} disabled={!openKnown || prevOpen == null} onClick={() => prevOpen != null && setFrame(prevOpen)}>◀ {t("evPrevOpen")}</button>
        <button className={s.btnGhost} disabled={!openKnown || nextOpen == null} onClick={() => nextOpen != null && setFrame(nextOpen)}>{t("evNextOpen")} ▶</button>
        <OpenItemsLink className={e.openLink} />
      </div>

      <div className={e.cols}>
        <figure className={v.fig}>
          <svg viewBox={`-6 -6 ${COURT.w + 12} ${COURT.h + 12}`} className={v.court} role="img" aria-label={`${t("courtTitle")} ${formatEvidence(now)}`}>
            <CourtLines />
            {pos.map(({ player, d }) => d && <PlayerShape key={player} id={player} cx={d.x * COURT.w} cy={d.y * COURT.h} r={3.2} className={v[player.toLowerCase() as "p1"]} />)}
          </svg>
          <figcaption className={v.cap}>
            {t("estimateTag")} · {seen.length ? `f${Math.max(...seen)}` : t("unavailable")}
            {live && !live.info.courtPlane && <> · {t("liveNoCourt")}</>}
          </figcaption>
        </figure>
        <div>
          <h2 className={s.h2}>{t("eventsHeading")}</h2>
          {near.length + nearId.length === 0 && <p className={s.note}>{t("noEvents")}</p>}
          <ul className={e.list}>
            {near.map(({ shot }) => (
              <li key={shot.id}>
                <button className={e.rowBtn} onClick={() => setFrame(shot.evidence.frame)}>
                  <span className={s.mono}>{formatEvidence(shot.evidence)}</span> <PlayerMark id={shot.player} /> <span className={s.tag}>{t(shotLabelKey(shot.label))}</span>
                </button>
              </li>
            ))}
            {nearId.map(({ ev }) => (
              <li key={ev.id}>
                <button className={e.rowBtn} onClick={() => setFrame(ev.evidence.frame)}>
                  <span className={s.mono}>{formatEvidence(ev.evidence)}</span> <PlayerMark id={ev.player} /> <span className={s.tagWarn}>▲ {t(idLabel[ev.kind as keyof typeof idLabel] ?? idLabel.uncertain)}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className={s.note}>{t("unvalidated")}</p>
        </div>
      </div>
    </section>
  );
}

"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Group, Panel as ResizePanel, Separator } from "react-resizable-panels";
import { ChevronsLeft, ChevronsRight, ChevronLeft, ChevronRight, Pause, Play, ZoomIn, ZoomOut, Maximize2 } from "lucide-react";
import { eventsNear, shotLabelKey } from "../../../lib/redesign/format";
import { frameAtTime, timeForFrame, type LiveSource } from "../../../lib/redesign/live/adapter";
import { useRoom } from "./store";
import { tr } from "./copy";
import { eventFrames, lateralSeries, nextPlaybackRate, positionsAt, timecode, zoomWindow, courtPoint, rosterOf } from "./logic";
import { PLAYER_DASH, PLAYER_VAR } from "./players";
import { CourtLines, PlayerGlyph } from "./court";
import { KIND_KEY } from "./kinds";
import { Ev, PlayerTag } from "./parts";
import Timeline from "./timeline";
import LiveLens from "./live-lens";
import s from "./cutting-room.module.css";
import w from "./workbench.module.css";

const Chart = dynamic(() => import("./chart"), { ssr: false, loading: () => <div className={s.skeleton} style={{ height: 110 }} aria-hidden /> });

function useNarrow(px: number) {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${px}px)`);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [px]);
  return narrow;
}

function Btn({ label, onClick, children, primary, disabled }: { label: string; onClick: () => void; children: React.ReactNode; primary?: boolean; disabled?: boolean }) {
  return <button className={w.iconBtn} aria-label={label} title={label} onClick={onClick} data-primary={primary} disabled={disabled}>{children}</button>;
}

function Transport() {
  const { lang, frame, playing, rate, win, setFrame, stepFrame, setPlaying, setRate, setWin, match: m, live } = useRoom();
  const t = (k: string) => tr(lang, k);
  const events = useMemo(() => eventFrames(m), [m]);

  // Mock playback: advance by rate x fps frames per second. A local analysis is driven by its video instead.
  useEffect(() => {
    if (!playing || live) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const tick = (now: number) => {
      acc += ((now - last) / 1000) * m.fps * useRoom.getState().rate;
      last = now;
      const whole = Math.floor(acc);
      if (whole > 0) {
        acc -= whole;
        const st = useRoom.getState();
        if (st.frame + whole >= m.frameCount - 1) { st.setFrame(m.frameCount - 1); st.setPlaying(false); return; }
        st.stepFrame(whole);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, m, live]);

  const jump = (dir: -1 | 1) => {
    const f = dir === 1 ? events.find((x) => x > frame) : [...events].reverse().find((x) => x < frame);
    if (f != null) setFrame(f);
  };
  return (
    <div className={w.transport} role="toolbar" aria-label={t("workbenchTitle")}>
      <Btn label={t("prevEvent")} onClick={() => jump(-1)}><ChevronsLeft size={16} /></Btn>
      <Btn label={t("stepBack")} onClick={() => stepFrame(-1)} disabled={frame === 0}><ChevronLeft size={16} /></Btn>
      <Btn label={playing ? t("pause") : t("play")} primary onClick={() => setPlaying(!playing)}>{playing ? <Pause size={16} /> : <Play size={16} />}</Btn>
      <Btn label={t("stepForward")} onClick={() => stepFrame(1)} disabled={frame === m.frameCount - 1}><ChevronRight size={16} /></Btn>
      <Btn label={t("nextEvent")} onClick={() => jump(1)}><ChevronsRight size={16} /></Btn>
      <span className={w.tcode} aria-live="off">{timecode(frame, m.fps)} · {t("frame")} {frame}</span>
      <span className={w.gap} />
      <button className={`${w.iconBtn} ${w.rateBtn}`} onClick={() => setRate(nextPlaybackRate(rate))} aria-label={`${t("rate")} ${rate}×`}>{rate}×</button>
      <Btn label={t("zoomOut")} onClick={() => setWin(zoomWindow(win, 2, frame / m.fps, m.durationSec))}><ZoomOut size={16} /></Btn>
      <Btn label={t("zoomIn")} onClick={() => setWin(zoomWindow(win, 0.5, frame / m.fps, m.durationSec))}><ZoomIn size={16} /></Btn>
      <Btn label={t("zoomAll")} onClick={() => setWin({ start: 0, end: m.durationSec })}><Maximize2 size={16} /></Btn>
    </div>
  );
}

/**
 * The analysis video at the shared playhead. While it plays, the video drives the playhead (one update per
 * presented frame); while it is paused, a step, an event jump or a timeline click seeks the video to that frame.
 * "Annotated" is the backend's output video with its boxes, identities and shuttle path drawn in.
 */
function LiveStage({ live }: { live: LiveSource }) {
  const { lang, frame, playing, rate, setFrame, setPlaying, match } = useRoom();
  const t = (k: string) => tr(lang, k);
  const video = useRef<HTMLVideoElement>(null);
  const [view, setView] = useState<"annotated" | "original" | "lens">("annotated");
  const stageRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const { fps, frameCount } = live.info;
  const src = view === "annotated" ? live.annotatedUrl : live.sourceUrl;

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (playing) v.play().catch(() => setPlaying(false));
    else v.pause();
  }, [playing, setPlaying, src]);

  useEffect(() => { if (video.current) video.current.playbackRate = rate; }, [rate, src]);

  // Playing: the presented frame moves the playhead.
  useEffect(() => {
    const v = video.current;
    if (!v || !playing) return;
    let handle = 0;
    let raf = 0;
    if (typeof v.requestVideoFrameCallback === "function") {
      const onFrame: VideoFrameRequestCallback = (_now, meta) => {
        setFrame(frameAtTime(meta.mediaTime, fps, frameCount));
        handle = v.requestVideoFrameCallback(onFrame);
      };
      handle = v.requestVideoFrameCallback(onFrame);
    } else {
      const tick = () => { setFrame(frameAtTime(v.currentTime, fps, frameCount)); raf = requestAnimationFrame(tick); };
      raf = requestAnimationFrame(tick);
    }
    return () => {
      if (handle && typeof v.cancelVideoFrameCallback === "function") v.cancelVideoFrameCallback(handle);
      cancelAnimationFrame(raf);
    };
  }, [playing, fps, frameCount, setFrame, src]);

  // Paused: the playhead moves the video. Skipped when the video already shows that frame.
  useEffect(() => {
    const v = video.current;
    if (!v || playing || v.readyState < 1) return;
    if (frameAtTime(v.currentTime, fps, frameCount) !== frame) v.currentTime = timeForFrame(frame, fps);
  }, [frame, playing, fps, frameCount, src]);

  const pos = positionsAt(match, frame);
  return (
    <div className={w.liveStage}>
      <div className={w.liveBar}>
        <div className={s.seg} role="group" aria-label={t("liveVideoLabel")}>
          <button className={s.segBtn} aria-pressed={view === "annotated"} onClick={() => { setFailed(false); setView("annotated"); }}>{t("liveAnnotated")}</button>
          <button className={s.segBtn} aria-pressed={view === "original"} onClick={() => { setFailed(false); setView("original"); }}>{t("liveOriginal")}</button>
          <button className={s.segBtn} aria-pressed={view === "lens"} onClick={() => { setFailed(false); setView("lens"); }}>{t("liveLens")}</button>
        </div>
        <span className={s.mono}>{timecode(frame, fps)} · {t("frame")} {frame}</span>
        {rosterOf(match).map((p) => (
          <span key={p}><PlayerTag id={p} /> <span className={s.mono}>{pos[p] && pos[p]!.frame === frame ? `${Math.round(pos[p]!.confidence * 100)}%` : "—"}</span></span>
        ))}
      </div>
      {failed ? (
        <p className={w.videoError} role="alert">{t("liveVideoFailed")}</p>
      ) : (
        <div ref={stageRef} className={w.videoBox}>
        <video
          key={src}
          ref={video}
          className={w.video}
          src={src}
          preload="auto"
          playsInline
          muted
          aria-label={`${t("liveVideoLabel")}: ${live.name}`}
          onLoadedMetadata={(e) => { e.currentTarget.playbackRate = rate; e.currentTarget.currentTime = timeForFrame(useRoom.getState().frame, fps); }}
          onEnded={() => setPlaying(false)}
          onError={() => { setPlaying(false); setFailed(true); }}
        />
        {view === "lens" && <LiveLens live={live} frame={frame} frameCount={frameCount} stageRef={stageRef} lang={lang} />}
        </div>
      )}
      {view === "lens" && <p className={s.note} style={{ margin: 0 }}>{t("liveLensNote")}</p>}
      <p className={s.note} style={{ margin: 0 }}>{t("liveStageNote")}</p>
      {live.credit && <p className={s.note} style={{ margin: 0 }}>{t("liveLicence")}: {live.credit.licence}. {live.credit.attribution}</p>}
    </div>
  );
}

function Stage() {
  const { lang, frame, match } = useRoom();
  const t = (k: string) => tr(lang, k);
  const pos = positionsAt(match, frame);
  return (
    <div className={w.stageWrap}>
      <svg viewBox="-6 -6 73 146" className={w.stageSvg} role="img" aria-label={t("stageHeading")}>
        <CourtLines />
        {rosterOf(match).map((p) => {
          const d = pos[p];
          if (!d) return null;
          const c = courtPoint(d.x, d.y);
          return <g key={p} className={w.player}><PlayerGlyph id={p} x={c.x} y={c.y} r={4.6} /></g>;
        })}
      </svg>
      <div className={w.readout}>
        <span className={s.chip}>{t("estimateTag")}</span>
        <div className={w.big}>{timecode(frame, match.fps)}</div>
        <div className={s.mono}>{t("frame")} {frame}</div>
        {rosterOf(match).map((p) => (
          <div key={p}><PlayerTag id={p} /> <span className={s.mono}>{pos[p] ? `${Math.round(pos[p]!.confidence * 100)}%` : t("unavailable")}</span></div>
        ))}
        <p className={s.note}>{t("stageNote")}</p>
      </div>
    </div>
  );
}

function Inspector() {
  const { lang, frame, match, live } = useRoom();
  const [tab, setTab] = useState<"events" | "notes">("events");
  const t = (k: string) => tr(lang, k);
  const near = useMemo(() => {
    const evs = [
      ...match.shots.map((x) => ({ id: x.id, frame: x.evidence.frame, ev: x.evidence, player: x.player, label: t(shotLabelKey(x.label)), kind: "shot" as const })),
      ...match.identityEvents.map((x) => ({ id: x.id, frame: x.evidence.frame, ev: x.evidence, player: x.player, label: t(KIND_KEY[x.kind]), kind: "identity" as const })),
    ];
    return eventsNear(evs, frame, match.fps);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame, lang, match]);
  return (
    <div>
      <div className={w.tabs} role="tablist" aria-label={t("inspector")}>
        {(["events", "notes"] as const).map((k) => (
          <button key={k} role="tab" id={`tab-${k}`} aria-selected={tab === k} aria-controls={`panel-${k}`} className={w.tab} onClick={() => setTab(k)}>
            {t(k === "events" ? "tabEvents" : "tabNotes")}
          </button>
        ))}
      </div>
      {tab === "events" ? (
        <div role="tabpanel" id="panel-events" aria-labelledby="tab-events">
          <p className={s.note} style={{ marginTop: 0 }}>{t("eventNear")}</p>
          {near.length === 0 ? <p>{t("noEventNear")}</p> : (
            <ul className={w.evList} aria-live="polite">
              {near.map((e) => (
                <li key={e.id} className={w.evItem}>
                  <span><PlayerTag id={e.player} /> · {e.label}</span>
                  <Ev e={e.ev} />
                </li>
              ))}
            </ul>
          )}
          <p className={s.note}>{t("unvalidated")}</p>
        </div>
      ) : (
        <div role="tabpanel" id="panel-notes" aria-labelledby="tab-notes">
          {live ? (
            <dl className={w.liveFacts}>
              <dt>{t("liveSourceName")}</dt><dd>{live.name}</dd>
              <dt>{t("liveJob")}</dt><dd className={s.mono}>{live.jobId}</dd>
              <dt>{t("liveVideoFacts")}</dt><dd className={s.mono}>{live.info.width ?? "—"}×{live.info.height ?? "—"} · {live.info.fps} fps · {live.info.frameCount} {t("frame")}</dd>
              <dt>{t("tileCalibration")}</dt><dd>{live.info.courtPlane ? t("calibrationValue") : t("unavailable")}</dd>
            </dl>
          ) : <p>{t("notesBody")}</p>}
          {live?.info.partialPlayers && <p className={s.note}>{t("livePartial").replace("{n}", String(live.info.identities))}</p>}
        </div>
      )}
    </div>
  );
}

export default function WorkbenchScreen() {
  const { lang, win, match, live } = useRoom();
  const noCourt = live != null && !live.info.courtPlane;
  const t = (k: string) => tr(lang, k);
  const narrow = useNarrow(899);
  const series = useMemo(() => lateralSeries(match, 2), [match]);
  const lateral = useMemo(() => rosterOf(match).map((p) => ({ label: p, values: series.by[p] ?? [], color: PLAYER_VAR[p], dash: PLAYER_DASH[p] })), [series, match]);
  const motionT = useMemo(() => match.activityBins.map((_, i) => (i * match.durationSec) / match.activityBins.length), [match]);
  const motion = useMemo(() => [{ label: "motion", values: match.activityBins, color: "var(--accent-text)", fill: true }], [match]);
  const stage = live ? <LiveStage key={live.jobId} live={live} /> : <Stage />;

  return (
    <div className={w.wb} style={narrow ? { height: "auto" } : undefined}>
      <Transport />
      {narrow ? (
        <div className={w.stackMobile}>
          <div className={w.pane}>{stage}</div>
          <div className={w.pane}><Inspector /></div>
          <Timeline />
        </div>
      ) : (
        <Group orientation="vertical" className={w.group}>
          <ResizePanel defaultSize="52" minSize="25">
            <Group orientation="horizontal">
              <ResizePanel defaultSize="62" minSize="30"><div className={w.pane} style={{ height: "100%" }}>{stage}</div></ResizePanel>
              <Separator className={w.sepH} aria-label={t("inspector")} />
              <ResizePanel defaultSize="38" minSize="22"><div className={w.pane} style={{ height: "100%" }}><Inspector /></div></ResizePanel>
            </Group>
          </ResizePanel>
          <Separator className={w.sepV} aria-label={t("workbenchTitle")} />
          <ResizePanel defaultSize="48" minSize="25">
            <div style={{ height: "100%", overflow: "auto" }}>
              <Timeline />
              <div className={w.charts}>
                {noCourt ? <p className={s.note} style={{ margin: 0 }}>{t("liveNoCourt")}</p> : <div><div className={w.chartCap}>{t("tileMovement")}</div>
                  <Chart t={series.t} series={lateral} height={110} yRange={[0, 1]} syncKey="cr-wb" win={win} linkPlayhead summary={t("tileMovement")} />
                  <div className={w.chartLegend}>{rosterOf(match).map((p) => <PlayerTag key={p} id={p} />)}</div></div>}
                <div><div className={w.chartCap}>{t("laneMotion")}</div>
                  <Chart t={motionT} series={motion} height={110} yRange={[0, 1]} syncKey="cr-wb" win={win} linkPlayhead summary={t("laneMotion")} /></div>
              </div>
            </div>
          </ResizePanel>
        </Group>
      )}
    </div>
  );
}

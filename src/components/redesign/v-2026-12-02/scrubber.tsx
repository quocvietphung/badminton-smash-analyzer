"use client";

import { useShallow } from "zustand/react/shallow";
import { memo, useEffect, useMemo, useState } from "react";
import { SkipForward } from "lucide-react";
import { loadSegmentsFor } from "../../../lib/redesign/live/overlay-load";
import { mapSegments, problemRuns, type SegmentsFile } from "../../../lib/redesign/live/segments";
import StatusRows from "./status-rows";
import { densityStrips, type OverlayIndex } from "../../../lib/redesign/live/overlay";
import { rosterOfMatch } from "../../../lib/redesign/live/positions";
import { chapterSegments, segmentAt, segmentFill } from "../../../lib/redesign/live/vtt";
import { formatClock, type Lang } from "../../../lib/redesign/format";
import type { PlayerId } from "../../../lib/redesign/mock/types";
import { densityFromMatch, rallyKindKey, tickPct } from "./feed-logic";
import { parseMatchContacts } from "../../../lib/redesign/live/contacts";
import { usesMatchChapters, useCourtside, watchMatchOf } from "./store";
import { tr } from "./copy";
import { radioKeyDown } from "./radio-keys";
import { PLAYER_VAR, PlayerBadge } from "./parts";
import w from "./watch.module.css";

const BINS = 120;

/** The strips themselves do not change with the playhead, so they are memoised apart from it. */
const DensityRows = memo(function DensityRows({ density, roster, lang }: { density: Record<string, number[]>; roster: string; lang: Lang }) {
  const t = (k: string) => tr(lang, k);
  return (
    <>
      {[...roster.split(","), "shuttle"].map((k) => {
        const bins = density[k] ?? [];
        const mean = bins.length ? bins.reduce((a, b) => a + b, 0) / bins.length : 0;
        const name = k === "shuttle" ? t("shuttle") : t(`p${k.slice(1)}`);
        return (
          <div key={k} className={w.densityRow}>
            <span className={w.densityLabel}>
              {k === "shuttle" ? <span className={w.shuttleDot} aria-hidden /> : <PlayerBadge player={k as PlayerId} small />}
              <span className={w.densityName}>{name}</span>
            </span>
            <svg className={w.densitySvg} viewBox={`0 0 ${BINS} 1`} preserveAspectRatio="none" role="img"
              aria-label={`${name}: ${t("densityMean").replace("{pct}", String(Math.round(mean * 100)))}`}>
              {bins.map((v, i) => v > 0 && (
                <rect key={i} x={i} y={1 - Math.max(0.12, v)} width={1.02} height={Math.max(0.12, v)}
                  style={{ fill: k === "shuttle" ? "var(--shuttle-strip)" : `var(${PLAYER_VAR[k as PlayerId]})` }} />
              ))}
            </svg>
            <span className={w.densityPct}>{Math.round(mean * 100)}%</span>
          </div>
        );
      })}
    </>
  );
});

/**
 * The chapter scrubber: one block per rally candidate and one per gap (Vidstack's chapter slider, adapted in
 * live/vtt.ts), each filling as the playhead passes it, with a native range input on top for pointer and keyboard.
 * Under it, Rerun-style data-density strips show per stream where the files hold data.
 */
export default function Scrubber({ overlay }: { overlay: OverlayIndex | null }) {
  const { lang, match, frame, live, setFrame, setPlaying } = useCourtside(useShallow((x) => ({ lang: x.lang, match: watchMatchOf(x), frame: x.frame, live: x.live, setFrame: x.setFrame, setPlaying: x.setPlaying })));
  const [viewChoice, setView] = useState<"density" | "status">("density");
  const { chapterSource, setChapterSource, matchReady, usesMatch } = useCourtside(useShallow((x) => ({
    chapterSource: x.chapterSource, setChapterSource: x.setChapterSource,
    matchReady: x.live != null && x.matchChapters?.jobId === x.live.jobId, usesMatch: usesMatchChapters(x),
  })));
  // Identity status needs a real analysis; without one the data strips show (and keep the group's tab stop).
  const view = live ? viewChoice : "density";
  const [seg, setSeg] = useState<{ key: unknown; file: SegmentsFile | null } | null>(null);
  useEffect(() => {
    if (!live) return;
    let on = true;
    loadSegmentsFor(live).then((file) => { if (on) setSeg({ key: live, file }); });
    return () => { on = false; };
  }, [live]);
  const segFile = live && seg?.key === live ? seg.file : null;
  const t = (k: string) => tr(lang, k);
  const fps = match.fps;
  const time = frame / fps;
  const segs = useMemo(() => chapterSegments(match.rallies, match.durationSec, fps), [match, fps]);
  const active = segmentAt(segs, time);
  const docRaw = useCourtside((x) => (x.live && x.matchDoc?.jobId === x.live.jobId ? x.matchDoc.raw : null));
  // Counted contacts (rejected ones left out) as ticks over the chapter bar; the rail lists them for the keyboard.
  const ticks = useMemo(() => (parseMatchContacts(docRaw)?.rows ?? []).filter((r) => r.status !== "rejected"), [docRaw]);
  const personSet = useMemo(() => new Set(match.rallies.filter((r) => r.origin === "person").map((r) => r.index)), [match]);
  const roster = useMemo(() => rosterOfMatch(match), [match]);
  const density = useMemo(() => {
    if (overlay) return densityStrips(overlay, roster, BINS) as Record<string, number[]>;
    return densityFromMatch(match, BINS);
  }, [overlay, match, roster]);
  const runs = useMemo(() => mapSegments(segFile, roster, match.frameCount), [segFile, match.frameCount, roster]);
  const problems = useMemo(() => problemRuns(runs), [runs]);
  const nextProblem = problems.find((p) => p.run.start > frame) ?? null;
  const hasStatus = Boolean(segFile?.segments);
  const pct = match.frameCount > 1 ? (frame / (match.frameCount - 1)) * 100 : 0;
  const activeSeg = segs[active];

  return (
    <div className={w.scrub}>
      <div className={w.chapterHead}>
        <span className={w.kicker}>{t("chapters")}</span>
        <span className={w.mono}>
          {activeSeg?.kind === "rally" ? `${t("rally")} ${activeSeg.rally} · ${t(rallyKindKey(match.rallies.find((r) => r.index === activeSeg.rally)))}` : t("betweenRallies")}
        </span>
        {live && (
          <div className={w.seg} role="radiogroup" aria-label={t("chapterSource")} onKeyDown={radioKeyDown}>
            <button type="button" role="radio" aria-checked={!usesMatch} tabIndex={!usesMatch ? 0 : -1} className={w.segBtn} onClick={() => setChapterSource("pipeline")}>{t("chapterPipeline")}</button>
            <button type="button" role="radio" aria-checked={usesMatch} tabIndex={usesMatch ? 0 : -1} className={w.segBtn} onClick={() => setChapterSource("match")} disabled={!matchReady}>{t("chapterMatch")}</button>
          </div>
        )}
      </div>
      {live && <p className={w.fine}>{t(usesMatch ? "chapterMatchNote" : chapterSource === "match" && !matchReady ? "chapterMatchUnavailable" : "chapterPipelineNote")}</p>}
      {ticks.length > 0 && (
        <div className={w.ticks} aria-hidden>
          {ticks.map((r) => (
            <span key={r.id} className={w.tick} data-decided={r.status === "confirmed" ? "true" : undefined}
              style={{ left: `${tickPct(r.frame, fps, match.durationSec)}%` }} />
          ))}
        </div>
      )}
      <div className={w.chapterBar}>
        <div className={w.segments} aria-hidden>
          {segs.map((sg, i) => (
            <span
              key={`${sg.kind}-${sg.start}`}
              className={w.segment}
              data-kind={sg.kind}
              data-active={i === active}
              data-person={sg.rally != null && personSet.has(sg.rally) ? "true" : undefined}
              style={{ width: `${sg.widthPct}%`, ["--fill" as string]: `${segmentFill(sg, time)}%` }}
            />
          ))}
        </div>
        <input
          type="range"
          className={w.range}
          min={0}
          max={Math.max(0, match.frameCount - 1)}
          step={1}
          value={frame}
          onChange={(e) => { setPlaying(false); setFrame(Number(e.target.value)); }}
          aria-label={t("scrubLabel")}
          aria-valuetext={`${formatClock(time)}, ${t("frame")} ${frame}${activeSeg?.kind === "rally" ? `, ${t("rally")} ${activeSeg.rally}` : ""}`}
        />
      </div>
      {ticks.length > 0 && (
        <p className={w.fine}>
          <span className={w.tickKey} aria-hidden /> {t("tickCandidate")} · <span className={w.tickKey} data-decided="true" aria-hidden /> {t("tickConfirmed")} · {t("tickNote")}
        </p>
      )}
      <div className={w.stripHead}>
        <div className={w.seg} role="radiogroup" aria-label={t("stripView")} onKeyDown={radioKeyDown}>
          <button type="button" role="radio" aria-checked={view === "density"} tabIndex={view === "density" ? 0 : -1} className={w.segBtn} onClick={() => setView("density")}>{t("stripDensity")}</button>
          <button type="button" role="radio" aria-checked={view === "status"} tabIndex={view === "status" ? 0 : -1} className={w.segBtn} onClick={() => setView("status")} disabled={!live}>{t("stripStatus")}</button>
        </div>
        {view === "status" && hasStatus && (
          <button type="button" className={w.toolBtn} disabled={!nextProblem} onClick={() => { if (nextProblem) { setPlaying(false); setFrame(nextProblem.run.start); } }}>
            <SkipForward size={14} aria-hidden /> {nextProblem ? t("nextProblem").replace("{p}", t(`p${nextProblem.player.slice(1)}`)).replace("{status}", t(`status_${nextProblem.run.status}`)).replace("{frame}", String(nextProblem.run.start)) : t("noNextProblem")}
          </button>
        )}
      </div>
      <div className={w.density} role="group" aria-label={view === "status" ? t("stripStatus") : t("densityTitle")}>
        {view === "status"
          ? (hasStatus ? <StatusRows runs={runs} roster={roster.join(",")} frameCount={match.frameCount} lang={lang} /> : <p className={w.fine}>{live && seg?.key !== live ? t("loading") : t("statusUnavailable")}</p>)
          : <DensityRows density={density} roster={roster.join(",")} lang={lang} />}
        <span className={w.densityHead} style={{ ["--pos" as string]: pct / 100 }} aria-hidden />
      </div>
      {view === "status" && hasStatus ? (
        <ul className={w.legend} aria-label={t("statusLegend")}>
          <li><span className={w.swatch} data-s="held" />{t("status_matched")}</li>
          <li><span className={w.swatch} data-s="recovered" />{t("status_recovered")}</li>
          <li><span className={w.swatch} data-s="manual" />{t("status_manual")}</li>
          <li><span className={w.swatch} data-s="uncertain" />{t("status_uncertain")}</li>
          <li><span className={w.swatch} data-s="lost" />{t("status_lost")}</li>
          <li><span className={w.swatch} data-s="other" />{t("status_not_initialised")}</li>
        </ul>
      ) : null}
      <p className={w.fine}>{view === "status" ? t("statusNote") : t("densityNote")}</p>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useShallow } from "zustand/react/shallow";
import { CheckCircle2, Download, FileCheck2, Loader, MessageCircleQuestion, Repeat2, Save, XCircle } from "lucide-react";
import { artifactUrl, correctionsUrl, LOCAL_AI_PROXY_BASE, sourceVideoUrl } from "@/lib/local-ai/client";
import { buildIdentityPayload, defaultInterval, identitiesFor, NOTE_LIMIT, SAVE_ERROR_KEY, type DraftProblem } from "../../../lib/redesign/live/corrections";
import { saveCorrection } from "../../../lib/redesign/live/corrections-client";
import { buildLedger, describeAll, type Erratum, type LedgerItem } from "../../../lib/redesign/live/errata";
import { parseMatchRallies, rallyOrigin } from "../../../lib/redesign/live/rally-boundaries";
import { useShotSuggestions, type SuggestionsState } from "../../../lib/redesign/live/shots/use-shot-suggestions";
import ShotSuggestion from "../../../lib/redesign/live/shots/suggestion-view";
import EvaluationView from "../../../lib/redesign/live/shots/evaluation-view";
import { shotClassName, shotText as aiText } from "../../../lib/redesign/live/shots/copy";
import type { ShotClass } from "../../../lib/redesign/live/shots/rules";
import { buildShotLabel, buildContactReview, contactCounts, filterContacts, parseMatchContacts, type ContactProblem, type ContactRow } from "../../../lib/redesign/live/contacts";
import { EXPORT_GROUPS, saveText } from "../../../lib/redesign/live/files";
import { groundTruthFrom, groundTruthName } from "../../../lib/redesign/live/ground-truth";
import { loadLiveAnalysis } from "../../../lib/redesign/live/load";
import { LensCanvas, type LensTokens } from "../../../lib/redesign/live/lens-canvas";
import type { LiveSource } from "../../../lib/redesign/live/adapter";
import type { IdentityEvent, MockMatch, PlayerId } from "../../../lib/redesign/mock/types";
import { formatEvidence } from "../../../lib/redesign/format";
import { ledgerKnown, savedOf, useAlmanac } from "./store";
import { useMatchDoc, type DocRead } from "./match-doc";
import { tr } from "./copy";
import { PlayerMark } from "./parts";
import s from "./shell.module.css";
import x from "./errata.module.css";

const PROBLEM_KEY: Record<DraftProblem, string> = { track: "corrErrTrack", identity: "corrErrIdentity", interval: "corrErrInterval", note: "corrErrNote" };
const KIND_KEY: Partial<Record<IdentityEvent["kind"], string>> = { uncertain: "idUncertain", swap_candidate: "idSwap" };
/** Time and frame; the frame alone when the analysis reports no frame rate (no time is made up). */
const evText = (frame: number, fps: number) => (fps > 0 ? formatEvidence({ frame, timeSec: frame / fps }) : `f${frame}`);
const isPlayer = (p: string | null): p is PlayerId => p === "P1" || p === "P2" || p === "P3" || p === "P4";
const MODE_KEY: Record<string, string> = { auto: "ingModeAuto", singles: "ingModeSingles", doubles: "ingModeDoubles" };

/** Errata: the open identity items of this analysis, the saved corrections, and its files. Real data first. */
export default function ErrataScreen() {
  const { lang, match, live, savedRev, bumpSaved } = useAlmanac();
  const { list, loading: listLoading } = useAlmanac(useShallow(savedOf));
  // Without a current corrections.json the lab cannot tell open from corrected items, so it offers no correction.
  const known = useAlmanac(ledgerKnown);
  const t = (k: string) => tr(lang, k);
  const doc = useMatchDoc(live, savedRev);
  const entries = useMemo(() => list?.entries ?? [], [list]);
  const ledger = useMemo(() => buildLedger(match.identityEvents, entries), [match.identityEvents, entries]);
  const errata = useMemo(() => describeAll(entries), [entries]);
  const [open, setOpen] = useState<string | null>(null);
  // The form closes after a save (a second click cannot save twice); the outcome stays here.
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  // Hide what a correction already resolved, as CVAT's issue list can (MIT, idea only).
  const [hideResolved, setHideResolved] = useState(false);
  const tally = live && list?.state !== "error"
    ? t("errataTally").replace("{o}", String(ledger.open.length)).replace("{r}", String(ledger.resolved.length)).replace("{s}", String(entries.length))
    : live ? t("errataTallyNoList").replace("{o}", String(ledger.open.length)) : null;

  return (
    <section aria-labelledby="er-h" className={s.fade}>
      <h1 id="er-h" className={s.title}>{t("errataTitle")}</h1>
      <p className={s.lead}>{t("errataLead")}</p>
      {!live && <p className={x.mockNote} role="note">{t("errataMock")}</p>}
      {tally && <p className={`${s.mono} ${x.tally}`}>{listLoading ? t("errataLoading") : tally}</p>}
      {live && !known && !listLoading && <p className={x.err} role="alert"><XCircle size={14} aria-hidden /> {t("errataUnknown")}{" "}
        <button className={s.btnGhost} onClick={() => bumpSaved()}>{t("errataRetry")}</button></p>}
      <div role="status" aria-live="polite">
        {flash && <p className={flash.ok ? x.ok : x.err}>{flash.ok ? <Save size={14} aria-hidden /> : <XCircle size={14} aria-hidden />} {flash.text}</p>}
      </div>

      <h2 className={s.h2}>{t("errataOpenH")}</h2>
      <p className={s.note}>{t("errataOpenNote")}</p>
      {ledger.open.length === 0 ? <p className={x.calm}><CheckCircle2 size={16} aria-hidden /> {t("errataOpenNone")}</p> : (
        <ol className={x.ledger}>
          {ledger.open.map((item) => (
            <OpenRow key={item.event.id} item={item} expanded={open === item.event.id} onToggle={() => { setFlash(null); setOpen(open === item.event.id ? null : item.event.id); }}
              canCorrect={known} onSaved={(reloaded) => { bumpSaved(); setOpen(null); setFlash({ ok: true, text: t(reloaded ? "corrSaved" : "corrSavedNoReload") }); }} />
          ))}
        </ol>
      )}

      {ledger.uncorrectable.length > 0 && (
        <>
          <h3 className={x.h3}>{t("errataUncorrectableH")}</h3>
          <p className={s.note}>{t("errataUncorrectable")}</p>
          <ol className={x.ledger}>
            {ledger.uncorrectable.map(({ event }) => <li key={event.id} className={x.row}><EventHead event={event} /></li>)}
          </ol>
        </>
      )}

      {ledger.resolved.length > 0 && (
        <>
          <div className={x.subHead}>
            <h3 className={x.h3}>{t("errataResolvedH")} <span className={`${s.mono} ${x.muted}`}>({ledger.resolved.length})</span></h3>
            <label className={x.toggle}><input type="checkbox" checked={hideResolved} onChange={(e) => setHideResolved(e.target.checked)} /> {t("errataHideResolved")}</label>
          </div>
          {!hideResolved && <ol className={x.ledger}>
            {ledger.resolved.map(({ event, correction }) => (
              <li key={event.id} className={`${x.row} ${x.resolved}`}>
                <EventHead event={event} />
                {correction && (
                  <span className={x.fix}>
                    <CheckCircle2 size={14} aria-hidden />{" "}
                    {t("errataNowAs").replace("{p}", correction.identity ? t(correction.identity.toLowerCase()) : t("unavailable"))
                      .replace("{n}", String(errata.find((e) => e.id === correction.id)?.order ?? "?"))}
                  </span>
                )}
              </li>
            ))}
          </ol>}
        </>
      )}

      {live && <RallyLedger live={live} doc={doc} />}

      {live && <ContactLedger live={live} doc={doc} canDecide={known} onSaved={(text) => { bumpSaved(); setFlash({ ok: true, text }); }} />}

      {live && (
        <>
          <h2 className={s.h2}>{t("errataSavedH")}</h2>
          <p className={s.note}>{t("errataSavedNote")}</p>
          {listLoading && (list == null || list.state === "error") ? <div className={x.skeleton} role="status" aria-label={t("errataLoading")} />
            : list == null || list.state === "error" ? (
              <p className={x.err}><XCircle size={14} aria-hidden /> {t("errataListError")}</p>
            ) : errata.length === 0 ? <p className={s.note}>{t("errataListEmpty")}</p> : (
              <ol className={x.saved}>{errata.map((e) => <ErratumLine key={e.id} e={e} match={match} />)}</ol>
            )}
          <Files live={live} doc={doc} />
        </>
      )}
    </section>
  );
}

function FrameLink({ frame, fps }: { frame: number; fps: number }) {
  const { lang, setFrame, setScreen } = useAlmanac();
  return (
    <button className={x.evi} onClick={() => { setFrame(frame); setScreen("evidence"); }} aria-label={tr(lang, "errataSeeFrame").replace("{f}", String(frame))}>
      {evText(frame, fps)}
    </button>
  );
}

/** Prepares a question about one item for the Coach and opens it; nothing is sent until the reader sends it. */
function AskButton({ question }: { question: string }) {
  const { lang, setAskDraft, setScreen } = useAlmanac();
  return (
    <button type="button" className={x.ask} onClick={() => { setAskDraft(question); setScreen("coach"); }}>
      <MessageCircleQuestion size={14} aria-hidden /> {tr(lang, "erAsk")}
    </button>
  );
}

function EventHead({ event }: { event: IdentityEvent }) {
  const { lang, match } = useAlmanac();
  const t = (k: string) => tr(lang, k);
  return (
    <span className={x.head}>
      <FrameLink frame={event.evidence.frame} fps={match.fps} />
      <PlayerMark id={event.player} />
      <span className={s.tagWarn}>▲ {t(KIND_KEY[event.kind] ?? "idUncertain")}</span>
      <span className={`${s.mono} ${x.muted}`}>{t("errataConfidence").replace("{c}", event.confidence.toFixed(2))}</span>
      {event.trackId != null && <span className={`${s.mono} ${x.muted}`}>{t("corrTrack")} {event.trackId}</span>}
    </span>
  );
}

function OpenRow({ item, expanded, canCorrect, onToggle, onSaved }: { item: LedgerItem; expanded: boolean; canCorrect: boolean; onToggle: () => void; onSaved: (reloaded: boolean) => void }) {
  const { lang, live, match } = useAlmanac();
  const t = (k: string) => tr(lang, k);
  const fps = match.fps;
  const formId = `er-form-${item.event.id}`;
  return (
    <li className={x.row} data-open={expanded}>
      <span className={x.rowTop}>
        <EventHead event={item.event} />
        <span className={x.rowActions}>
          <AskButton question={t("erAskIdentity").replace("{time}", evText(item.event.evidence.frame, fps)).replace("{player}", t(item.event.player.toLowerCase()))
            .replace("{kind}", t(KIND_KEY[item.event.kind] ?? "idUncertain")).replace("{c}", item.event.confidence.toFixed(2))} />
          <button className={s.btnGhost} aria-expanded={expanded} aria-controls={formId} onClick={onToggle} disabled={!live || !canCorrect}>{t("errataCorrect")}</button>
        </span>
      </span>
      {expanded && live && canCorrect && <div id={formId}><CorrectionForm event={item.event} live={live} onSaved={onSaved} /></div>}
    </li>
  );
}

const PREVIEW_TOKENS: LensTokens = { players: { P1: "--p1", P2: "--p2", P3: "--p3", P4: "--p4" }, unassigned: "--ink-2", ink: "--paper", shuttle: "--accent" };

/**
 * The source video at one frame with the shared lens: the track being corrected drawn thick, the others dimmed, and
 * tracker ids in the labels (CVAT's review view, MIT, idea only). Paused; it never moves the shared playhead.
 */
function FramePreview({ live, trackId, frame, onFrame }: { live: LiveSource; trackId: number | null | undefined; frame: number; onFrame: (f: number) => void }) {
  const lang = useAlmanac((st) => st.lang);
  const t = (k: string) => tr(lang, k);
  const ref = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [lensState, setLensState] = useState<"loading" | "ready" | "missing">("loading");
  const focus = useMemo(() => ({ track: trackId ?? null, showTrackIds: true }), [trackId]);
  const label = useCallback((p: PlayerId | null) => (p ? tr(lang, `lens${p}`) : tr(lang, "lensTrack")), [lang]);
  const { fps, frameCount } = live.info;
  const seek = useCallback(() => {
    const v = ref.current;
    if (v && v.readyState >= 1 && fps > 0) v.currentTime = (frame + 0.5) / fps;
  }, [frame, fps]);
  useEffect(() => { seek(); }, [seek]);
  const step = (d: number) => onFrame(Math.max(0, Math.min(frameCount - 1, frame + d)));
  return (
    <figure className={x.preview}>
      {failed ? <p className={s.note} role="alert">{t("liveVideoFailed")}</p> : (
        <div ref={stageRef} className={x.previewBox}>
          <video ref={ref} src={live.sourceUrl} preload="auto" playsInline muted onLoadedMetadata={seek} onError={() => setFailed(true)}
            aria-label={`${t("erPrevLabel")} ${evText(frame, fps)}`} />
          <LensCanvas live={live} frame={frame} frameCount={frameCount} stageRef={stageRef} tokens={PREVIEW_TOKENS} label={label} className={x.previewLens} focus={focus} onState={setLensState} />
          {lensState !== "ready" && <p className={x.previewState} role="status">{t(lensState === "loading" ? "lensLoading" : "lensMissing")}</p>}
        </div>
      )}
      <figcaption className={x.previewBar}>
        <span className={s.mono}>{evText(frame, fps)}</span>
        <span className={x.rowActions} role="group" aria-label={t("erPrevSteps")}>
          <button type="button" className={s.btnGhost} onClick={() => step(-10)} aria-label={t("erPrevStep").replace("{n}", "−10")}>−10</button>
          <button type="button" className={s.btnGhost} onClick={() => step(-1)} aria-label={t("erPrevStep").replace("{n}", "−1")}>−1</button>
          <button type="button" className={s.btnGhost} onClick={() => step(1)} aria-label={t("erPrevStep").replace("{n}", "+1")}>+1</button>
          <button type="button" className={s.btnGhost} onClick={() => step(10)} aria-label={t("erPrevStep").replace("{n}", "+10")}>+10</button>
        </span>
      </figcaption>
    </figure>
  );
}

/** One identity correction, saved through POST /api/v1/analyses/{id}/corrections exactly as the studio does. */
function CorrectionForm({ event, live, onSaved }: { event: IdentityEvent; live: LiveSource; onSaved: (reloaded: boolean) => void }) {
  const { lang, match, refreshLive } = useAlmanac();
  const t = (k: string) => tr(lang, k);
  const fps = match.fps;
  const def = defaultInterval(event.evidence.frame, fps, match.frameCount);
  const [target, setTarget] = useState<string>(event.player);
  const [start, setStart] = useState(def.start);
  const [end, setEnd] = useState(def.end);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string } | null>(null);
  const [view, setView] = useState(event.evidence.frame);
  const ids = identitiesFor(live.info.identities);
  const same = target === event.player;
  const time = (f: number) => evText(f, fps);

  const save = async () => {
    if (busy) return;
    setNotice(null);
    const built = buildIdentityPayload({ trackId: event.trackId, identity: target, start, end, note }, live.info.identities, match.frameCount);
    if (!built.ok) { setNotice({ text: t(PROBLEM_KEY[built.problem]) }); return; }
    setBusy(true);
    const r = await saveCorrection(live.jobId, built.payload);
    if (!r.ok) {
      setBusy(false);
      setNotice({ text: `${t(SAVE_ERROR_KEY[r.code] ?? "corrErrFailed")}${r.message ? ` (${r.code}: ${r.message})` : ""}` });
      return;
    }
    const reloaded = await loadLiveAnalysis(live.jobId, live.name).catch(() => null);
    setBusy(false);
    if (reloaded?.ok) refreshLive(reloaded.source, reloaded.match);
    onSaved(Boolean(reloaded?.ok));
  };

  return (
    <form className={x.form} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <FramePreview key={live.sourceUrl} live={live} trackId={event.trackId} frame={view} onFrame={setView} />
      <div className={x.rowActions}>
        <button type="button" className={s.btnGhost} onClick={() => setView(event.evidence.frame)}>{t("erPrevBack")}</button>
        <button type="button" className={s.btnGhost} onClick={() => setStart(view)}>{t("erPrevIn").replace("{f}", String(view))}</button>
        <button type="button" className={s.btnGhost} onClick={() => setEnd(view)}>{t("erPrevOut").replace("{f}", String(view))}</button>
        <span className={x.muted} role="status">{view >= start && view <= end ? t("erPrevInside") : t("erPrevOutside")}</span>
      </div>
      <fieldset className={x.fieldset}>
        <legend>{t("corrAssign")}</legend>
        <div className={x.choices}>
          {ids.map((id) => (
            <label key={id} className={x.choice}>
              <input type="radio" name={`er-p-${event.id}`} value={id} checked={target === id} onChange={() => setTarget(id)} />
              <PlayerMark id={id as PlayerId} />
            </label>
          ))}
        </div>
      </fieldset>
      <div className={x.frames}>
        <label className={x.field}><span>{t("corrFrom")}</span>
          <input type="number" inputMode="numeric" min={0} max={match.frameCount - 1} value={start} onChange={(e) => setStart(Math.round(Number(e.target.value)))} />
          <span className={`${s.mono} ${x.muted}`}>{time(start)}</span>
        </label>
        <label className={x.field}><span>{t("corrTo")}</span>
          <input type="number" inputMode="numeric" min={0} max={match.frameCount - 1} value={end} onChange={(e) => setEnd(Math.round(Number(e.target.value)))} />
          <span className={`${s.mono} ${x.muted}`}>{time(end)}</span>
        </label>
        <button type="button" className={s.btnGhost} onClick={() => { setStart(def.start); setEnd(def.end); }}>{t("corrResetInterval")}</button>
      </div>
      <label className={x.field}><span>{t("corrNote")} <span className={x.muted}>({note.length}/{NOTE_LIMIT})</span></span>
        <textarea rows={2} maxLength={NOTE_LIMIT} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className={x.actions}>
        <button type="submit" className={s.btn} disabled={busy}>
          {busy ? <Loader size={15} aria-hidden /> : same ? <CheckCircle2 size={15} aria-hidden /> : <Repeat2 size={15} aria-hidden />}{" "}
          {(same ? t("corrConfirmAs") : t("corrReassignTo")).replace("{p}", t(target.toLowerCase()))}
        </button>
      </div>
      <div role="status" aria-live="polite">
        {busy && <p className={x.muted}>{t("corrSaving")}</p>}
        {notice && <p className={x.err}><XCircle size={14} aria-hidden /> {notice.text}</p>}
      </div>
      <p className={s.note}>{t("corrRules")}</p>
    </form>
  );
}

/**
 * The rally list of the match document (pipeline candidates and boundaries a person set), read-only here: who set
 * each rally, in words and with a mark, never colour alone. Boundaries are edited in Courtside's Review.
 */
function RallyLedger({ live, doc }: { live: LiveSource; doc: DocRead | null }) {
  const lang = useAlmanac((st) => st.lang);
  const t = (k: string) => tr(lang, k);
  const rallies = useMemo(() => (doc?.ok ? parseMatchRallies(doc.raw) : null), [doc]);
  const fps = live.info.fps;
  const people = rallies ? rallies.items.filter((r) => rallyOrigin(r) === "person").length : 0;
  return (
    <section aria-labelledby="er-rb-h">
      <h2 id="er-rb-h" className={s.h2}>{t("erRbH")}</h2>
      <p className={s.note}>{t("erRbNote")}</p>
      {doc == null ? <div className={x.skeleton} role="status" aria-label={t("loading")} />
        : !rallies ? <p className={s.note}>{t("erRbUnavailable")}</p> : rallies.items.length === 0 ? <p className={s.note}>{t("erRbNone")}</p> : (
          <>
            <p className={`${s.mono} ${x.tally}`}>{t("erRbTally").replace("{n}", String(rallies.items.length)).replace("{p}", String(people))}</p>
            <ol className={x.saved}>
              {rallies.items.map((r) => {
                const person = rallyOrigin(r) === "person";
                const secs = fps > 0 ? ((r.endFrame - r.startFrame) / fps).toFixed(1) : null;
                return (
                  <li key={`${r.index}-${r.startFrame}`} className={x.erratum} data-origin={person ? "person" : "automatic"}>
                    <span className={`${s.mono} ${x.order}`}>{person ? "■" : "□"} {r.index}</span>
                    <span className={x.erBody}>
                      {person ? t("erRbPerson") : r.status === "uncertain" ? t("erRbUncertain") : t("erRbAuto")}
                      {" · "}<span className={s.mono}>{secs != null ? `${secs} s · ` : ""}{r.endFrame - r.startFrame} f</span>
                      {r.shuttleCoverage != null && <span className={x.muted}> · {t("erRbShuttle").replace("{v}", String(Math.round(r.shuttleCoverage * 100)))}</span>}
                    </span>
                    <span className={x.erFrames}>
                      <FrameLink frame={r.startFrame} fps={fps} />
                      <span className={`${s.mono} ${x.muted}`}>– {evText(r.endFrame, fps)}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
            <p className={s.note}><a className={x.file} href={`/redesign/v-2026-12-02?job=${encodeURIComponent(live.jobId)}#review`}>{t("erRbEdit")}</a></p>
          </>
        )}
    </section>
  );
}

const CT_PROBLEM_KEY: Record<ContactProblem, string> = { frame: "ctErrFrame", player: "ctErrPlayer", decision: "ctErrFrame", type: "ctErrFrame", note: "corrErrNote", hit: "ctErrFrame" };

/** The label of a contact's shot with its source in words: a trajectory estimate is unverified. */
function shotText(t: (k: string) => string, row: ContactRow): string {
  if (!row.shot) return t("ctNoShot");
  const type = t(`shot_${row.shot.type}`);
  if (row.shot.source === "manual") return `${type} · ${t("ctLabelPerson")}`;
  if (row.shot.source === "trajectory_estimate") return `${type} · ${t("ctLabelEstimate")}`;
  return t("ctLabelNone");
}

/**
 * Contact candidates of the match document a person has not decided: confirm (with who hit) or reject, saved as
 * `contact_review` through the corrections endpoint exactly as the studio's match dashboard does.
 */
function ContactLedger({ live, doc, canDecide, onSaved }: { live: LiveSource; doc: DocRead | null; canDecide: boolean; onSaved: (text: string) => void }) {
  const lang = useAlmanac((st) => st.lang);
  const t = (k: string) => tr(lang, k);
  const parsed = useMemo(() => (doc?.ok ? parseMatchContacts(doc.raw) : null), [doc]);
  const suggestions = useShotSuggestions(live.jobId, doc?.ok ? doc.raw : null, doc?.key ?? "");
  const [open, setOpen] = useState<string | null>(null);
  const counts = parsed ? contactCounts(parsed.rows) : null;
  const rows = parsed ? filterContacts(parsed.rows, "open") : [];
  return (
    <section aria-labelledby="er-ct-h">
      <h2 id="er-ct-h" className={s.h2}>{t("erCtH")}</h2>
      <p className={s.note}>{t("erCtNote")}</p>
      {doc == null ? <div className={x.skeleton} role="status" aria-label={t("loading")} />
        : !parsed || !counts ? <p className={s.note}>{t("erCtUnavailable")}</p> : (
          <>
            <p className={`${s.mono} ${x.tally}`}>{t("erCtTally").replace("{d}", String(counts.all - counts.open)).replace("{n}", String(counts.all))
              .replace("{c}", String(counts.confirmed)).replace("{x}", String(counts.rejected))}</p>
            {rows.length === 0 ? <p className={x.calm}><CheckCircle2 size={16} aria-hidden /> {t("erCtNone")}</p> : (
              <ol className={x.ledger}>
                {rows.map((row) => (
                  <li key={row.id} className={x.row} data-open={open === row.id}>
                    <span className={x.rowTop}>
                      <span className={x.head}>
                        <FrameLink frame={row.frame} fps={live.info.fps} />
                        {isPlayer(row.player) ? <PlayerMark id={row.player} /> : <span className={`${s.tag}`}>? {t("erCtNoPlayer")}</span>}
                        <span className={`${s.mono} ${x.muted}`}>{shotText(t, row)}</span>
                        {suggestions.kind === "ready" && (() => { const g = suggestions.suggestionFor(row.id); return g?.label ? <span className={`${s.mono} ${x.muted}`}>{aiText(lang, "shotAiShort")}: {shotClassName(lang, g.label)} · {aiText(lang, `shotSourceShort_${g.source}`)}</span> : null; })()}
                      </span>
                      <span className={x.rowActions}>
                      <AskButton question={t("erAskContact").replace("{time}", evText(row.frame, live.info.fps))
                        .replace("{player}", isPlayer(row.player) ? t(row.player.toLowerCase()) : t("erCtNoPlayer")).replace("{label}", shotText(t, row))} />
                      <button className={s.btnGhost} aria-expanded={open === row.id} aria-controls={`er-ct-${row.id}`} onClick={() => setOpen(open === row.id ? null : row.id)} disabled={!canDecide}>{t("erCtDecide")}</button>
                      </span>
                    </span>
                    {open === row.id && canDecide && (
                      <div id={`er-ct-${row.id}`}>
                        <ContactDecide row={row} live={live} players={parsed.players} types={parsed.types} suggestions={suggestions} onSaved={(text) => { setOpen(null); onSaved(text); }} />
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
            <EvaluationView state={suggestions} lang={lang} classes={{ box: x.suggest, text: s.note, table: x.evalTable, mono: s.mono }} />
          </>
        )}
    </section>
  );
}

function ContactDecide({ row, live, players, types, suggestions, onSaved }: { row: ContactRow; live: LiveSource; players: string[]; types: string[]; suggestions: SuggestionsState; onSaved: (text: string) => void }) {
  const lang = useAlmanac((st) => st.lang);
  const refreshLive = useAlmanac((st) => st.refreshLive);
  const t = (k: string) => tr(lang, k);
  const [player, setPlayer] = useState<string | null>(row.player && players.includes(row.player) ? row.player : null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ev = row.evidence;
  const num = (v: number | null | undefined, unit: string, digits = 1) => (v == null ? t("unavailable") : `${v.toFixed(digits)} ${unit}`);
  const decide = async (decision: "confirmed" | "rejected") => {
    if (busy) return;
    setErr(null);
    const built = buildContactReview({ frame: row.frame, decision, player: decision === "confirmed" ? player : null }, live.info.frameCount, players);
    if (!built.ok) { setErr(t(CT_PROBLEM_KEY[built.problem])); return; }
    setBusy(true);
    const r = await saveCorrection(live.jobId, built.payload);
    if (r.ok) {
      // The backend rebuilt the derived files; Report and Evidence read them again, as after an identity correction.
      const reloaded = await loadLiveAnalysis(live.jobId, live.name).catch(() => null);
      if (reloaded?.ok) refreshLive(reloaded.source, reloaded.match);
    }
    setBusy(false);
    if (!r.ok) { setErr(`${t(SAVE_ERROR_KEY[r.code] ?? "corrErrFailed")}${r.message ? ` (${r.code}: ${r.message})` : ""}`); return; }
    onSaved(t(decision === "confirmed" ? "erCtSavedConfirm" : "erCtSavedReject").replace("{f}", String(row.frame)));
  };
  // Accepting the AI suggestion saves the same shot_label a person would save in the studio; it is their decision then.
  const accept = async (type: ShotClass) => {
    if (busy) return;
    setErr(null);
    const built = buildShotLabel({ frame: row.frame, shotType: type, player: row.player && players.includes(row.player) ? row.player : null }, live.info.frameCount, players, types);
    if (!built.ok) { setErr(t(CT_PROBLEM_KEY[built.problem])); return; }
    setBusy(true);
    const r = await saveCorrection(live.jobId, built.payload);
    if (r.ok) {
      const reloaded = await loadLiveAnalysis(live.jobId, live.name).catch(() => null);
      if (reloaded?.ok) refreshLive(reloaded.source, reloaded.match);
    }
    setBusy(false);
    if (!r.ok) { setErr(`${t(SAVE_ERROR_KEY[r.code] ?? "corrErrFailed")}${r.message ? ` (${r.code}: ${r.message})` : ""}`); return; }
    onSaved(`${aiText(lang, "shotAccepted")}: ${shotClassName(lang, type)} · f${row.frame}`);
  };
  return (
    <div className={x.form}>
      <ShotSuggestion state={suggestions} contactId={row.id} lang={lang} personLabel={row.shot?.source === "manual" ? row.shot.type : null} onAccept={(l) => void accept(l)} disabled={busy || !row.shot}
        classes={{ box: x.suggest, chip: s.tag, text: s.note, button: s.btn, list: x.suggestList, mono: s.mono }} />
      <dl className={x.facts}>
        <div><dt>{t("erCtTurn")}</dt><dd className={s.mono}>{num(ev?.turnDeg, "°", 0)}</dd></div>
        <div><dt>{t("erCtSteps")}</dt><dd className={s.mono}>{ev?.stepBeforePx == null && ev?.stepAfterPx == null ? t("unavailable") : `${num(ev?.stepBeforePx, "px/f")} → ${num(ev?.stepAfterPx, "px/f")}`}</dd></div>
        <div><dt>{t("erCtDistance")}</dt><dd className={s.mono}>{num(ev?.distanceToPlayerPx, "px", 0)}</dd></div>
        <div><dt>{t("erCtConf")}</dt><dd className={s.mono}>{ev?.shuttleConfidence == null ? t("unavailable") : ev.shuttleConfidence.toFixed(2)}</dd></div>
      </dl>
      <p className={s.note}>{t("erCtEvidenceNote")}</p>
      <fieldset className={x.fieldset}>
        <legend>{t("erCtWho")}</legend>
        <div className={x.choices}>
          {players.filter(isPlayer).map((id) => (
            <label key={id} className={x.choice}>
              <input type="radio" name={`er-ct-p-${row.id}`} value={id} checked={player === id} onChange={() => setPlayer(id)} />
              <PlayerMark id={id} />
            </label>
          ))}
        </div>
      </fieldset>
      <div className={x.actions}>
        <button type="button" className={s.btn} disabled={busy} onClick={() => void decide("confirmed")}>{busy ? <Loader size={15} aria-hidden /> : <CheckCircle2 size={15} aria-hidden />} {t("erCtConfirm")}</button>
        <button type="button" className={s.btnGhost} disabled={busy} onClick={() => void decide("rejected")}><XCircle size={15} aria-hidden /> {t("erCtReject")}</button>
      </div>
      <div role="status" aria-live="polite">
        {busy && <p className={x.muted}>{t("corrSaving")}</p>}
        {err && <p className={x.err}><XCircle size={14} aria-hidden /> {err}</p>}
      </div>
    </div>
  );
}

function ErratumLine({ e, match }: { e: Erratum; match: MockMatch }) {
  const lang = useAlmanac((st) => st.lang);
  const t = (k: string) => tr(lang, k);
  const fps = match.fps;
  const P = (p: PlayerId | null) => (p ? <PlayerMark id={p} /> : null);
  let body: ReactNode;
  switch (e.kind) {
    case "identity":
      body = <>{t("erIdentity").replace("{track}", String(e.detail.track ?? "?")).replace("{p}", e.player ? t(e.player.toLowerCase()) : t("unavailable"))}</>;
      break;
    case "rally":
      body = <>{t("erRally")} · {e.detail.rallyIndex != null ? t("erRallyFor").replace("{n}", String(e.detail.rallyIndex)) : t("erRallyNew")}</>;
      break;
    case "contact":
      body = <>{t(e.detail.decision ? `erContact_${e.detail.decision}` : "erContact")}{e.player && <> · {t("erWho").replace("{p}", "")}{P(e.player)}</>}</>;
      break;
    case "label":
      body = <>{t("erLabel")} <span className={s.tag}>{e.detail.shotType ? t(`shot_${e.detail.shotType}`) : t("unavailable")}</span>{e.player && <> · {P(e.player)}</>}</>;
      break;
    case "hit":
      body = <>{e.detail.hitFrame != null ? t("erHit").replace("{hit}", String(e.detail.hitFrame)) : t("unavailable")}</>;
      break;
    case "mode":
      body = <>{t("erMode")} {e.detail.mode ? t(MODE_KEY[e.detail.mode] ?? e.detail.mode) : t("unavailable")}</>;
      break;
    case "court":
      body = <>{t("erCourt")}</>;
      break;
    default:
      body = <>{t("erOther").replace("{type}", e.detail.type)}</>;
  }
  return (
    <li className={x.erratum} data-kind={e.kind}>
      <span className={`${s.mono} ${x.order}`}>#{e.order}</span>
      <span className={x.erBody}>
        {body}
        {e.note && <span className={x.muted}> · “{e.note}”</span>}
      </span>
      <span className={x.erFrames}>
        {e.frame != null ? <FrameLink frame={e.frame} fps={fps} /> : <span className={`${s.mono} ${x.muted}`}>{t("erNoFrame")}</span>}
        {e.last != null && <span className={`${s.mono} ${x.muted}`}>– {evText(e.last, fps)}</span>}
      </span>
    </li>
  );
}

function Files({ live, doc }: { live: LiveSource; doc: DocRead | null }) {
  const lang = useAlmanac((st) => st.lang);
  const t = (k: string) => tr(lang, k);
  // The summary uses a fixed time; the saved file gets the real export time.
  const truth = useMemo(() => (doc?.ok ? groundTruthFrom(doc.raw, live.jobId, "") : null), [doc, live.jobId]);
  const job8 = live.jobId.slice(0, 8);
  const saveTruth = () => {
    const fresh = doc?.ok ? groundTruthFrom(doc.raw, live.jobId, new Date().toISOString()) : null;
    if (fresh) saveText(groundTruthName(live.jobId), JSON.stringify(fresh.payload, null, 2), "application/json");
  };
  const link = (href: string, name: string, label: string) => (
    <li key={name}><a className={x.file} href={href} download={`${job8}-${name}`}><Download size={14} aria-hidden /> <span className={s.mono}>{label}</span></a></li>
  );
  return (
    <section aria-labelledby="er-files-h">
      <h2 id="er-files-h" className={s.h2}>{t("filesH")}</h2>
      <p className={s.note}>{t("filesNote")}</p>
      <div className={x.files}>
        {EXPORT_GROUPS.map((g) => (
          <div key={g.id} className={x.group}>
            <h3 className={x.h3}>{t(`files_${g.id}`)}</h3>
            <p className={x.muted}>{t(`files_${g.id}_note`)}</p>
            <ul className={x.fileList}>
              {g.files.map((f) => link(artifactUrl(LOCAL_AI_PROXY_BASE, live.jobId, f), f, f))}
              {g.id === "video" && link(sourceVideoUrl(LOCAL_AI_PROXY_BASE, live.jobId), "source", t("filesSource"))}
            </ul>
          </div>
        ))}
        <div className={x.group}>
          <h3 className={x.h3}>{t("files_corrections")}</h3>
          <p className={x.muted}>{t("files_corrections_note")}</p>
          <ul className={x.fileList}>{link(correctionsUrl(LOCAL_AI_PROXY_BASE, live.jobId), "corrections.json", "corrections.json")}</ul>
        </div>
        <div className={x.group}>
          <h3 className={x.h3}>{t("files_made")}</h3>
          <p className={x.muted}>{t("files_made_note")}</p>
          <ul className={x.fileList}>
            <li>
              <button type="button" className={x.file} onClick={saveTruth} disabled={!truth}>
                <FileCheck2 size={14} aria-hidden /> <span className={s.mono}>ground-truth.json</span>
              </button>
            </li>
          </ul>
          {doc == null ? <p className={x.muted} role="status">{t("loading")}</p> : !truth ? <p className={x.muted}>{t("gtUnavailable")}</p> : (
            <p className={x.muted}>
              {t("gtSummary").replace("{r}", String(truth.summary.rallies)).replace("{c}", String(truth.summary.confirmed))
                .replace("{x}", String(truth.summary.rejected)).replace("{o}", String(truth.summary.candidates))
                .replace("{l}", String(truth.summary.labels)).replace("{h}", String(truth.summary.hitFrames))}
            </p>
          )}
          <p className={x.muted}>{t("gtNote")}</p>
        </div>
      </div>
    </section>
  );
}

"use client";

import { useShallow } from "zustand/react/shallow";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CheckCircle2, LoaderCircle, Repeat2, XCircle } from "lucide-react";
import {
  buildIdentityPayload, coveringCorrection, defaultInterval, identitiesFor, NOTE_LIMIT, SAVE_ERROR_KEY, sortEntries,
  type CorrectionEntry, type DraftProblem,
} from "../../../lib/redesign/live/corrections";
import { listCorrections, saveCorrection } from "../../../lib/redesign/live/corrections-client";
import { loadLiveAnalysis } from "../../../lib/redesign/live/load";
import { formatEvidence } from "../../../lib/redesign/format";
import type { IdentityEvent, PlayerId } from "../../../lib/redesign/mock/types";
import { NEEDS_REVIEW } from "./feed-logic";
import { useCourtside } from "./store";
import { tr } from "./copy";
import { radioKeyDown } from "./radio-keys";
import { EvidenceLink, PlayerBadge } from "./parts";
import ReviewPreview, { type PreviewControl } from "./review-preview";
import { identityKeyAction } from "./review-keys";
import { refocus } from "./refocus";
import RallyReview from "./rally-review";
import ContactReview from "./contact-review";
import { useMatchDoc } from "./use-match-doc";
import { parseMatchContacts } from "../../../lib/redesign/live/contacts";
import { parseMatchRallies } from "../../../lib/redesign/live/rally-boundaries";
import s from "./courtside.module.css";
import x from "./screens.module.css";

const PROBLEM_KEY: Record<DraftProblem, string> = { track: "corrErrTrack", identity: "corrErrIdentity", interval: "corrErrInterval", note: "corrErrNote" };
type ListState = { jobId: string | null; state: "loading" | "error" | "ready"; entries: CorrectionEntry[] };

/** One identity correction, saved through the backend; the raw output is never edited. */
function CorrectionForm({ event, onSaved, onNext }: { event: IdentityEvent; onSaved: () => void; onNext: () => void }) {
  const { lang, live, match, refreshLive } = useCourtside(useShallow((x) => ({ lang: x.lang, live: x.live, match: x.match, refreshLive: x.refreshLive })));
  const t = (k: string) => tr(lang, k);
  const fps = match.fps;
  const def = defaultInterval(event.evidence.frame, fps, match.frameCount);
  const [target, setTarget] = useState<string>(event.player);
  const [start, setStart] = useState(def.start);
  const [end, setEnd] = useState(def.end);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const control = useRef<PreviewControl>(null);
  const previewFrame = useRef(event.evidence.frame);
  const onFrame = useCallback((f: number) => { previewFrame.current = f; }, []);
  if (!live) return null;
  if (event.trackId == null) return <p className={x.muted}>{t("corrNoTrack")}</p>;
  const ids = identitiesFor(live.info.identities);
  const same = target === event.player;
  const at = (f: number) => formatEvidence({ frame: f, timeSec: f / fps });

  const save = async () => {
    setNotice(null);
    const built = buildIdentityPayload({ trackId: event.trackId, identity: target, start, end, note }, live.info.identities, match.frameCount);
    if (!built.ok) { setNotice({ ok: false, text: t(PROBLEM_KEY[built.problem]) }); return; }
    setBusy(true);
    const r = await saveCorrection(live.jobId, built.payload);
    if (!r.ok) {
      setBusy(false);
      const key = SAVE_ERROR_KEY[r.code];
      setNotice({ ok: false, text: `${t(key ?? "corrErrFailed")}${r.message ? ` (${r.code}: ${r.message})` : ""}` });
      return;
    }
    const reloaded = await loadLiveAnalysis(live.jobId, live.name).catch(() => null);
    setBusy(false);
    if (reloaded?.ok) refreshLive(reloaded.source, reloaded.match);
    setNotice({ ok: true, text: reloaded?.ok ? t("corrSaved") : t("corrSavedNoReload") });
    setNote("");
    onSaved();
  };

  // Panel keys (focus inside the form, not in a field): they stop here, so the channel keys do not also fire.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("input, select, textarea, [contenteditable=true]")) return;
    const a = identityKeyAction(e, ids);
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    if (a.kind === "ignore") return;
    if (a.kind === "step") control.current?.step(a.delta);
    else if (a.kind === "player") setTarget(a.player);
    else if (a.kind === "in") setStart(previewFrame.current);
    else if (a.kind === "out") setEnd(previewFrame.current);
    else if (a.kind === "next") onNext();
    else if (a.kind === "save" && !busy) void save();
  };

  return (
    <div className={x.form} id="cs-id-form" onKeyDown={onKeyDown}>
      <ReviewPreview eventFrame={event.evidence.frame} trackId={event.trackId} start={start} end={end} onFrame={onFrame} controlRef={control} />
      <p id="cs-id-keys" className={x.muted}>{t("idKeysHint")}</p>
      <fieldset className={x.fieldset}>
        <legend>{t("corrAssign")}</legend>
        <div className={x.assign} role="radiogroup" aria-label={t("corrAssign")} aria-describedby="cs-id-keys" onKeyDown={radioKeyDown}>
          {ids.map((id) => (
            <button key={id} type="button" role="radio" aria-checked={target === id} tabIndex={target === id ? 0 : -1} className={x.assignBtn} onClick={() => setTarget(id)}>
              <PlayerBadge player={id as PlayerId} small /> {t(`p${id.slice(1)}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <div className={x.frames}>
        <label className={x.field}><span>{t("corrFrom")}</span>
          <input type="number" inputMode="numeric" min={0} max={match.frameCount - 1} value={start} onChange={(e) => setStart(Math.round(Number(e.target.value)))} />
          <span className={x.mono}>{at(start)}</span>
        </label>
        <label className={x.field}><span>{t("corrTo")}</span>
          <input type="number" inputMode="numeric" min={0} max={match.frameCount - 1} value={end} onChange={(e) => setEnd(Math.round(Number(e.target.value)))} />
          <span className={x.mono}>{at(end)}</span>
        </label>
        <button type="button" className={s.btn} onClick={() => { setStart(def.start); setEnd(def.end); }}>{t("corrResetInterval")}</button>
      </div>
      <label className={x.field}><span>{t("corrNote")} <span className={x.muted}>({note.length}/{NOTE_LIMIT})</span></span>
        <textarea rows={2} maxLength={NOTE_LIMIT} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <p className={x.mono}>{t("corrTrack")} {event.trackId}</p>
      <button type="button" className={s.btnPrimary} onClick={save} disabled={busy}>
        {busy ? <LoaderCircle size={15} aria-hidden /> : same ? <CheckCircle2 size={15} aria-hidden /> : <Repeat2 size={15} aria-hidden />}
        {(same ? t("corrConfirmAs") : t("corrReassignTo")).replace("{p}", t(`p${target.slice(1)}`))}
      </button>
      <div role="status" aria-live="polite">
        {busy && <p className={x.muted}>{t("corrSaving")}</p>}
        {notice && <p className={notice.ok ? x.ok : x.err}>{notice.ok ? <CheckCircle2 size={14} aria-hidden /> : <XCircle size={14} aria-hidden />} {notice.text}</p>}
      </div>
      <p className={x.muted}>{t("corrRules")}</p>
    </div>
  );
}

/**
 * Review: the identity events that ask for a person (uncertain, possible switch), one at a time, with the saved
 * corrections beside them. Corrections are saved only for a real analysis; the offline example explains the flow.
 */
export default function ReviewScreen() {
  const { lang, match, live } = useCourtside(useShallow((x) => ({ lang: x.lang, match: x.match, live: x.live })));
  const t = (k: string) => tr(lang, k);
  const queue = useMemo(() => match.identityEvents.filter((e) => NEEDS_REVIEW.has(e.kind)).sort((a, b) => a.evidence.frame - b.evidence.frame), [match]);
  const [picked, setPicked] = useState<string | null>(null);
  const [list, setList] = useState<ListState>({ jobId: null, state: "loading", entries: [] });
  const jobId = live?.jobId ?? null;
  const { doc, reload: reloadDoc } = useMatchDoc(jobId);
  const saved: ListState = list.jobId === jobId ? list : { jobId, state: "loading", entries: [] };
  const reload = useCallback((signal?: AbortSignal) => {
    if (!jobId) return;
    listCorrections(jobId, signal).then((entries) => setList({ jobId, state: "ready", entries }), () => { if (!signal?.aborted) setList({ jobId, state: "error", entries: [] }); });
  }, [jobId]);
  useEffect(() => {
    const ctrl = new AbortController();
    reload(ctrl.signal);
    return () => ctrl.abort();
  }, [reload]);

  // Event ids are positions in the file; after a saved correction the file is rebuilt, so a pick is kept only while
  // the same event (id, track and frame) still exists.
  const current = queue.find((e) => picked != null && `${e.id}|${e.trackId}|${e.evidence.frame}` === picked) ?? queue[0] ?? null;
  const covered = (e: IdentityEvent) => (live ? coveringCorrection(saved.entries, e.trackId, e.evidence.frame) : null);
  const open = queue.filter((e) => !covered(e)).length;
  const ev = (f: number) => ({ frame: f, timeSec: f / match.fps });
  // What is left to review across the three panels, from the match document (null when it was not read).
  // What is left to review across the three panels, from the match document. Each part is null when the document
  // has no such block; while it loads, the buttons say so.
  const progress = useMemo(() => {
    const c = parseMatchContacts(doc.raw);
    const r = parseMatchRallies(doc.raw);
    return {
      contacts: c ? { open: c.rows.filter((x) => x.status === "candidate").length, all: c.rows.length } : null,
      personRallies: r ? r.items.filter((x) => x.source === "manual").length : null,
    };
  }, [doc.raw]);
  const docLoading = doc.state === "loading" && doc.raw == null;
  const goTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
  };
  // The next event after the one on screen that no saved correction covers yet (wrapping), else the next one.
  const goNext = () => {
    if (!current) return;
    const i = queue.indexOf(current);
    const order = [...queue.slice(i + 1), ...queue.slice(0, i)];
    const n = order.find((e) => !covered(e)) ?? order[0];
    if (n) {
      setPicked(`${n.id}|${n.trackId}|${n.evidence.frame}`);
      // The form remounts for the new event; keep focus in Review so the next key goes to the panel, not the channel.
      refocus("cs-id-form");
    }
  };

  return (
    <section className={x.screen} aria-labelledby="cs-rev-h">
      <header className={x.head}>
        <div>
          <p className={x.kicker}>{t("ch_review")}</p>
          <h1 id="cs-rev-h" className={x.title}>{t("revTitle")}</h1>
          <p className={x.lead}>{t("revLead")}</p>
        </div>
        <div>
          <p className={x.tally}><b>{open}</b> {t("revOpen")} · <b>{queue.length - open}</b> {t("revDone")}</p>
          {live && (
            <ul className={x.tasks} aria-label={t("revTasks")}>
              <li><button type="button" className={x.taskBtn} disabled={queue.length === 0} onClick={() => goTo("cs-rev-cur")}>{t("revTaskIdentity").replace("{n}", String(open))}</button></li>
              <li><button type="button" className={x.taskBtn} onClick={() => goTo("cs-ct-h")}>{progress.contacts ? t("revTaskContacts").replace("{n}", String(progress.contacts.open)).replace("{all}", String(progress.contacts.all)) : docLoading ? t("loading") : t("revTaskContactsNa")}</button></li>
              <li><button type="button" className={x.taskBtn} onClick={() => goTo("cs-rb-h")}>{progress.personRallies != null ? t("revTaskRallies").replace("{n}", String(progress.personRallies)) : docLoading ? t("loading") : t("revTaskRalliesNa")}</button></li>
            </ul>
          )}
        </div>
      </header>
      {!live && <p className={x.callout} data-tone="warn">{t("revMock")}</p>}
      {queue.length === 0 ? (
        <p className={x.callout}>{t("revEmpty")}</p>
      ) : (
        <div className={x.reviewGrid}>
          <ol className={x.queue} aria-label={t("revQueue")}>
            {queue.map((e) => {
              const c = covered(e);
              return (
                <li key={e.id}>
                  <button type="button" className={x.queueBtn} aria-current={current === e ? "true" : undefined} onClick={() => setPicked(`${e.id}|${e.trackId}|${e.evidence.frame}`)}>
                    <PlayerBadge player={e.player} small />
                    <span className={x.queueText}>
                      <span>{t(`kind_${e.kind}`)} · {Math.round(e.confidence * 100)}%</span>
                      <span className={x.mono}>{formatEvidence(e.evidence)}</span>
                    </span>
                    <span className={x.queueState} data-done={Boolean(c)}>{c ? `${t("revCorrected")}: ${t(`p${String(c.identity).slice(1)}`)}` : t("revPending")}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          {current && (
            <article className={x.panel} aria-labelledby="cs-rev-cur">
              <h2 id="cs-rev-cur" className={x.panelTitle} tabIndex={-1}>
                <PlayerBadge player={current.player} /> {t(`kind_${current.kind}`)}
              </h2>
              <p><EvidenceLink e={current.evidence} /> · {t("revConfidence")} {Math.round(current.confidence * 100)}% · {t("revUncertainNote")}</p>
              {live ? <CorrectionForm key={`${current.id}|${current.trackId}|${current.evidence.frame}`} event={current} onSaved={() => { reload(); refocus("cs-id-form"); }} onNext={goNext} /> : <p className={x.muted}>{t("revMockForm")}</p>}
            </article>
          )}
        </div>
      )}
      <RallyReview doc={doc} onSaved={() => { reloadDoc(); reload(); }} />
      <ContactReview doc={doc} onSaved={() => { reloadDoc(); reload(); }} />
      {live && (
        <section className={x.panel} aria-labelledby="cs-saved-h">
          <h2 id="cs-saved-h" className={x.panelTitle}>{t("corrSavedTitle")}</h2>
          {saved.state === "loading" && <div className={x.skeletonList} aria-label={t("loading")}><span /></div>}
          {saved.state === "error" && <p className={x.err}>{t("corrListError")}</p>}
          {saved.state === "ready" && saved.entries.length === 0 && <p className={x.muted}>{t("corrListEmpty")}</p>}
          {saved.state === "ready" && saved.entries.length > 0 && (
            <ol className={x.saved}>
              {sortEntries(saved.entries).map((e, i) => (
                <li key={e.id}>
                  <span className={x.mono}>#{i + 1}</span>{" "}
                  {e.type === "identity" && e.start_frame != null && e.end_frame != null ? (
                    <>
                      {t("corrEntryIdentity").replace("{track}", String(e.track_id ?? "?")).replace("{p}", e.identity ? t(`p${e.identity.slice(1)}`) : "?")}{" "}
                      <EvidenceLink e={ev(e.start_frame)} /> – <span className={x.mono}>{formatEvidence(ev(e.end_frame))}</span>
                    </>
                  ) : e.type === "rally_boundary" && e.start_frame != null && e.end_frame != null ? (
                    <>
                      {t("corrEntryRallyBoundary")}{" "}
                      <EvidenceLink e={ev(e.start_frame)} /> – <span className={x.mono}>{formatEvidence(ev(e.end_frame))}</span>
                    </>
                  ) : (e.type === "contact_review" || e.type === "shot_label") && e.frame != null ? (
                    <>
                      {e.type === "contact_review"
                        ? t("corrEntryContact").replace("{decision}", t(`dec_${e.decision ?? "confirmed"}`))
                        : t("corrEntryShot").replace("{type}", t(`shot_${e.shot_type ?? "unknown"}`))}{" "}
                      <EvidenceLink e={ev(e.frame)} />{e.player ? <> · {t(`p${e.player.slice(1)}`)}</> : null}
                    </>
                  ) : e.type === "hit_frame" && e.frame != null && e.hit_frame != null ? (
                    <>
                      {t("corrEntryHit").replace("{hit}", String(e.hit_frame))} <EvidenceLink e={ev(e.frame)} />
                    </>
                  ) : e.type === "mode" ? t("corrEntryMode").replace("{mode}", String(e.mode ?? "?")) : t("corrEntryOther").replace("{type}", e.type)}
                  {e.note && <span className={x.muted}> · “{e.note}”</span>}
                </li>
              ))}
            </ol>
          )}
          <p className={x.muted}>{t("revRawNote")}</p>
        </section>
      )}
    </section>
  );
}

"use client";

import { useShallow } from "zustand/react/shallow";
import { useCallback, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CheckCircle2, CircleDashed, Crosshair, MessageCircleQuestion, SkipForward, Tag, UserPlus, XCircle } from "lucide-react";
import {
  buildContactReview, buildHitFrame, buildShotLabel, hitOffset, hitTiming, CONTACT_FILTERS, contactCounts, contactNear, filterContacts, nextOpen, parseMatchContacts,
  type ContactDecision, type ContactFilter, type ContactProblem, type ContactRow,
} from "../../../lib/redesign/live/contacts";
import { saveCorrection } from "../../../lib/redesign/live/corrections-client";
import { SAVE_ERROR_KEY } from "../../../lib/redesign/live/corrections";
import { formatClock, formatEvidence } from "../../../lib/redesign/format";
import { contactQuestion } from "./feed-logic";
import { useShotSuggestions, type SuggestionsState } from "../../../lib/redesign/live/shots/use-shot-suggestions";
import ShotSuggestion from "../../../lib/redesign/live/shots/suggestion-view";
import EvaluationView from "../../../lib/redesign/live/shots/evaluation-view";
import { shotClassName, shotText } from "../../../lib/redesign/live/shots/copy";
import type { ShotClass } from "../../../lib/redesign/live/shots/rules";
import type { PlayerId } from "../../../lib/redesign/mock/types";
import { useCourtside, type Layers } from "./store";
import { tr } from "./copy";
import { radioKeyDown } from "./radio-keys";
import { EvidenceLink, PlayerBadge } from "./parts";
import ReviewPreview, { type PreviewControl } from "./review-preview";
import { contactKeyAction } from "./review-keys";
import { refocus } from "./refocus";
import w from "./watch.module.css";
import type { MatchDocState } from "./use-match-doc";
import s from "./courtside.module.css";
import x from "./screens.module.css";

const PROBLEM_KEY: Record<ContactProblem, string> = { frame: "ctErrFrame", player: "ctErrPlayer", decision: "ctErrFrame", type: "ctErrType", note: "corrErrNote", hit: "ctErrHit" };
const CONTACT_LAYERS: Layers = { boxes: true, trail: true, uncertainOnly: false, court: false, tentative: false };
const isPlayer = (p: string | null): p is PlayerId => p === "P1" || p === "P2" || p === "P3" || p === "P4";

/** Status in words with an icon, so it never relies on colour. */
function StatusTag({ r }: { r: ContactRow }) {
  const lang = useCourtside((x) => x.lang);
  const key = r.status === "candidate" ? "ctStatusCandidate" : r.status === "rejected" ? "ctStatusRejected" : r.source === "manual" ? "ctStatusAdded" : "ctStatusConfirmed";
  const Icon = r.status === "candidate" ? CircleDashed : r.status === "rejected" ? XCircle : CheckCircle2;
  return <span className={x.originTag} data-origin={r.status === "candidate" ? "candidate" : r.status === "rejected" ? "rejected" : "person"}><Icon size={13} aria-hidden /> {tr(lang, key)}</span>;
}

function labelText(t: (k: string) => string, r: ContactRow): string {
  if (!r.shot) return t("ctNoShot");
  const type = t(`shot_${r.shot.type}`);
  if (r.shot.source === "manual") return `${type} · ${t("ctLabelPerson")}`;
  if (r.shot.source === "trajectory_estimate") return `${type} · ${t("ctLabelEstimate")}`;
  return t("ctLabelNone");
}

type Notice = { ok: boolean; text: string } | null;

function ContactDetail({ row, rows, players, types, window, stale, suggestions, onSaved, onNext }: {
  suggestions: SuggestionsState;
  row: ContactRow; rows: ContactRow[]; players: string[]; types: string[]; window: number;
  /** True while the match document is read again after a save: the rows may be out of date, so nothing is saved. */
  stale: boolean;
  /** Told what was saved; `advance` moves the panel to the next candidate to decide. */
  onSaved: (message: string, advance: boolean) => void;
  onNext: () => void;
}) {
  const { lang, live, match } = useCourtside(useShallow((x) => ({ lang: x.lang, live: x.live, match: x.match })));
  const t = (k: string) => tr(lang, k);
  const [player, setPlayer] = useState<string | null>(row.player);
  const [shotType, setShotType] = useState<string>(row.shot?.type && types.includes(row.shot.type) ? row.shot.type : "unknown");
  // L saves only a label a person chose in this panel (Shift + letter or the menu), never the preselected estimate.
  const [chosen, setChosen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const previewFrame = useRef(row.frame);
  const [cursor, setCursor] = useState(row.frame);
  const onFrame = useCallback((f: number) => { previewFrame.current = f; setCursor(f); }, []);
  const control = useRef<PreviewControl>(null);
  if (!live) return null;
  const ev = row.evidence;
  const near = contactNear(rows, cursor, window);

  const send = async (built: ReturnType<typeof buildContactReview> | ReturnType<typeof buildShotLabel> | ReturnType<typeof buildHitFrame>, okKey: string, advance: boolean) => {
    setNotice(null);
    if (!built.ok) { setNotice({ ok: false, text: t(PROBLEM_KEY[built.problem]) }); return; }
    setBusy(true);
    const r = await saveCorrection(live.jobId, built.payload);
    setBusy(false);
    if (!r.ok) {
      setNotice({ ok: false, text: `${t(SAVE_ERROR_KEY[r.code] ?? "corrErrFailed")}${r.message ? ` (${r.code}: ${r.message})` : ""}` });
      return;
    }
    onSaved(t(okKey), advance);
  };
  const decide = (decision: ContactDecision) =>
    send(buildContactReview({ frame: decision === "added" ? previewFrame.current : row.frame, decision, player }, match.frameCount, players),
      decision === "rejected" ? "ctSavedRejected" : decision === "added" ? "ctSavedAdded" : "ctSavedConfirmed", decision !== "added");
  const label = () => send(buildShotLabel({ frame: row.frame, shotType, player }, match.frameCount, players, types), "ctSavedLabel", false);
  // Accepting the AI suggestion saves the same shot_label a person would save by hand: their decision is the ground truth.
  const accept = (type: ShotClass) => { setShotType(type); void send(buildShotLabel({ frame: row.frame, shotType: type, player }, match.frameCount, players, types), "ctSavedLabel", false); };
  const ask = () => {
    const st = useCourtside.getState();
    const statusKey = row.status === "candidate" ? "ctStatusCandidate" : row.status === "rejected" ? "ctStatusRejected" : row.source === "manual" ? "ctStatusAdded" : "ctStatusConfirmed";
    st.setAskDraft(contactQuestion(t("askContactTemplate"), {
      clock: formatClock(row.timeSec), frame: row.frame, who: row.player ? t(`p${row.player.slice(1)}`) : t("ctNoPlayer"),
      status: t(statusKey), label: labelText(t, row),
    }));
    st.setChannel("ask");
  };
  const markHit = () => send(buildHitFrame({ frame: row.frame, hitFrame: previewFrame.current }, match.frameCount), "ctSavedHit", false);
  const hit = row.shot?.hitFrame ?? null;
  const hitRel = (() => {
    if (hit == null) return "";
    const o = hitOffset(row.frame, hit, match.fps);
    if (o.frames === 0) return t("ctHitSame");
    const sec = o.seconds == null ? t("unavailable") : Math.abs(o.seconds).toFixed(2);
    return t(o.frames < 0 ? "ctHitBefore" : "ctHitAfter").replace("{n}", String(Math.abs(o.frames))).replace("{s}", sec);
  })();
  const n = (v: number | null, unit: string, digits = 0) => (v == null ? t("unavailable") : `${v.toFixed(digits)} ${unit}`);

  // Panel keys (focus inside the panel): they stop here, so Watch's and the channel keys do not also fire.
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest("input, select, textarea, [contenteditable=true]")) return;
    const a = contactKeyAction(e, players, types);
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    if (a.kind === "ignore") return;
    if (a.kind === "step") { control.current?.step(a.delta); return; }
    if (a.kind === "player") { setPlayer(a.player); return; }
    if (a.kind === "shot") { setShotType(a.type); setChosen(true); return; }
    if (busy || stale) return;
    if (a.kind === "confirm") void decide("confirmed");
    else if (a.kind === "reject") void decide("rejected");
    else if (a.kind === "next") onNext();
    else if (a.kind === "hit") { if (row.shot) void markHit(); else setNotice({ ok: false, text: t("ctNoShotHint") }); }
    else if (a.kind === "label") {
      if (!row.shot) setNotice({ ok: false, text: t("ctNoShotHint") });
      else if (!chosen) setNotice({ ok: false, text: t("ctLabelChooseFirst") });
      else void label();
    }
  };

  return (
    <article className={x.panel} id="cs-ct-panel" aria-labelledby="cs-ct-cur" aria-describedby="cs-ct-keys" onKeyDown={onKeyDown}>
      <h3 id="cs-ct-cur" className={x.panelTitle}>
        {isPlayer(row.player) ? <PlayerBadge player={row.player} /> : null} {t("ctCandidateAt")} <EvidenceLink e={{ frame: row.frame, timeSec: row.timeSec }} />
      </h3>
      <p className={x.row}><StatusTag r={row} /> <span className={x.mono}>{labelText(t, row)}</span>
        {row.shot?.estimate && row.shot.source === "manual" && <span className={x.muted}>({t("ctEstimateWas")} {t(`shot_${row.shot.estimate}`)})</span>}
        {row.shot?.flags.includes("same_player_twice") && <span className={x.err}>{t("ctFlagTwice")}</span>}
      </p>
      <div className={x.rbEditor}>
        <div className={x.rbEditorMedia}>
          <ReviewPreview eventFrame={row.frame} trackId={row.trackId} start={Math.max(0, row.frame - window)} end={Math.min(match.frameCount - 1, row.frame + window)}
            caption={t("ctPreviewCaption").replace("{w}", String(window))} layers={CONTACT_LAYERS} onFrame={onFrame} controlRef={control} />
          <p id="cs-ct-keys" className={x.muted}>{t("ctKeysHint")}</p>
        </div>
        <div className={x.rbEditorFields}>
          <dl className={x.facts}>
            <div><dt>{t("ctTurn")}</dt><dd>{n(ev?.turnDeg ?? null, "°", 1)}</dd></div>
            <div><dt>{t("ctSteps")}</dt><dd>{ev ? `${n(ev.stepBeforePx, "px")} → ${n(ev.stepAfterPx, "px")}` : t("unavailable")}</dd></div>
            <div><dt>{t("ctDistance")}</dt><dd>{n(ev?.distanceToPlayerPx ?? null, "px")}</dd></div>
            <div><dt>{t("ctShuttleConf")}</dt><dd>{ev?.shuttleConfidence == null ? t("unavailable") : `${Math.round(ev.shuttleConfidence * 100)}%`}</dd></div>
          </dl>
          <p className={x.muted}>{t("ctEvidenceNote")}</p>
          <fieldset className={x.fieldset}>
            <legend>{t("ctPlayer")}</legend>
            <div className={x.assign} role="radiogroup" aria-label={t("ctPlayer")} onKeyDown={radioKeyDown}>
              {players.filter(isPlayer).map((id) => (
                <button key={id} type="button" role="radio" aria-checked={player === id} tabIndex={player === id || (player == null && id === players[0]) ? 0 : -1} className={x.assignBtn} onClick={() => setPlayer(id)}>
                  <PlayerBadge player={id} small /> {t(`p${id.slice(1)}`)}
                </button>
              ))}
            </div>
          </fieldset>
          <div className={x.row}>
            <button type="button" className={s.btnPrimary} onClick={() => decide("confirmed")} disabled={busy || stale}><CheckCircle2 size={15} aria-hidden /> {t("ctConfirm")}</button>
            <button type="button" className={s.btn} onClick={() => decide("rejected")} disabled={busy || stale}><XCircle size={15} aria-hidden /> {t("ctReject")}</button>
            <button type="button" className={s.btn} onClick={onNext} disabled={busy || stale}><SkipForward size={15} aria-hidden /> {t("ctNext")}</button>
            <button type="button" className={s.btn} onClick={ask}><MessageCircleQuestion size={15} aria-hidden /> {t("ctAsk")}</button>
          </div>
          <ShotSuggestion state={suggestions} contactId={row.id} lang={lang} personLabel={row.shot?.source === "manual" ? row.shot.type : null}
            onAccept={accept} disabled={busy || stale || !row.shot} classes={{ box: x.suggest, chip: x.originTag, text: x.muted, button: s.btnPrimary, list: x.suggestList, details: x.suggestDetails, mono: x.mono }} />
          <div className={x.frames}>
            <label className={x.field}><span>{t("ctShotType")}</span>
              <select className={x.input} value={shotType} onChange={(e) => { setShotType(e.target.value); setChosen(true); }}>
                {types.map((k) => <option key={k} value={k}>{t(`shot_${k}`)}</option>)}
              </select>
            </label>
            <button type="button" className={s.btn} onClick={label} disabled={busy || stale || !row.shot}><Tag size={15} aria-hidden /> {t("ctSaveLabel")}</button>
          </div>
          {!row.shot && <p className={x.muted}>{t("ctNoShotHint")}</p>}
          <dl className={x.facts}>
            <div><dt>{t("ctHitTitle")}</dt><dd>{hit != null ? <>{match.fps > 0 ? <EvidenceLink e={{ frame: hit, timeSec: hit / match.fps }} /> : <span className={x.mono}>f{hit}</span>} <span className={x.muted}>· {hitRel}</span></> : t("ctHitNone")}</dd></div>
          </dl>
          <div className={x.row}>
            <button type="button" className={s.btn} onClick={markHit} disabled={busy || stale || !row.shot}>
              <Crosshair size={15} aria-hidden /> {t("ctHitMark").replace("{frame}", String(cursor))}
            </button>
          </div>
          {(cursor < row.frame - window || cursor > row.frame + window) && row.shot && <p className={x.err}>{t("ctHitOutside").replace("{w}", String(window))}</p>}
          <p className={x.muted}>{t("ctHitNote")}</p>
          <div className={x.row}>
            <button type="button" className={s.btn} onClick={() => decide("added")} disabled={busy || stale || player == null || near != null}>
              <UserPlus size={15} aria-hidden /> {t("ctAddAtPreview").replace("{frame}", String(cursor))}
            </button>
          </div>
          {near && <p className={x.muted}>{t(near.id === row.id ? "ctAddSelf" : "ctAddNear").replace("{frame}", String(near.frame))}</p>}
          <div role="status" aria-live="polite">
            {busy && <p className={x.muted}>{t("corrSaving")}</p>}
            {notice && <p className={notice.ok ? x.ok : x.err}>{notice.ok ? <CheckCircle2 size={14} aria-hidden /> : <XCircle size={14} aria-hidden />} {notice.text}</p>}
          </div>
        </div>
      </div>
    </article>
  );
}

/**
 * Contact candidates of the match analysis (shuttle-path turns near a player, a heuristic, unvalidated), with the
 * person's decisions: confirm (and say who hit), reject, add a missed one, and label the shot. Each decision is saved
 * through the backend's corrections endpoint; the match document is read again after a save.
 */
const signed = (v: number) => (v > 0 ? `+${v}` : String(v));

export default function ContactReview({ doc, onSaved }: { doc: MatchDocState; onSaved: () => void }) {
  const { lang, live, match } = useCourtside(useShallow((x) => ({ lang: x.lang, live: x.live, match: x.match })));
  const t = (k: string) => tr(lang, k);
  const data = useMemo(() => parseMatchContacts(doc.raw), [doc.raw]);
  const matchRev = useCourtside((x) => x.matchRev);
  const suggestions = useShotSuggestions(live?.jobId ?? null, doc.state === "ready" ? doc.raw : null, matchRev);
  const [filter, setFilter] = useState<ContactFilter>("open");
  const [picked, setPicked] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  if (!live) {
    return (
      <section className={x.panel} aria-labelledby="cs-ct-h">
        <h2 id="cs-ct-h" className={x.panelTitle}>{t("ctTitle")}</h2>
        <p className={x.muted}>{t("ctMock")}</p>
      </section>
    );
  }
  const rows = data?.rows ?? [];
  const counts = contactCounts(rows);
  const timing = hitTiming(rows, match.fps);
  const shown = filterContacts(rows, filter);
  const current = shown.find((r) => r.id === picked) ?? shown[0] ?? null;
  const afterSave = (message: string, advance: boolean) => {
    setSaved(message);
    refocus("cs-ct-panel");
    if (current) {
      const next = advance ? nextOpen(rows.filter((r) => r.id !== current.id), current.frame) : null;
      // Moving on to an undecided candidate shows the "To decide" group, so the detail always matches a listed row.
      if (next && filter !== "all") setFilter("open");
      setPicked(next?.id ?? current.id);
    }
    onSaved();
  };
  const goNext = () => {
    const n = nextOpen(rows, current?.frame ?? -1);
    if (n) { setFilter((f) => (f === "open" || f === "all" ? f : "open")); setPicked(n.id); refocus("cs-ct-panel"); }
  };

  return (
    <section className={x.panel} aria-labelledby="cs-ct-h">
      <div className={x.panelHead}>
        <h2 id="cs-ct-h" className={x.panelTitle}>{t("ctTitle")}</h2>
        <div className={`${w.seg} ${x.segWrap}`} role="radiogroup" aria-label={t("ctFilter")} onKeyDown={radioKeyDown}>
          {CONTACT_FILTERS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={filter === f} tabIndex={filter === f ? 0 : -1} className={w.segBtn} onClick={() => setFilter(f)}>
              {t(`ctF_${f}`)} <span className={x.mono}>{counts[f]}</span>
            </button>
          ))}
        </div>
      </div>
      <p className={x.lead}>{t("ctLead")}</p>
      {doc.state === "loading" && !data && <div className={x.skeletonList} aria-label={t("loading")}><span /><span /></div>}
      {doc.state === "error" && <p className={x.err}>{t("ctError")}</p>}
      {doc.state !== "error" && data && rows.length === 0 && <p className={x.muted}>{t("ctEmpty")}</p>}
      {timing && (
        <p className={x.muted}>
          {t("ctTimingLead")}{" "}
          <span className={x.mono}>
            {t("ctTiming").replace("{n}", String(timing.n)).replace("{med}", signed(timing.medianFrames))
              .replace("{sec}", timing.medianSec == null ? t("unavailable") : signed(Number(timing.medianSec.toFixed(2))))
              .replace("{min}", signed(timing.minFrames)).replace("{max}", signed(timing.maxFrames))}
          </span>
        </p>
      )}
      <div role="status" aria-live="polite">{saved && <p className={x.ok}><CheckCircle2 size={14} aria-hidden /> {saved}</p>}</div>
      {data && rows.length > 0 && (
        <div className={x.reviewGrid}>
          {shown.length === 0 ? <p className={x.muted}>{t("ctFilterEmpty")}</p> : (
            <ol className={x.queue} aria-label={t("ctTitle")}>
              {shown.map((r) => (
                <li key={r.id}>
                  <button type="button" className={x.queueBtn} aria-current={current?.id === r.id ? "true" : undefined} onClick={() => { setSaved(null); setPicked(r.id); }}>
                    {isPlayer(r.player) ? <PlayerBadge player={r.player} small /> : <span className={x.noPlayer} title={t("ctNoPlayer")}>?</span>}
                    <span className={x.queueText}>
                      <span className={x.mono}>{formatEvidence({ frame: r.frame, timeSec: r.timeSec })}</span>
                      <span className={x.muted}>{labelText(t, r)}</span>
                      {r.shot?.source !== "manual" && suggestions.kind === "ready" && (() => { const g = suggestions.suggestionFor(r.id); return g?.label ? <span className={x.muted}>{shotText(lang, "shotAiShort")}: {shotClassName(lang, g.label)} · {shotText(lang, `shotSourceShort_${g.source}`)}</span> : null; })()}
                    </span>
                    <StatusTag r={r} />
                  </button>
                </li>
              ))}
            </ol>
          )}
          {current && (
            <ContactDetail key={`${current.id}|${current.frame}|${current.status}|${current.shot?.type ?? ""}`} row={current} rows={rows}
              players={data.players} types={data.types} window={data.window} stale={doc.state !== "ready"} suggestions={suggestions} onSaved={afterSave} onNext={() => { setSaved(null); goNext(); }} />
          )}
        </div>
      )}
      <EvaluationView state={suggestions} lang={lang} classes={{ box: x.suggest, text: x.muted, table: x.evalTable, mono: x.mono, details: x.suggestDetails }} />
      <p className={x.muted}>{t("ctNote")}</p>
    </section>
  );
}

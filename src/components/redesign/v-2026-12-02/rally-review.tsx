"use client";

import { useShallow } from "zustand/react/shallow";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CheckCircle2, CircleDashed, LoaderCircle, Plus, Scissors, UserCheck, XCircle } from "lucide-react";
import {
  BOUNDARY_NOTE_LIMIT, buildBoundaryPayload, detectedFrameSet, detectedShare, newRallyDraft, parseMatchRallies, rallyOrigin,
  wouldSupersede, type BoundaryProblem, type MatchRallyLite,
} from "../../../lib/redesign/live/rally-boundaries";
import { saveCorrection } from "../../../lib/redesign/live/corrections-client";
import { SAVE_ERROR_KEY } from "../../../lib/redesign/live/corrections";
import { loadOverlayFor } from "../../../lib/redesign/live/overlay-load";
import { clamp, formatEvidence } from "../../../lib/redesign/format";
import { useCourtside, type Layers } from "./store";
import type { MatchDocState } from "./use-match-doc";
import { tr } from "./copy";
import { EvidenceLink } from "./parts";
import ReviewPreview from "./review-preview";
import BoundaryStrip from "./boundary-strip";
import s from "./courtside.module.css";
import x from "./screens.module.css";

const PROBLEM_KEY: Record<BoundaryProblem, string> = { interval: "rbErrInterval", note: "corrErrNote", index: "rbErrIndex" };
/** The rally preview shows the shuttle trail too: rally boundaries are judged on the shuttle. */
const RALLY_LAYERS: Layers = { boxes: true, trail: true, uncertainOnly: false, court: false, tentative: false };

/** What the editor works on: an existing rally (its index in the match document) or a new one. */
type Draft = { key: string; rallyIndex: number | null; start: number; end: number; anchor: number };

function OriginTag({ r }: { r: MatchRallyLite }) {
  const lang = useCourtside((x) => x.lang);
  const person = rallyOrigin(r) === "person";
  return (
    <span className={x.originTag} data-origin={person ? "person" : r.status}>
      {person ? <UserCheck size={13} aria-hidden /> : <CircleDashed size={13} aria-hidden />}
      {tr(lang, person ? "rbOriginPerson" : r.status === "candidate" ? "rbOriginAuto" : "rbOriginUncertain")}
    </span>
  );
}

/** Start and end of a rally, taken from the preview's frame (buttons, or I and O like an editing suite), then saved. */
function BoundaryEditor({ draft, items, detected, onCancel, onSaved }: { draft: Draft; items: MatchRallyLite[]; detected: ReadonlySet<number> | null; onCancel: () => void; onSaved: () => void }) {
  const { lang, live, match } = useCourtside(useShallow((x) => ({ lang: x.lang, live: x.live, match: x.match })));
  const t = (k: string) => tr(lang, k);
  const last = Math.max(0, match.frameCount - 1);
  const [region, setRegion] = useState({ start: draft.start, end: draft.end });
  const { start, end } = region;
  const setStart = (v: number) => setRegion((r) => ({ ...r, start: v }));
  const setEnd = (v: number) => setRegion((r) => ({ ...r, end: v }));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [cursor, setCursor] = useState(draft.anchor);
  const previewFrame = useRef(draft.anchor);
  const onFrame = useCallback((f: number) => { previewFrame.current = f; setCursor(f); }, []);
  const replaced = useMemo(() => wouldSupersede(items, { start, end }), [items, start, end]);
  // The backend ignores rally_index: the edited candidate goes only when the boundary covers more than half of it.
  const keepsEdited = draft.rallyIndex != null && !replaced.some((r) => r.index === draft.rallyIndex);
  if (!live) return null;
  const at = (f: number) => formatEvidence({ frame: f, timeSec: f / match.fps });
  const takeStart = () => setStart(previewFrame.current);
  const takeEnd = () => setEnd(previewFrame.current);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "i" || e.key === "I") { e.preventDefault(); takeStart(); }
    if (e.key === "o" || e.key === "O") { e.preventDefault(); takeEnd(); }
  };
  const save = async () => {
    setNotice(null);
    const built = buildBoundaryPayload({ rallyIndex: draft.rallyIndex, start, end, note }, match.frameCount);
    if (!built.ok) { setNotice({ ok: false, text: t(PROBLEM_KEY[built.problem]) }); return; }
    setBusy(true);
    const r = await saveCorrection(live.jobId, built.payload);
    setBusy(false);
    if (!r.ok) {
      const key = SAVE_ERROR_KEY[r.code];
      setNotice({ ok: false, text: `${t(key ?? "corrErrFailed")}${r.message ? ` (${r.code}: ${r.message})` : ""}` });
      return;
    }
    setNotice({ ok: true, text: t("rbSaved") });
    setNote("");
    onSaved();
  };
  const titleId = `cs-rb-ed-${draft.key}`;

  return (
    <div className={x.form} onKeyDown={onKeyDown} role="group" aria-labelledby={titleId}>
      <h3 id={titleId} className={x.panelTitle}>
        {draft.rallyIndex != null ? t("rbEditing").replace("{n}", String(draft.rallyIndex)) : t("rbAdding")}
      </h3>
      <div className={x.rbEditor}>
        <div className={x.rbEditorMedia}>
          <ReviewPreview eventFrame={draft.anchor} trackId={null} start={Math.min(start, end)} end={Math.max(start, end)} caption={t("rbPreviewCaption")} layers={RALLY_LAYERS} onFrame={onFrame} />
          <BoundaryStrip region={region} onChange={setRegion} last={last} fps={match.fps} cursor={cursor} items={items} editing={draft.rallyIndex} detected={detected} />
        </div>
        <div className={x.rbEditorFields}>
          <div className={x.frames}>
            <label className={x.field}><span>{t("rbStart")}</span>
              <input type="number" inputMode="numeric" min={0} max={last} value={start} onChange={(e) => setStart(clamp(Math.round(Number(e.target.value)), 0, last))} />
              <span className={x.mono}>{at(start)}</span>
            </label>
            <button type="button" className={s.btn} onClick={takeStart} aria-keyshortcuts="I">{t("rbSetStart")}</button>
            <label className={x.field}><span>{t("rbEnd")}</span>
              <input type="number" inputMode="numeric" min={0} max={last} value={end} onChange={(e) => setEnd(clamp(Math.round(Number(e.target.value)), 0, last))} />
              <span className={x.mono}>{at(end)}</span>
            </label>
            <button type="button" className={s.btn} onClick={takeEnd} aria-keyshortcuts="O">{t("rbSetEnd")}</button>
          </div>
          <p className={x.mono}>{end > start ? `${((end - start) / match.fps).toFixed(2)} s · ${end - start + 1} f` : t("rbErrInterval")}</p>
          <p className={x.callout} data-tone={replaced.length ? "warn" : undefined}>
            {replaced.length
              ? t("rbSupersede").replace("{list}", replaced.map((r) => `#${r.index} (f${r.startFrame}–f${r.endFrame})`).join(", "))
              : t("rbSupersedeNone")}
          </p>
          {keepsEdited && <p className={x.callout} data-tone="warn">{t("rbKeepsEdited").replace("{n}", String(draft.rallyIndex))}</p>}
          <label className={x.field}><span>{t("corrNote")} <span className={x.muted}>({note.length}/{BOUNDARY_NOTE_LIMIT})</span></span>
            <textarea rows={2} maxLength={BOUNDARY_NOTE_LIMIT} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <div className={x.row}>
            <button type="button" className={s.btnPrimary} onClick={save} disabled={busy}>
              {busy ? <LoaderCircle size={15} aria-hidden /> : <Scissors size={15} aria-hidden />} {t("rbSave")}
            </button>
            <button type="button" className={s.btn} onClick={onCancel} disabled={busy}>{t("rbCancel")}</button>
          </div>
          <div role="status" aria-live="polite">
            {busy && <p className={x.muted}>{t("corrSaving")}</p>}
            {notice && <p className={notice.ok ? x.ok : x.err}>{notice.ok ? <CheckCircle2 size={14} aria-hidden /> : <XCircle size={14} aria-hidden />} {notice.text}</p>}
          </div>
          <p className={x.muted}>{t("rbKeysHint")}</p>
        </div>
      </div>
    </div>
  );
}

/**
 * Rally boundaries: the match analysis's rally list (automatic candidates, unvalidated, and boundaries a person set),
 * with an editor that saves a `rally_boundary` correction through the backend. The list is read again after a save,
 * because the backend applies saved boundaries when it builds the match document.
 */
export default function RallyReview({ doc, onSaved }: { doc: MatchDocState; onSaved: () => void }) {
  const { lang, live, match } = useCourtside(useShallow((x) => ({ lang: x.lang, live: x.live, match: x.match })));
  const t = (k: string) => tr(lang, k);
  const [draft, setDraft] = useState<Draft | null>(null);
  /** The editor closes after a save (a second save would add a second rally); the message stays on the panel. */
  const [saved, setSaved] = useState(false);
  const [detected, setDetected] = useState<{ key: unknown; set: Set<number> | null } | null>(null);

  const data = useMemo(() => parseMatchRallies(doc.raw), [doc.raw]);
  useEffect(() => {
    if (!live) return;
    let on = true;
    loadOverlayFor(live, match.frameCount).then((index) => { if (on) setDetected({ key: live, set: detectedFrameSet(index) }); });
    return () => { on = false; };
  }, [live, match.frameCount]);

  if (!live) {
    return (
      <section className={x.panel} aria-labelledby="cs-rb-h">
        <h2 id="cs-rb-h" className={x.panelTitle}>{t("rbTitle")}</h2>
        <p className={x.muted}>{t("rbMock")}</p>
      </section>
    );
  }
  const state = doc.state;
  const items = data?.items ?? [];
  const frames = detected && detected.key === live ? detected.set : null;
  const ev = (f: number) => ({ frame: f, timeSec: f / match.fps });
  const share = (r: MatchRallyLite): { v: number | null; counted: boolean } =>
    r.shuttleCoverage != null ? { v: r.shuttleCoverage, counted: false } : { v: detectedShare(frames, r.startFrame, r.endFrame), counted: true };
  const people = items.filter((r) => rallyOrigin(r) === "person").length;
  const addAtPlayhead = () => {
    const f = useCourtside.getState().frame;
    const d = newRallyDraft(f, match.fps, match.frameCount);
    if (d) setDraft({ key: `new-${f}`, rallyIndex: null, start: d.start, end: d.end, anchor: d.start });
  };

  return (
    <section className={x.panel} aria-labelledby="cs-rb-h">
      <div className={x.panelHead}>
        <h2 id="cs-rb-h" className={x.panelTitle}>{t("rbTitle")}</h2>
        <button type="button" className={s.btn} onClick={() => { setSaved(false); addAtPlayhead(); }} disabled={match.frameCount < 2 || state !== "ready"}>
          <Plus size={15} aria-hidden /> {t("rbAdd")}
        </button>
      </div>
      <p className={x.lead}>{t("rbLead")}</p>
      <div role="status" aria-live="polite">{saved && <p className={x.ok}><CheckCircle2 size={14} aria-hidden /> {t("rbSaved")}</p>}</div>
      {state === "loading" && !data && <div className={x.skeletonList} aria-label={t("loading")}><span /><span /></div>}
      {state === "error" && <p className={x.err}>{t("rbError")}</p>}
      {state === "ready" && items.length === 0 && <p className={x.muted}>{t("rbEmpty")}</p>}
      {data && items.length > 0 && (
        <>
          <p className={x.tally}><b>{items.length - people}</b> {t("rbTallyAuto")} · <b>{people}</b> {t("rbTallyPerson")}{data?.method ? ` · ${t("rbMethod").replace("{method}", data.method)}` : ""}</p>
          <table className={x.rbTable}>
            <caption className={s.visuallyHidden}>{t("rbTitle")}</caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">{t("rbColOrigin")}</th>
                <th scope="col">{t("rbColFrames")}</th>
                <th scope="col">{t("rbColLength")}</th>
                <th scope="col">{t("rbColShuttle")}</th>
                <th scope="col">{t("rbColContacts")}</th>
                <th scope="col"><span className={s.visuallyHidden}>{t("rbEdit")}</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => {
                const sh = share(r);
                const n = r.endFrame - r.startFrame + 1;
                const key = `${r.index}|${r.startFrame}|${r.endFrame}`;
                return (
                  <tr key={key} aria-current={draft?.key === key ? "true" : undefined}>
                    <th scope="row">{r.index}</th>
                    <td data-label={t("rbColOrigin")}><OriginTag r={r} /></td>
                    <td data-label={t("rbColFrames")}><EvidenceLink e={ev(r.startFrame)} /> – <span className={x.mono}>{formatEvidence(ev(r.endFrame))}</span></td>
                    <td data-label={t("rbColLength")} className={x.mono}>{((r.endFrame - r.startFrame) / match.fps).toFixed(1)} s · {n} f</td>
                    <td data-label={t("rbColShuttle")} className={x.mono}>
                      {sh.v == null ? t("unavailable") : `${Math.round(sh.v * 100)}%${sh.counted ? ` ${t("rbShareCounted")}` : ""}`}
                    </td>
                    <td data-label={t("rbColContacts")} className={x.mono}>{r.contacts ?? t("unavailable")}</td>
                    <td>
                      {rallyOrigin(r) === "person" ? <span className={x.muted}>{t("rbPersonFixed")}</span> : (
                      <button type="button" className={s.btn} disabled={state !== "ready"} onClick={() => setDraft({ key, rallyIndex: r.index, start: r.startFrame, end: r.endFrame, anchor: r.startFrame })}
                        aria-label={`${t("rbEdit")} ${t("rally")} ${r.index}`}>
                        <Scissors size={14} aria-hidden /> {t("rbEdit")}
                      </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}
      {draft && (
        <BoundaryEditor
          key={draft.key}
          draft={draft}
          items={items}
          detected={frames}
          onCancel={() => setDraft(null)}
          onSaved={() => { setDraft(null); setSaved(true); onSaved(); }}
        />
      )}
      <p className={x.muted}>{t("rbNote")}</p>
    </section>
  );
}

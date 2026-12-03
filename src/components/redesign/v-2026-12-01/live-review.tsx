"use client";

import { useState } from "react";
import { CheckCircle2, Loader, Repeat2, Save, XCircle } from "lucide-react";
import { buildIdentityPayload, defaultInterval, identitiesFor, NOTE_LIMIT, SAVE_ERROR_KEY, type CorrectionEntry, type DraftProblem } from "../../../lib/redesign/live/corrections";
import { saveCorrection } from "../../../lib/redesign/live/corrections-client";
import { describeAll, type Erratum } from "../../../lib/redesign/live/errata";
import { loadLiveAnalysis } from "../../../lib/redesign/live/load";
import type { IdentityEvent } from "../../../lib/redesign/mock/types";
import { formatEvidence } from "../../../lib/redesign/format";
import { useRoom } from "./store";
import { tr } from "./copy";
import { Ev } from "./parts";
import s from "./cutting-room.module.css";
import x from "./review.module.css";

const PROBLEM_KEY: Record<DraftProblem, string> = { track: "corrErrTrack", identity: "corrErrIdentity", interval: "corrErrInterval", note: "corrErrNote" };
const LABEL: Record<string, string> = { P1: "p1", P2: "p2", P3: "p3", P4: "p4" };

/**
 * Saves one identity correction for a real analysis through the backend's corrections endpoint. The backend keeps the
 * raw output, stores the correction in its own file and rebuilds the derived files; the lab then reloads them.
 */
export function LiveCorrectionForm({ event, onSaved }: { event: IdentityEvent; onSaved: () => void }) {
  const { lang, live, match, refreshLive } = useRoom();
  const t = (k: string) => tr(lang, k);
  const fps = match.fps;
  const def = defaultInterval(event.evidence.frame, fps, match.frameCount);
  const [target, setTarget] = useState<string>(event.player);
  const [start, setStart] = useState(def.start);
  const [end, setEnd] = useState(def.end);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  if (!live) return null;
  const ids = identitiesFor(live.info.identities);
  const same = target === event.player;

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

  if (event.trackId == null) return <p className={x.muted}>{t("corrNoTrack")}</p>;
  const time = (f: number) => formatEvidence({ frame: f, timeSec: f / fps });

  return (
    <div className={x.liveForm}>
      <fieldset className={x.fieldset}>
        <legend className={x.legend}>{t("corrAssign")}</legend>
        <div className={s.seg} role="group">
          {ids.map((id) => <button key={id} type="button" className={s.segBtn} aria-pressed={target === id} onClick={() => setTarget(id)}>{t(LABEL[id])}</button>)}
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
        <button type="button" className={s.btn} onClick={() => { setStart(def.start); setEnd(def.end); }}>{t("corrResetInterval")}</button>
      </div>
      <label className={x.field}><span>{t("corrNote")} <span className={x.muted}>({note.length}/{NOTE_LIMIT})</span></span>
        <textarea rows={2} maxLength={NOTE_LIMIT} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <p className={`${s.mono} ${x.muted}`}>{t("corrTrack")} {event.trackId}</p>
      <div className={x.actions}>
        <button className={`${s.btn} ${s.btnPrimary}`} onClick={save} disabled={busy}>
          {busy ? <Loader size={15} aria-hidden /> : same ? <CheckCircle2 size={15} aria-hidden /> : <Repeat2 size={15} aria-hidden />}
          {(same ? t("corrConfirmAs") : t("corrReassignTo")).replace("{p}", t(LABEL[target]))}
        </button>
      </div>
      <div role="status" aria-live="polite">
        {busy && <p className={x.muted}>{t("corrSaving")}</p>}
        {notice && <p className={notice.ok ? x.ok : x.err}>{notice.ok ? <Save size={14} aria-hidden /> : <XCircle size={14} aria-hidden />} {notice.text}</p>}
      </div>
      <p className={x.muted} style={{ marginBottom: 0 }}>{t("corrRules")}</p>
    </div>
  );
}

const MODE_KEY: Record<string, string> = { auto: "ingModeAuto", singles: "ingModeSingles", doubles: "ingModeDoubles" };

/** Words for each saved correction type (shared descriptions from live/errata.ts); a future type keeps its name. */
function entryText(t: (k: string) => string, e: Erratum): string {
  const who = e.player && LABEL[e.player] ? t(LABEL[e.player]) : null;
  switch (e.kind) {
    case "identity": return t("corrEntryIdentity").replace("{track}", String(e.detail.track ?? "?")).replace("{p}", who ?? t("unavailable"));
    case "rally": return `${t("corrEntryRally")} ${e.detail.rallyIndex != null ? t("corrEntryRallyFor").replace("{n}", String(e.detail.rallyIndex)) : t("corrEntryRallyNew")}`;
    case "contact": return `${t(e.detail.decision ? `corrEntryContact_${e.detail.decision}` : "corrEntryContact")}${who ? ` · ${who}` : ""}`;
    case "label": return `${t("corrEntryLabel")} ${e.detail.shotType ? t(`shot_${e.detail.shotType}`) : t("unavailable")}${who ? ` · ${who}` : ""}`;
    case "hit": return e.detail.hitFrame != null ? t("corrEntryHit").replace("{hit}", String(e.detail.hitFrame)) : t("unavailable");
    case "mode": return t("corrEntryMode").replace("{mode}", e.detail.mode ? t(MODE_KEY[e.detail.mode] ?? e.detail.mode) : t("unavailable"));
    case "court": return t("corrEntryCourt");
    default: return t("corrEntryOther").replace("{type}", e.detail.type);
  }
}

/** The corrections the backend has saved for this analysis, oldest first, each in words with its frames and times. */
export function LiveCorrectionsList({ entries, state }: { entries: CorrectionEntry[]; state: "loading" | "error" | "ready" }) {
  const { lang, match } = useRoom();
  const t = (k: string) => tr(lang, k);
  if (state === "loading") return <div className={s.skeleton} style={{ height: 48 }} aria-label={t("loading")} />;
  if (state === "error") return <p className={x.err}><XCircle size={14} aria-hidden /> {t("corrListError")}</p>;
  if (entries.length === 0) return <p className={x.muted}>{t("corrListEmpty")}</p>;
  const ev = (f: number) => ({ frame: f, timeSec: f / match.fps });
  return (
    <ol className={x.saved}>
      {describeAll(entries).map((e) => (
        <li key={e.id}>
          <span className={s.mono}>#{e.order}</span> {entryText(t, e)}{" "}
          {e.frame != null && <Ev e={ev(e.frame)} />}
          {e.last != null && <> – <span className={s.mono}>{formatEvidence(ev(e.last))}</span></>}
          {e.note && <span className={x.muted}> · “{e.note}”</span>}
        </li>
      ))}
    </ol>
  );
}

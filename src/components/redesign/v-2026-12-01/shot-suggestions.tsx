"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { buildShotLabel, parseMatchContacts } from "../../../lib/redesign/live/contacts";
import { loadMatchDocument, saveCorrection } from "../../../lib/redesign/live/corrections-client";
import { SAVE_ERROR_KEY } from "../../../lib/redesign/live/corrections";
import { loadLiveAnalysis } from "../../../lib/redesign/live/load";
import { useShotSuggestions } from "../../../lib/redesign/live/shots/use-shot-suggestions";
import ShotSuggestion from "../../../lib/redesign/live/shots/suggestion-view";
import EvaluationView from "../../../lib/redesign/live/shots/evaluation-view";
import { shotClassName, shotText } from "../../../lib/redesign/live/shots/copy";
import type { ShotClass } from "../../../lib/redesign/live/shots/rules";
import { formatEvidence } from "../../../lib/redesign/format";
import { useRoom } from "./store";
import { tr } from "./copy";
import s from "./cutting-room.module.css";
import x from "./review.module.css";

/**
 * AI shot suggestions for the contact candidates of the open analysis (rules, or the model learned from the person's own
 * labels). Accepting one saves a shot_label correction through the backend's endpoint, exactly as the studio does.
 */
export default function ShotSuggestions() {
  const { lang, live, refreshLive } = useRoom();
  const t = (k: string) => tr(lang, k);
  const jobId = live?.jobId ?? null;
  const [doc, setDoc] = useState<{ key: string; raw: unknown } | null>(null);
  const [rev, setRev] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const key = jobId ? `${jobId}:${rev}` : "";

  useEffect(() => {
    if (!jobId) return;
    const ctrl = new AbortController();
    loadMatchDocument(jobId, ctrl.signal).then((raw) => setDoc({ key: `${jobId}:${rev}`, raw }), () => { if (!ctrl.signal.aborted) setDoc({ key: `${jobId}:${rev}`, raw: null }); });
    return () => ctrl.abort();
  }, [jobId, rev]);

  const raw = doc?.key === key ? doc.raw : null;
  const data = useMemo(() => parseMatchContacts(raw), [raw]);
  const suggestions = useShotSuggestions(jobId, raw, key);
  if (!live) return null;
  const rows = (data?.rows ?? []).filter((r) => r.status !== "rejected");
  const current = rows.find((r) => r.id === picked) ?? rows[0] ?? null;

  const accept = async (type: ShotClass) => {
    if (!data || !current || busy) return;
    setNotice(null);
    const built = buildShotLabel({ frame: current.frame, shotType: type, player: current.player && data.players.includes(current.player) ? current.player : null }, live.info.frameCount, data.players, data.types);
    if (!built.ok) { setNotice({ ok: false, text: t("corrErrFailed") }); return; }
    setBusy(true);
    const r = await saveCorrection(live.jobId, built.payload);
    if (r.ok) {
      const reloaded = await loadLiveAnalysis(live.jobId, live.name).catch(() => null);
      if (reloaded?.ok) refreshLive(reloaded.source, reloaded.match);
      setRev((n) => n + 1);
    }
    setBusy(false);
    setNotice(r.ok ? { ok: true, text: `${shotText(lang, "shotAccepted")}: ${shotClassName(lang, type)} · f${current.frame}` }
      : { ok: false, text: `${t(SAVE_ERROR_KEY[r.code] ?? "corrErrFailed")}${r.message ? ` (${r.code}: ${r.message})` : ""}` });
  };

  return (
    <div>
      {!data && raw == null && <p className={s.note}>{shotText(lang, "shotLoading")}</p>}
      {data && rows.length === 0 && <p className={s.note}>{shotText(lang, "shotUnavailable")}</p>}
      {rows.length > 0 && (
        <div className={x.shotGrid}>
          <ol className={x.shotList} aria-label={shotText(lang, "shotHeading")}>
            {rows.map((r) => {
              const g = suggestions.kind === "ready" ? suggestions.suggestionFor(r.id) : null;
              const person = r.shot?.source === "manual" ? r.shot.type : null;
              return (
                <li key={r.id}>
                  <button type="button" className={s.btn} aria-current={current?.id === r.id ? "true" : undefined} onClick={() => { setNotice(null); setPicked(r.id); }}>
                    <span className={s.mono}>{formatEvidence({ frame: r.frame, timeSec: r.timeSec })}</span>{" "}
                    {person ? shotClassName(lang, person) : g?.label ? `${shotText(lang, "shotAiShort")}: ${shotClassName(lang, g.label)}` : "—"}
                  </button>
                </li>
              );
            })}
          </ol>
          {current && (
            <div>
              <ShotSuggestion state={suggestions} contactId={current.id} lang={lang} personLabel={current.shot?.source === "manual" ? current.shot.type : null}
                onAccept={(l) => void accept(l)} disabled={busy || !current.shot} classes={{ box: x.shotBox, chip: s.tag, text: s.note, button: `${s.btn} ${s.btnPrimary}`, list: x.shotWhy, mono: s.mono }} />
              <div role="status" aria-live="polite">
                {busy && <p className={s.note}>{t("corrSaving")}</p>}
                {notice && <p className={notice.ok ? s.note : x.err}>{notice.ok ? <CheckCircle2 size={14} aria-hidden /> : <XCircle size={14} aria-hidden />} {notice.text}</p>}
              </div>
            </div>
          )}
        </div>
      )}
      <EvaluationView state={suggestions} lang={lang} classes={{ box: x.shotBox, text: s.note, table: x.evalTable, mono: s.mono }} />
    </div>
  );
}

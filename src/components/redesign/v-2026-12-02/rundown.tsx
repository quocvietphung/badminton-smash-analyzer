"use client";

import { useShallow } from "zustand/react/shallow";
import { useMemo } from "react";
import { Play } from "lucide-react";
import { rallyAt, rundown } from "./feed-logic";
import { usesMatchChapters, useCourtside, watchMatchOf } from "./store";
import { tr } from "./copy";
import { EvidenceLink } from "./parts";
import w from "./watch.module.css";

/**
 * The rundown: one row per rally candidate, like a broadcast running order, with its start, length, shuttle detection
 * share and the identity events inside it. "Play" starts at the rally and, by default, stops at its end.
 */
export default function Rundown() {
  const { lang, match, live, setFrame, setPlaying } = useCourtside(useShallow((x) => ({ lang: x.lang, match: watchMatchOf(x), live: x.live, setFrame: x.setFrame, setPlaying: x.setPlaying })));
  const t = (k: string) => tr(lang, k);
  const rows = useMemo(() => rundown(match), [match]);
  const usesMatch = useCourtside(usesMatchChapters);
  const current = useCourtside((x) => rallyAt(watchMatchOf(x).rallies, x.frame)?.rally.index ?? null);
  if (rows.length === 0) return null;
  const play = (startFrame: number) => {
    setPlaying(false);
    setFrame(startFrame);
    useCourtside.getState().setPlayOnce(true);
    requestAnimationFrame(() => useCourtside.getState().setPlaying(true));
  };
  return (
    <section className={w.rundown} aria-labelledby="cs-rundown-h">
      <h2 id="cs-rundown-h" className={w.kicker}>{t("rundownTitle")}</h2>
      <table className={w.rdTable}>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">{t("rdStart")}</th>
            <th scope="col">{t("rdLength")}</th>
            <th scope="col">{t("rdShuttle")}</th>
            <th scope="col">{t("rdEvents")}</th>
            <th scope="col"><span className={w.visuallyHidden}>{t("rdPlay")}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.rally.index} aria-current={current === r.rally.index ? "true" : undefined}>
              <th scope="row">{r.ordinal}{r.rally.origin === "person" && <span className={w.personMark} title={t("setByPerson")}> · {t("setByPersonShort")}</span>}</th>
              <td data-label={t("rdStart")}><EvidenceLink e={r.rally.start} /></td>
              <td data-label={t("rdLength")} className={w.num}>{r.seconds.toFixed(1)} s · {r.frames} f</td>
              <td data-label={t("rdShuttle")} className={w.num}>
                {r.shuttleShare == null ? t("unavailable") : <>
                  <span className={w.share} aria-hidden><span style={{ width: `${Math.round(r.shuttleShare * 100)}%` }} /></span>
                  {Math.round(r.shuttleShare * 100)}%
                </>}
              </td>
              <td data-label={t("rdEvents")} className={w.num}>{r.events}{r.toReview > 0 && <> · <span className={w.reviewCount}>{r.toReview} {t("rdToReview")}</span></>}</td>
              <td>
                <button type="button" className={w.toolBtn} disabled={!live} onClick={() => play(r.rally.start.frame)} aria-label={`${t("rdPlay")} ${t("rally")} ${r.ordinal}`}>
                  <Play size={14} aria-hidden /> {t("rdPlay")}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className={w.fine}>{t(usesMatch ? "rundownNoteMatch" : "rundownNote")}</p>
    </section>
  );
}

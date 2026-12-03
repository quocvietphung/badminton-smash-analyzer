"use client";
// Earlier runs of one video, for any design version: their number always; the list only where the saved list
// attributes them to the video without guessing (a sample, by its sample id). Styling comes from the version.
import { useState } from "react";
import type { Lang } from "../format";
import { earlierRuns, type AnalysisRef, type LiveSession } from "./sessions";
import { sessText } from "./sessions-copy";

const LOCALE: Record<Lang, string> = { en: "en-GB", vi: "vi-VN", de: "de-DE" };

export interface EarlierClasses { wrap?: string; muted?: string; list?: string; button?: string; mono?: string }

export default function EarlierRuns({ session, refs, lang, onOpen, busy, classes = {} }: {
  session: LiveSession; refs: AnalysisRef[] | null; lang: Lang; busy: boolean; classes?: EarlierClasses;
  onOpen: (jobId: string, name: string) => void;
}) {
  const [shown, setShown] = useState(false);
  const e = earlierRuns(session, refs);
  if (e.kind === "none") return null;
  const count = e.kind === "listed" ? e.runs.length : e.count;
  const when = (sec: number | null) => (sec ? new Date(sec * 1000).toLocaleString(LOCALE[lang], { dateStyle: "medium", timeStyle: "short" }) : "—");
  return (
    <div className={classes.wrap}>
      <p className={classes.muted} style={{ margin: 0 }}>{sessText(lang, "sessEarlierCount", { n: count })}</p>
      {e.kind === "listed" ? (
        <>
          <button type="button" className={classes.button} aria-expanded={shown} onClick={() => setShown((v) => !v)}>{sessText(lang, shown ? "sessHide" : "sessShow")}</button>
          {shown && (
            <ul className={classes.list} aria-label={sessText(lang, "sessEarlierHeading")} style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {e.runs.map((r) => (
                <li key={r.jobId} style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", alignItems: "center" }}>
                  <span className={classes.mono}>{r.jobId.slice(0, 8)}</span> <span>{when(r.createdAt)}</span> <span>{r.status}</span>
                  {r.status === "completed" && <button type="button" className={classes.button} disabled={busy} onClick={() => onOpen(r.jobId, r.name)}>{sessText(lang, "sessEarlierOpen")}</button>}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : <p className={classes.muted} style={{ margin: 0 }}>{sessText(lang, session.sampleId ? "sessEarlierMismatch" : "sessEarlierNote")}</p>}
    </div>
  );
}

export type { AnalysisRef };

"use client";
// The question asked before a video that already has an analysis is run again: open the analysis of this video, or
// run it again. A queued or running video offers to follow the run instead (the backend refuses a second run with
// analysis_running). Styling comes from the version; the words are shared.
import type { Lang } from "../format";
import { startOffer, type LiveSession } from "./sessions";
import { sessText } from "./sessions-copy";

export interface OfferClasses { box?: string; title?: string; text?: string; row?: string; primary?: string; button?: string }

export default function StartOfferCard({ session, lang, busy, onOpen, onRerun, onFollow, onCancel, classes = {} }: {
  session: LiveSession; lang: Lang; busy: boolean; classes?: OfferClasses;
  onOpen: (jobId: string, name: string) => void; onRerun: () => void; onFollow: (jobId: string) => void; onCancel: () => void;
}) {
  const offer = startOffer(session);
  if (offer.kind === "run") return null;
  const name = session.name;
  const a = session.active;
  const r = session.running;
  const title = offer.kind === "running" ? "offerRunningTitle" : offer.kind === "run_again" ? "offerNoActiveTitle" : "offerTitle";
  return (
    <div className={classes.box} role="group" aria-labelledby="start-offer-h" data-offer={offer.kind}>
      <p id="start-offer-h" className={classes.title} style={{ margin: 0, fontWeight: 600 }}>{sessText(lang, title)}</p>
      <p className={classes.text} style={{ margin: 0 }}>
        {offer.kind === "running" && r
          ? sessText(lang, "offerRunningBody", { name, status: sessText(lang, r.status === "running" ? "statusRunning" : "statusQueued") })
          : offer.kind === "run_again" ? sessText(lang, "offerNoActiveBody", { name })
          : sessText(lang, "offerBody", { name })}
        {" "}{sessText(lang, "sessRuns", { n: session.analysesTotal })}
      </p>
      <div className={classes.row} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {offer.kind === "open_or_rerun" && a && <button type="button" className={classes.primary} disabled={busy} onClick={() => onOpen(a.jobId, a.name)}>{sessText(lang, "offerOpen")}</button>}
        {offer.kind === "running" && r && <button type="button" className={classes.primary} onClick={() => onFollow(r.jobId)}>{sessText(lang, "offerFollow")}</button>}
        {offer.kind !== "running" && <button type="button" className={classes.button} disabled={busy} onClick={onRerun}>{sessText(lang, "offerRerun")}</button>}
        <button type="button" className={classes.button} onClick={onCancel}>{sessText(lang, "offerCancel")}</button>
      </div>
      {offer.kind === "open_or_rerun" && <p className={classes.text} style={{ margin: 0 }}>{sessText(lang, "offerRerunNote")}</p>}
    </div>
  );
}

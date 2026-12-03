"use client";

import { useShallow } from "zustand/react/shallow";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Printer } from "lucide-react";
import { parseMatchContacts } from "../../../lib/redesign/live/contacts";
import { formatClock, formatEvidence } from "../../../lib/redesign/format";
import { buildSheet } from "./sheet-logic";
import { usesMatchChapters, useCourtside, watchMatchOf } from "./store";
import { useMatchDoc } from "./use-match-doc";
import { tr } from "./copy";
import x from "./screens.module.css";

/**
 * The match sheet: a printable summary of the analysis on screen (rallies with the chapter source Watch uses, contact
 * candidates and a person's decisions, identity events to review), each row with frame and time. "Print or save as
 * PDF" uses the browser's own print dialog; nothing is uploaded. The print stylesheet shows only this sheet.
 */
export default function MatchSheet() {
  const { lang, live, match, fromMatch } = useCourtside(useShallow((s) => ({ lang: s.lang, live: s.live, match: watchMatchOf(s), fromMatch: usesMatchChapters(s) })));
  const t = (k: string) => tr(lang, k);
  const { doc } = useMatchDoc(live?.jobId ?? null);
  const contacts = useMemo(() => (doc.raw ? parseMatchContacts(doc.raw)?.rows ?? null : null), [doc.raw]);
  const sheet = useMemo(() => buildSheet(match, contacts), [match, contacts]);
  if (!live) return null;
  const ev = (frame: number, timeSec: number) => formatEvidence({ frame, timeSec });
  const pct = (v: number | null) => (v == null ? t("unavailable") : `${Math.round(v * 100)}%`);
  const who = (p: string | null) => (p ? t(`p${p.slice(1)}`) : t("ctNoPlayer"));
  const status = (c: { status: string; manual: boolean }) =>
    t(c.status === "candidate" ? "ctStatusCandidate" : c.status === "rejected" ? "ctStatusRejected" : c.manual ? "ctStatusAdded" : "ctStatusConfirmed");
  const label = (c: { label: string | null; labelSource: string }) =>
    c.label == null ? t("ctLabelNone") : `${t(`shot_${c.label}`)} · ${t(c.labelSource === "manual" ? "ctLabelPerson" : "ctLabelEstimate")}`;

  const L = live; // narrowed for the closure below
  const body = (kind: "screen" | "print") => {
    return (
      <article className={kind === "print" ? x.sheetPrint : x.sheet} aria-label={kind === "screen" ? t("sheetTitle") : undefined} aria-hidden={kind === "print" ? true : undefined}>
        <header className={x.sheetHead}>
          <h3>{L.name}</h3>
          <p className={x.mono}>{L.jobId}</p>
          <p>{t("sheetMeta").replace("{frames}", String(sheet.frameCount)).replace("{fps}", String(Math.round(sheet.fps * 100) / 100)).replace("{dur}", formatClock(sheet.durationSec))}</p>
          <p>{L.credit ? `${t("licence")}: ${L.credit.licence} · ${t("attribution")}: ${L.credit.attribution}` : t("ownUpload")}</p>
        </header>

        <h4>{t("sheetRallies")} <span className={x.muted}>({t(fromMatch ? "chapterMatch" : "chapterPipeline")})</span></h4>
        {sheet.rallies.length === 0 ? <p>{t("sheetNoRallies")}</p> : (
          <table className={x.sheetTable}>
            <thead><tr><th scope="col">#</th><th scope="col">{t("rdStart")}</th><th scope="col">{t("sheetEnd")}</th><th scope="col">{t("rdLength")}</th><th scope="col">{t("sheetSetBy")}</th><th scope="col">{t("rdShuttle")}</th></tr></thead>
            <tbody>
              {sheet.rallies.map((r) => (
                <tr key={r.ordinal}>
                  <th scope="row">{r.ordinal}</th>
                  <td className={x.mono}>{ev(r.startFrame, r.startSec)}</td>
                  <td className={x.mono}>{ev(r.endFrame, r.endSec)}</td>
                  <td className={x.mono}>{r.lengthSec.toFixed(1)} s</td>
                  <td>{t(r.setBy === "person" ? "setByPerson" : "sheetAutomatic")}</td>
                  <td className={x.mono}>{pct(r.shuttleShare)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h4>{t("sheetContacts")}</h4>
        {sheet.contacts == null ? <p>{t("sheetContactsUnavailable")}</p> : sheet.contacts.length === 0 ? <p>{t("ctEmpty")}</p> : (
          <table className={x.sheetTable}>
            <thead><tr><th scope="col">{t("sheetFrame")}</th><th scope="col">{t("ctPlayer")}</th><th scope="col">{t("sheetStatus")}</th><th scope="col">{t("ctShotType")}</th><th scope="col">{t("ctHitTitle")}</th></tr></thead>
            <tbody>
              {sheet.contacts.map((c) => (
                <tr key={c.frame}>
                  <th scope="row" className={x.mono}>{ev(c.frame, c.timeSec)}</th>
                  <td>{who(c.player)}</td>
                  <td>{status(c)}</td>
                  <td>{label(c)}</td>
                  <td className={x.mono}>{c.hitFrame == null ? t("ctHitNone") : `f${c.hitFrame}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h4>{t("sheetReview")}</h4>
        {sheet.toReview.length === 0 ? <p>{t("sheetNoReview")}</p> : (
          <table className={x.sheetTable}>
            <thead><tr><th scope="col">{t("sheetFrame")}</th><th scope="col">{t("ctPlayer")}</th><th scope="col">{t("sheetKind")}</th></tr></thead>
            <tbody>
              {sheet.toReview.map((e) => (
                <tr key={`${e.frame}-${e.player}-${e.kind}`}>
                  <th scope="row" className={x.mono}>{ev(e.frame, e.timeSec)}</th>
                  <td>{who(e.player)}</td>
                  <td>{t(`kind_${e.kind}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <footer className={x.sheetFoot}>{t("sheetFooter")}</footer>
      </article>
    );
  };

  return (
    <section className={x.panel} aria-labelledby="cs-sheet-h">
      <div className={x.panelHead}>
        <h2 id="cs-sheet-h" className={x.panelTitle}>{t("sheetTitle")}</h2>
        <button type="button" className={x.fileLink} onClick={() => window.print()}><Printer size={14} aria-hidden /> {t("sheetPrint")}</button>
      </div>
      <p className={x.muted}>{t("sheetLead")}</p>
      <PrintCopy>{body("print")}</PrintCopy>
      {body("screen")}
    </section>
  );
}

/**
 * A copy of the sheet at the end of <body>, hidden on screen. In print it is the only thing on the page: the page's
 * own layout (sticky bars, dark theme, positioned columns) cannot shift or darken it.
 */
function PrintCopy({ children }: { children: ReactNode }) {
  // Created once on the client (the sheet renders only with an open analysis, never on the server), attached while
  // the sheet is mounted.
  const [host] = useState<HTMLElement | null>(() => {
    if (typeof document === "undefined") return null;
    const el = document.createElement("div");
    el.className = x.printHost;
    return el;
  });
  useEffect(() => {
    if (!host) return;
    document.body.appendChild(host);
    return () => { host.remove(); };
  }, [host]);
  return host ? createPortal(children, host) : null;
}

"use client";

import type { ReactNode } from "react";
import type { Evidence, PlayerId } from "../../../lib/redesign/mock/types";
import { formatEvidence } from "../../../lib/redesign/format";
import { useRoom } from "./store";
import { tr } from "./copy";
import { PLAYER_KEY } from "./players";
import s from "./cutting-room.module.css";

/** A panel: small-caps header strip, optional status chip, then the body. */
export function Panel({ title, chip, chipWarn, children, className, id }: { title: string; chip?: string; chipWarn?: boolean; children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={`${s.panel} ${className ?? ""}`} aria-labelledby={id}>
      <header className={s.panelHead}>
        <h2 className={s.panelTitle} id={id}>{title}</h2>
        {chip && <span className={`${s.chip} ${chipWarn ? s.chipWarn : ""}`}>{chip}</span>}
      </header>
      <div className={s.panelBody}>{children}</div>
    </section>
  );
}

/** Evidence link: moves the shared playhead and opens the workbench. */
export function Ev({ e }: { e: Evidence }) {
  const { setFrame, setScreen } = useRoom();
  return (
    <button className={s.evLink} onClick={() => { setFrame(e.frame); setScreen("workbench"); }} title={formatEvidence(e)}>
      {formatEvidence(e)}
    </button>
  );
}

/** Player 1 is an amber diamond, Player 2 a cyan circle: shape and name, never colour alone. */
export function PlayerTag({ id }: { id: PlayerId }) {
  const lang = useRoom((x) => x.lang);
  return (
    <span>
      <span className={s[`shape${id}`]} aria-hidden />
      {tr(lang, PLAYER_KEY[id])}
    </span>
  );
}

export function PageHead({ title, lead }: { title: string; lead?: string }) {
  return (
    <div className={s.pageHead}>
      <h1 className={s.pageTitle}>{title}</h1>
      {lead && <p className={s.lead}>{lead}</p>}
    </div>
  );
}

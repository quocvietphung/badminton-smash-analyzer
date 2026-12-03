"use client";

import type { Evidence, PlayerId } from "../../../lib/redesign/mock/types";
import { formatEvidence } from "../../../lib/redesign/format";
import { useCourtside } from "./store";
import { tr } from "./copy";
import s from "./courtside.module.css";

/** Each player's colour token. The number on the badge is the non-colour cue. */
export const PLAYER_VAR: Record<PlayerId, string> = { P1: "--p1", P2: "--p2", P3: "--p3", P4: "--p4" };

/** A jersey-style badge with the player's number, so identity never relies on colour alone. */
export function PlayerBadge({ player, dim = false, small = false }: { player: PlayerId; dim?: boolean; small?: boolean }) {
  const lang = useCourtside((x) => x.lang);
  return (
    <span
      className={s.badge}
      data-small={small}
      data-dim={dim}
      style={{ background: `var(${PLAYER_VAR[player]})` }}
      title={tr(lang, `p${player.slice(1)}`)}
    >
      <span aria-hidden>{player.slice(1)}</span>
      <span className={s.visuallyHidden}>{tr(lang, `p${player.slice(1)}`)}{dim ? ` (${tr(lang, "notOnScreen")})` : ""}</span>
    </span>
  );
}

/** Time and frame of a value; pressing it moves the playhead there and opens Watch. */
export function EvidenceLink({ e }: { e: Evidence }) {
  const lang = useCourtside((x) => x.lang);
  const go = () => {
    const st = useCourtside.getState();
    st.setPlaying(false);
    st.setFrame(e.frame);
    st.setChannel("watch");
  };
  return (
    <button type="button" className={s.ev} onClick={go} aria-label={`${tr(lang, "seekTo")} ${formatEvidence(e)}`}>
      {formatEvidence(e)}
    </button>
  );
}

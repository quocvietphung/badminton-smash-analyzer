"use client";

import type { PlayerId } from "../../../lib/redesign/mock/types";
import { PLAYER_KEY, PLAYER_SHAPE, PLAYER_VAR } from "./players";
import { useRoom } from "./store";
import { tr } from "./copy";
import { courtPoint } from "./logic";
import s from "./overview.module.css";

/** Doubles court, 6.1 m x 13.4 m, drawn in decimetres. Lines follow the BWF layout. */
export function CourtLines() {
  return (
    <g className={s.courtLines} fill="none" strokeWidth={0.8}>
      <rect x="0" y="0" width="61" height="134" />
      <line x1="4.6" y1="0" x2="4.6" y2="134" />
      <line x1="56.4" y1="0" x2="56.4" y2="134" />
      <line x1="0" y1="67" x2="61" y2="67" strokeWidth={1.6} />
      <line x1="0" y1="47.2" x2="61" y2="47.2" />
      <line x1="0" y1="86.8" x2="61" y2="86.8" />
      <line x1="30.5" y1="0" x2="30.5" y2="47.2" />
      <line x1="30.5" y1="86.8" x2="30.5" y2="134" />
      <line x1="0" y1="7.6" x2="61" y2="7.6" />
      <line x1="0" y1="126.4" x2="61" y2="126.4" />
    </g>
  );
}

export function PlayerGlyph({ id, x, y, r = 3.4 }: { id: PlayerId; x: number; y: number; r?: number }) {
  const fill = PLAYER_VAR[id];
  const shape = PLAYER_SHAPE[id];
  if (shape === "diamond") return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} fill={fill} transform={`rotate(45 ${x} ${y})`} />;
  if (shape === "square") return <rect x={x - r * 0.85} y={y - r * 0.85} width={r * 1.7} height={r * 1.7} fill={fill} />;
  if (shape === "triangle") return <polygon points={`${x},${y - r} ${x + r},${y + r * 0.8} ${x - r},${y + r * 0.8}`} fill={fill} />;
  return <circle cx={x} cy={y} r={r} fill={fill} />;
}

/** Shot positions; each marker is a button that opens the workbench at that shot's frame. */
export default function CourtMap() {
  const { lang, setFrame, setScreen, match } = useRoom();
  return (
    <svg viewBox="-6 -6 73 146" className={s.court} role="group" aria-label={tr(lang, "tileCourt")}>
      <CourtLines />
      {match.shots.map((sh) => {
        const p = courtPoint(sh.at.x, sh.at.y);
        return (
          <g key={sh.id} tabIndex={0} role="button" className={s.shot}
            aria-label={`${tr(lang, PLAYER_KEY[sh.player])} ${sh.id} f${sh.evidence.frame}`}
            onClick={() => { setFrame(sh.evidence.frame); setScreen("workbench"); }}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setFrame(sh.evidence.frame); setScreen("workbench"); } }}>
            <PlayerGlyph id={sh.player} x={p.x} y={p.y} r={2.6} />
            <circle cx={p.x} cy={p.y} r={5} fill="transparent" />
          </g>
        );
      })}
    </svg>
  );
}

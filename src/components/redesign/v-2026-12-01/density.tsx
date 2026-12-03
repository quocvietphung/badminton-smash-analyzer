"use client";

import type { PlayerId } from "../../../lib/redesign/mock/types";
import { useRoom } from "./store";
import { tr } from "./copy";
import { densityGrid, densityStep, stepRanges } from "./logic";
import { CourtLines } from "./court";
import { PLAYER_KEY, PLAYER_VAR } from "./players";
import s from "./overview.module.css";

const COLS = 6;
const ROWS = 10;
const OPACITY = [0, 0.22, 0.44, 0.7, 1];

/** Binned grid (2D histogram), four steps. The legend states the counts, so colour is never the only cue. */
export default function Density({ player }: { player: PlayerId }) {
  const lang = useRoom((x) => x.lang);
  const match = useRoom((x) => x.match);
  const g = densityGrid(match, player, COLS, ROWS);
  const ranges = stepRanges(g.max);
  const fill = PLAYER_VAR[player];
  return (
    <figure className={s.densityFig}>
      <svg viewBox="-3 -3 67 140" className={s.densityCourt} role="img"
        aria-label={`${tr(lang, PLAYER_KEY[player])}: ${tr(lang, "tileDensity")}`}>
        {g.cells.map((c, i) => {
          const step = densityStep(c, g.max);
          return step === 0 ? null : (
            <rect key={i} x={(i % COLS) * (61 / COLS)} y={Math.floor(i / COLS) * (134 / ROWS)} width={61 / COLS} height={134 / ROWS}
              fill={fill} opacity={OPACITY[step]}><title>{c}</title></rect>
          );
        })}
        <CourtLines />
      </svg>
      <figcaption>
        <span className={s.densityName}>{tr(lang, PLAYER_KEY[player])}</span>
        <ol className={s.legend}>
          {ranges.map((r) => (
            <li key={r.step}><span className={s.swatch} style={{ background: fill, opacity: OPACITY[r.step] }} aria-hidden />{r.from}–{r.to}</li>
          ))}
        </ol>
      </figcaption>
    </figure>
  );
}

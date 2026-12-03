import type { Plate as PlateData } from "../../../lib/redesign/live/shots/plates";
import { platePolyline } from "../../../lib/redesign/live/shots/plates";
import s from "./atlas.module.css";

const SIZE = 120;

/** One shuttle-path plate: before the contact dashed, after it solid, the contact a ring at the centre. Image space. */
export default function Plate({ plate, extent, noPath, size = SIZE }: { plate: PlateData | null; extent: number | null; noPath: string; size?: number }) {
  if (!plate || extent == null) return <span className={s.plateSvg} style={{ width: "100%", aspectRatio: "1" }}><span className={s.noPath}>{noPath}</span></span>;
  const c = size / 2;
  return (
    <svg className={s.plateSvg} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <line x1={c} y1="0" x2={c} y2={size} className={s.grid} />
      <line x1="0" y1={c} x2={size} y2={c} className={s.grid} />
      <polyline points={platePolyline(plate.before, extent, size)} className={s.lineBefore} fill="none" />
      <polyline points={platePolyline(plate.after, extent, size)} className={s.lineAfter} fill="none" />
      {plate.after.length > 0 && platePolyline(plate.after.slice(-1), extent, size).split(",").length === 2 && (
        <circle cx={platePolyline(plate.after.slice(-1), extent, size).split(",")[0]} cy={platePolyline(plate.after.slice(-1), extent, size).split(",")[1]} r="2.5" className={s.endDot} />
      )}
      <circle cx={c} cy={c} r="5" className={s.contactRing} />
    </svg>
  );
}

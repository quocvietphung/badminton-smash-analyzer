// Each player's last court-plane detection at or before a frame, for any design version. Pure.
import type { Detection, MockMatch, PlayerId } from "../mock/types.ts";

export const rosterOfMatch = (m: Pick<MockMatch, "roster">): PlayerId[] => m.roster ?? ["P1", "P2"];

/** Null for a player with no detection yet; nothing is carried back from a later frame. */
export function lastPositions(m: Pick<MockMatch, "roster" | "detections">, frame: number): { player: PlayerId; d: Detection | null }[] {
  return rosterOfMatch(m).map((player) => {
    let best: Detection | null = null;
    for (const d of m.detections) if (d.player === player && d.frame <= frame && (!best || d.frame >= best.frame)) best = d;
    return { player, d: best };
  });
}

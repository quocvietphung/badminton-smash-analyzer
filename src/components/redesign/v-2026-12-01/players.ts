import type { PlayerId } from "../../../lib/redesign/mock/types.ts";

/**
 * How each logical identity is drawn. Colour is never the only cue: every player also has its own shape (diamond,
 * circle, square, triangle) and its own line dash, so the four stay apart in greyscale and for colour-blind readers.
 */
export const PLAYER_VAR: Record<PlayerId, string> = { P1: "var(--p1)", P2: "var(--p2)", P3: "var(--p3)", P4: "var(--p4)" };
export const PLAYER_KEY: Record<PlayerId, string> = { P1: "p1", P2: "p2", P3: "p3", P4: "p4" };
export const PLAYER_DASH: Record<PlayerId, number[] | undefined> = { P1: undefined, P2: [6, 4], P3: [2, 3], P4: [10, 3, 2, 3] };
export const PLAYER_SHAPE: Record<PlayerId, "diamond" | "circle" | "square" | "triangle"> = { P1: "diamond", P2: "circle", P3: "square", P4: "triangle" };

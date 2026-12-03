import type { IdentityEvent, PlayerId } from "../../../lib/redesign/mock/types.ts";

export type CorrectionAction = "confirm" | "swap" | "keep_uncertain";
/** One manual correction. Stored in its own list; the raw identity events are never edited. */
export interface Correction { seq: number; eventId: string; action: CorrectionAction; frame: number; timeSec: number }
export type DerivedStatus = "uncertain" | "confirmed" | "swapped" | "resolved_manual" | "kept_uncertain" | "logged";
export interface DerivedEvent { event: IdentityEvent; player: PlayerId; status: DerivedStatus; correction: Correction | null }

/** Kinds that record what the analysis did (a start, a loss, a return). They are logged, not open items. */
const LOGGED_KINDS: ReadonlySet<IdentityEvent["kind"]> = new Set(["initialised", "lost", "recovered", "other"]);

/** The mock's in-tab swap: Player 1 and 2 trade places, and in doubles Player 3 and 4. */
const SWAP: Record<PlayerId, PlayerId> = { P1: "P2", P2: "P1", P3: "P4", P4: "P3" };
export const otherPlayer = (p: PlayerId): PlayerId => SWAP[p];

/** The latest correction for an event wins; undo removes it and the earlier state returns. */
export function latestCorrection(corrections: Correction[], eventId: string): Correction | null {
  let found: Correction | null = null;
  for (const c of corrections) if (c.eventId === eventId && (!found || c.seq > found.seq)) found = c;
  return found;
}

export function applyCorrections(events: readonly IdentityEvent[], corrections: Correction[]): DerivedEvent[] {
  return events.map((event) => {
    const correction = latestCorrection(corrections, event.id);
    if (!correction) {
      const status: DerivedStatus = event.kind === "resolved_manual" ? "resolved_manual" : LOGGED_KINDS.has(event.kind) ? "logged" : "uncertain";
      return { event, player: event.player, status, correction: null };
    }
    if (correction.action === "swap") return { event, player: otherPlayer(event.player), status: "swapped", correction };
    if (correction.action === "confirm") return { event, player: event.player, status: "confirmed", correction };
    return { event, player: event.player, status: "kept_uncertain", correction };
  });
}

export function openCount(derived: DerivedEvent[]): number {
  return derived.filter((d) => d.status === "uncertain" || d.status === "kept_uncertain").length;
}

/** Serialises corrections as the separate file the product keeps next to the raw output. */
export function serializeCorrections(corrections: Correction[]): string {
  const sorted = [...corrections].sort((a, b) => a.seq - b.seq);
  return JSON.stringify({ schema: "smashlab.corrections.mock/1", note: "Mock file. Raw AI output is not modified.", corrections: sorted }, null, 2);
}

export function nextSeq(corrections: Correction[]): number {
  return corrections.reduce((m, c) => Math.max(m, c.seq), 0) + 1;
}

/** Removes the newest correction (undo). Returns the same array when there is nothing to undo. */
export function undoLast(corrections: Correction[]): Correction[] {
  if (corrections.length === 0) return corrections;
  const top = corrections.reduce((a, c) => (c.seq > a.seq ? c : a));
  return corrections.filter((c) => c !== top);
}

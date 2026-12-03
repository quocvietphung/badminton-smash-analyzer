// Keys of the contact-candidate panel in Review, scoped to the panel (focus inside it), as annotation tools document
// a keymap per task (Label Studio's keymap.json, Apache-2.0, idea only). Pure, so the mapping is tested.

export type ContactKeyAction =
  | { kind: "confirm" } | { kind: "reject" } | { kind: "next" } | { kind: "hit" }
  | { kind: "step"; delta: number } | { kind: "player"; player: "P1" | "P2" | "P3" | "P4" }
  /** Shift + a letter chooses a shot label (not saved yet); L saves the chosen label. */
  | { kind: "shot"; type: string } | { kind: "label" }
  /** A key the panel takes but does nothing with (3 or 4 in singles), so it never switches the channel. */
  | { kind: "ignore" };

/**
 * Shift + letter chooses a shot label, one letter per backend type (SHOT_TYPES in backend/app/analytics/match.py).
 * Shift keeps them apart from the decision keys (C confirms, Shift + C chooses Clear). Label Studio gives each label a
 * hotkey in the same way (Apache-2.0, idea only).
 */
export const SHOT_KEYS: Readonly<Record<string, string>> = { s: "smash", c: "clear", d: "drop", r: "drive", n: "net_shot", l: "lift", u: "unknown" };

/** The panel's keys, in the order the keyboard sheet lists them (copy keys for the actions). */
export const CONTACT_KEYS: { keys: string[]; action: string }[] = [
  { keys: ["C"], action: "keyCtConfirm" },
  { keys: ["X"], action: "keyCtReject" },
  { keys: ["N"], action: "keyCtNext" },
  { keys: ["H"], action: "keyCtHit" },
  { keys: [",", "."], action: "keyCtStep" },
  { keys: ["1", "2", "3", "4"], action: "keyCtPlayer" },
  { keys: ["Shift + S", "Shift + C", "Shift + D", "Shift + R", "Shift + N", "Shift + L", "Shift + U"], action: "keyCtShot" },
  { keys: ["L"], action: "keyCtLabel" },
];

/**
 * The action for a key pressed inside the panel, or null to leave the key alone. Players 3 and 4 only in doubles.
 * Modifier keys, and keys typed into a field, are never taken.
 */
export function contactKeyAction(
  e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; shiftKey?: boolean; repeat?: boolean },
  players: readonly string[],
  types: readonly string[] = [],
): ContactKeyAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  // A held key repeats: only stepping may repeat; a decision is saved once per press (corrections cannot be deleted).
  if (e.repeat && e.key !== "," && e.key !== ".") return { kind: "ignore" };
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  // Shift + letter: a shot label the backend lists. A shot key for a type the backend does not list is taken and does
  // nothing (Shift + C must never confirm); any other shifted letter is left to the page (Shift + K still plays).
  if (e.shiftKey && /^[a-z]$/.test(k)) {
    const type = SHOT_KEYS[k];
    if (!type) return null;
    return types.includes(type) ? { kind: "shot", type } : { kind: "ignore" };
  }
  if (k === "l") return { kind: "label" };
  if (k === "c") return { kind: "confirm" };
  if (k === "x") return { kind: "reject" };
  if (k === "n") return { kind: "next" };
  if (k === "h") return { kind: "hit" };
  if (k === ",") return { kind: "step", delta: -1 };
  if (k === ".") return { kind: "step", delta: 1 };
  // 5 (Ask) and higher digits stay in the panel too, so a key meant for the panel never leaves Review.
  if (/^[5-9]$/.test(k)) return { kind: "ignore" };
  if (k === "1" || k === "2" || k === "3" || k === "4") {
    const p = `P${k}` as "P1" | "P2" | "P3" | "P4";
    return players.includes(p) ? { kind: "player", player: p } : { kind: "ignore" };
  }
  return null;
}

export type IdentityKeyAction =
  | { kind: "save" } | { kind: "next" } | { kind: "in" } | { kind: "out" }
  | { kind: "step"; delta: number } | { kind: "player"; player: "P1" | "P2" | "P3" | "P4" } | { kind: "ignore" };

/** The identity form's keys, as the keyboard sheet lists them. */
export const IDENTITY_KEYS: { keys: string[]; action: string }[] = [
  { keys: ["1", "2", "3", "4"], action: "keyIdPlayer" },
  { keys: ["C"], action: "keyIdSave" },
  { keys: ["I", "O"], action: "keyIdInOut" },
  { keys: [",", "."], action: "keyCtStep" },
  { keys: ["N"], action: "keyIdNext" },
];

/** The identity form's action for a key, or null to leave it alone. Same rules as the contact panel. */
export function identityKeyAction(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; repeat?: boolean }, players: readonly string[]): IdentityKeyAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (e.repeat && e.key !== "," && e.key !== ".") return { kind: "ignore" };
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === "c") return { kind: "save" };
  if (k === "n") return { kind: "next" };
  if (k === "i") return { kind: "in" };
  if (k === "o") return { kind: "out" };
  if (k === ",") return { kind: "step", delta: -1 };
  if (k === ".") return { kind: "step", delta: 1 };
  // 5 (Ask) and higher digits stay in the panel too, so a key meant for the panel never leaves Review.
  if (/^[5-9]$/.test(k)) return { kind: "ignore" };
  if (k === "1" || k === "2" || k === "3" || k === "4") {
    const p = `P${k}` as "P1" | "P2" | "P3" | "P4";
    return players.includes(p) ? { kind: "player", player: p } : { kind: "ignore" };
  }
  return null;
}

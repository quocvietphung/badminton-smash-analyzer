export interface Shortcut { keys: string[]; copy: string; group: "global" | "timeline" | "log" }

/** The keys the timeline, the log and the shell actually handle. Kept next to the code that handles them. */
export const SHORTCUTS: Shortcut[] = [
  { keys: ["Ctrl", "K"], copy: "scPalette", group: "global" },
  { keys: ["?"], copy: "scHelp", group: "global" },
  { keys: ["Esc"], copy: "scClose", group: "global" },
  { keys: ["←", "→"], copy: "scFrame", group: "timeline" },
  { keys: ["Shift", "←", "→"], copy: "scFrame10", group: "timeline" },
  { keys: ["PageUp", "PageDown"], copy: "scEvent", group: "timeline" },
  { keys: ["Home", "End"], copy: "scEnds", group: "timeline" },
  { keys: ["Space"], copy: "scPlay", group: "timeline" },
  { keys: ["+", "-"], copy: "scZoom", group: "timeline" },
  { keys: ["Ctrl", "Wheel"], copy: "scWheel", group: "timeline" },
  { keys: ["↑", "↓"], copy: "scRows", group: "log" },
  { keys: ["PageUp", "PageDown"], copy: "scRowsPage", group: "log" },
  { keys: ["Enter"], copy: "scOpen", group: "log" },
];

/** True when a key press should open the help sheet: "?" outside text fields and without Ctrl or Meta. */
export function isHelpKey(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; target: EventTarget | null }): boolean {
  if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey) return false;
  const el = e.target as { tagName?: string; isContentEditable?: boolean } | null;
  const tag = el?.tagName?.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select" || el?.isContentEditable) return false;
  return true;
}

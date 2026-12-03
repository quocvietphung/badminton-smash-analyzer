// Keyboard behaviour of a radio group (WAI-ARIA APG radio pattern): one tab stop on the checked option, arrow keys
// move and select, Home and End go to the first and last option; disabled options are skipped.
import type { KeyboardEvent } from "react";

/** The option index a key moves to, or null when the key is not a radio-group key. Wraps around at the ends. */
export function nextRadioIndex(current: number, key: string, count: number): number | null {
  if (count <= 0) return null;
  if (key === "ArrowRight" || key === "ArrowDown") return (current + 1 + count) % count;
  if (key === "ArrowLeft" || key === "ArrowUp") return (current - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return null;
}

/** onKeyDown for a role="radiogroup" element whose options are buttons with role="radio". */
export function radioKeyDown(e: KeyboardEvent<HTMLElement>): void {
  const options = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')];
  const current = options.findIndex((o) => o === document.activeElement);
  const next = nextRadioIndex(current < 0 ? 0 : current, e.key, options.length);
  if (next == null) return;
  e.preventDefault();
  e.stopPropagation();
  options[next].focus();
  options[next].click();
}

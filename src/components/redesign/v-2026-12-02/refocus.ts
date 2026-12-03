"use client";

/**
 * After a panel remounts (next event, or a rebuild after a save), focus goes back to its chosen radio, so the next key
 * reaches the panel instead of the channel keys. Only when focus was in that panel or fell to the page.
 */
export function refocus(panelId: string) {
  const was = document.activeElement;
  const inPanel = was == null || was === document.body || Boolean(was.closest?.(`#${panelId}`));
  if (!inPanel) return;
  const tryFocus = (left: number) => requestAnimationFrame(() => {
    const el = document.querySelector<HTMLElement>(`#${panelId} [role=radio][aria-checked=true]`) ?? document.querySelector<HTMLElement>(`#${panelId} [role=radio]`);
    const now = document.activeElement;
    if (el && (now == null || now === document.body || !now.closest?.(`#${panelId}`))) el.focus();
    else if (!el && left > 0) tryFocus(left - 1);
  });
  tryFocus(10);
}

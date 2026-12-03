"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useRoom } from "./store";
import { tr } from "./copy";
import { SHORTCUTS, type Shortcut } from "./shortcuts";
import s from "./cutting-room.module.css";
import x from "./shortcuts.module.css";

const GROUPS: { id: Shortcut["group"]; key: string }[] = [
  { id: "global", key: "scGroupGlobal" }, { id: "timeline", key: "scGroupTimeline" }, { id: "log", key: "scGroupLog" },
];

/** Native dialog: the browser traps focus, closes on Escape and restores focus to the opener. */
export default function ShortcutsSheet() {
  const { lang, shortcutsOpen, setShortcutsOpen } = useRoom();
  const ref = useRef<HTMLDialogElement>(null);
  const t = (k: string) => tr(lang, k);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (shortcutsOpen && !d.open) d.showModal();
    if (!shortcutsOpen && d.open) d.close();
  }, [shortcutsOpen]);
  return (
    <dialog ref={ref} className={x.dialog} aria-labelledby="sc-title" onClose={() => setShortcutsOpen(false)}
      onClick={(e) => { if (e.target === e.currentTarget) setShortcutsOpen(false); }}>
      <div className={x.head}>
        <h2 id="sc-title" className={x.title}>{t("shortcutsTitle")}</h2>
        <button className={s.btn} onClick={() => setShortcutsOpen(false)} aria-label={t("shortcutsClose")}><X size={16} aria-hidden /></button>
      </div>
      {GROUPS.map((g) => (
        <section key={g.id} aria-label={t(g.key)}>
          <h3 className={x.group}>{t(g.key)}</h3>
          <dl className={x.list}>
            {SHORTCUTS.filter((sc) => sc.group === g.id).map((sc) => (
              <div key={sc.copy} className={x.item}>
                <dt>{sc.keys.map((k, i) => <kbd key={i} className={x.kbd}>{k}</kbd>)}</dt>
                <dd>{t(sc.copy)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </dialog>
  );
}

"use client";

import { useShallow } from "zustand/react/shallow";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useCourtside } from "./store";
import { tr } from "./copy";
import { CONTACT_KEYS, IDENTITY_KEYS } from "./review-keys";
import s from "./courtside.module.css";

/** Every key Courtside listens to, with its action. Shown in a native <dialog> (focus trap and Escape for free). */
export const KEYS: { keys: string[]; action: string }[] = [
  { keys: ["Space", "K"], action: "keyPlay" },
  { keys: ["←", "→"], action: "keyFrame" },
  { keys: ["Shift + ←", "Shift + →"], action: "keySecond" },
  { keys: ["[", "]"], action: "keyRally" },
  { keys: ["1", "2", "3", "4", "5"], action: "keyChannel" },
  { keys: ["?"], action: "keySheet" },
];

export default function KeysSheet() {
  const { lang, keysOpen, setKeysOpen } = useCourtside(useShallow((x) => ({ lang: x.lang, keysOpen: x.keysOpen, setKeysOpen: x.setKeysOpen })));
  const t = (k: string) => tr(lang, k);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (keysOpen && !d.open) d.showModal();
    if (!keysOpen && d.open) d.close();
  }, [keysOpen]);
  return (
    <dialog ref={ref} className={s.sheet} aria-labelledby="cs-keys-h" onClose={() => setKeysOpen(false)}>
      <div className={s.sheetHead}>
        <h2 id="cs-keys-h">{t("keysTitle")}</h2>
        <button type="button" className={s.btn} onClick={() => setKeysOpen(false)} aria-label={t("close")}><X size={16} aria-hidden /></button>
      </div>
      <table className={s.keysTable}>
        <tbody>
          {KEYS.map((k) => (
            <tr key={k.action}>
              <th scope="row">{k.keys.map((x, i) => <span key={x}>{i > 0 && " "}<kbd>{x}</kbd></span>)}</th>
              <td>{t(k.action)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {([["keysIdentityTitle", IDENTITY_KEYS], ["keysContactTitle", CONTACT_KEYS]] as const).map(([title, list]) => (
        <section key={title}>
          <h3 className={s.sheetSub}>{t(title)}</h3>
          <table className={s.keysTable}>
            <tbody>
              {list.map((k) => (
                <tr key={k.action}>
                  <th scope="row">{k.keys.map((x, i) => <span key={x}>{i > 0 && " "}<kbd>{x}</kbd></span>)}</th>
                  <td>{t(k.action)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
      <p className={s.muted}>{t("keysNote")}</p>
    </dialog>
  );
}

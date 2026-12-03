"use client";

import { useAlmanac, type Theme } from "./store";
import { LANGS } from "../../../lib/redesign/format";
import { tr } from "./copy";
import s from "./shell.module.css";
import p from "./screens.module.css";

export default function SettingsScreen() {
  const { lang, theme, setLang, setTheme } = useAlmanac();
  const t = (k: string) => tr(lang, k);
  const themes: { id: Theme; key: string }[] = [
    { id: "system", key: "themeSystem" }, { id: "light", key: "themeLight" }, { id: "dark", key: "themeDark" },
  ];
  const names = { en: "English", vi: "Tiếng Việt", de: "Deutsch" } as const;
  return (
    <section aria-labelledby="settings-h" className={s.fade}>
      <h1 id="settings-h" className={s.title}>{t("settingsTitle")}</h1>
      <h2 className={s.h2}>{t("settingsLanguage")}</h2>
      <div role="radiogroup" aria-label={t("settingsLanguage")} className={p.segment}>
        {LANGS.map((l) => (
          <button key={l} role="radio" aria-checked={lang === l} className={p.segItem} data-on={lang === l} onClick={() => setLang(l)} lang={l}>
            {lang === l ? "● " : "○ "}{names[l]}
          </button>
        ))}
      </div>
      <h2 className={s.h2}>{t("settingsTheme")}</h2>
      <div role="radiogroup" aria-label={t("settingsTheme")} className={p.segment}>
        {themes.map((th) => (
          <button key={th.id} role="radio" aria-checked={theme === th.id} className={p.segItem} data-on={theme === th.id} onClick={() => setTheme(th.id)}>
            {theme === th.id ? "● " : "○ "}{t(th.key)}
          </button>
        ))}
      </div>
      <p className={s.note}>{t("settingsMotion")}</p>
    </section>
  );
}

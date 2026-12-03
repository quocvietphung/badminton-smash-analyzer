"use client";

import { useEffect, useState } from "react";
import { ToggleGroup } from "radix-ui";
import { LANGS, type Lang } from "../../../lib/redesign/format";
import { useRoom, type Theme } from "./store";
import { tr } from "./copy";
import { PageHead, Panel } from "./parts";
import TokensPanel from "./tokens-panel";
import s from "./cutting-room.module.css";

const THEMES: { id: Theme; key: string }[] = [
  { id: "system", key: "themeSystem" }, { id: "light", key: "themeLight" }, { id: "dark", key: "themeDark" },
];
const LANG_NAME: Record<Lang, string> = { en: "English", vi: "Tiếng Việt", de: "Deutsch" };

/** Live value of prefers-reduced-motion, shown in the panel so the setting is visible, not only promised. */
function useReducedMotion(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const q = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setOn(q.matches);
    sync();
    q.addEventListener("change", sync);
    return () => q.removeEventListener("change", sync);
  }, []);
  return on;
}

export default function SettingsScreen() {
  const { lang, setLang, theme, setTheme } = useRoom();
  const reduced = useReducedMotion();
  const t = (k: string) => tr(lang, k);
  return (
    <>
      <PageHead title={t("settingsTitle")} />
      <div className={s.settingsGrid}>
        <Panel title={t("settingsLanguage")} id="set-lang">
          {/* Radix ToggleGroup: roving tabindex, arrow keys, and an empty value is ignored so one option is always chosen. */}
          <ToggleGroup.Root className={s.seg} type="single" value={lang} aria-labelledby="set-lang"
            onValueChange={(v) => { if (v) setLang(v as Lang); }}>
            {LANGS.map((l) => (
              <ToggleGroup.Item key={l} value={l} className={s.segBtn} lang={l}>{LANG_NAME[l]}</ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
          <p className={s.note}>{t("settingsKeysNote")}</p>
        </Panel>
        <Panel title={t("settingsTheme")} id="set-theme">
          <ToggleGroup.Root className={s.seg} type="single" value={theme} aria-labelledby="set-theme"
            onValueChange={(v) => { if (v) setTheme(v as Theme); }}>
            {THEMES.map(({ id, key }) => (
              <ToggleGroup.Item key={id} value={id} className={s.segBtn}>{t(key)}</ToggleGroup.Item>
            ))}
          </ToggleGroup.Root>
          <p className={s.note}>{t("settingsMotion")}</p>
          <p className={s.note} role="status" data-testid="motion-state">{t(reduced ? "settingsMotionOn" : "settingsMotionOff")}</p>
        </Panel>
        <TokensPanel />
      </div>
    </>
  );
}

"use client";

import { Command } from "cmdk";
import { useEffect } from "react";
import { SCREENS, useRoom } from "./store";
import { tr } from "./copy";
import { NAV_KEY } from "./nav";
import s from "./cutting-room.module.css";

/** Command palette on cmdk (MIT), the primitive Label Studio uses. */
export default function Palette() {
  const { lang, paletteOpen, setPaletteOpen, setScreen, setLang, setTheme } = useRoom();
  useEffect(() => {
    if (!paletteOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPaletteOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen, setPaletteOpen]);
  if (!paletteOpen) return null;
  const t = (k: string) => tr(lang, k);
  return (
    <div className={s.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) setPaletteOpen(false); }}>
      <Command className={s.cmd} label={t("palettePlaceholder")} loop>
        <Command.Input autoFocus className={s.cmdInput} placeholder={t("palettePlaceholder")} aria-label={t("palettePlaceholder")} />
        <Command.List className={s.cmdList}>
          <Command.Empty className={s.cmdEmpty}>{t("paletteEmpty")}</Command.Empty>
          <Command.Group heading={<span className={s.cmdGroup}>{t("paletteGo")}</span>}>
            {SCREENS.map((id) => (
              <Command.Item key={id} className={s.cmdItem} value={t(NAV_KEY[id])} onSelect={() => { setScreen(id); setPaletteOpen(false); }}>
                {t(NAV_KEY[id])}
              </Command.Item>
            ))}
          </Command.Group>
          <Command.Group heading={<span className={s.cmdGroup}>{t("paletteActions")}</span>}>
            {(["en", "vi", "de"] as const).map((l) => (
              <Command.Item key={l} className={s.cmdItem} value={`${t("settingsLanguage")} ${l.toUpperCase()}`} onSelect={() => { setLang(l); setPaletteOpen(false); }}>
                {t("settingsLanguage")}: {l.toUpperCase()}
              </Command.Item>
            ))}
            {(["light", "dark", "system"] as const).map((th) => (
              <Command.Item key={th} className={s.cmdItem} value={`${t("settingsTheme")} ${th}`} onSelect={() => { setTheme(th); setPaletteOpen(false); }}>
                {t("settingsTheme")}: {t(th === "light" ? "themeLight" : th === "dark" ? "themeDark" : "themeSystem")}
              </Command.Item>
            ))}
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}

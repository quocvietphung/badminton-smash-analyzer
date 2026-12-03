"use client";

import { Command } from "cmdk";
import { useEffect } from "react";
import { SCREENS, useAlmanac } from "./store";
import { tr } from "./copy";
import s from "./shell.module.css";

const NAV_KEY: Record<string, string> = {
  analyse: "navAnalyse", report: "navReport", evidence: "navEvidence", errata: "navErrata",
  sessions: "navSessions", coach: "navCoach", settings: "navSettings",
};

/** Command palette built on cmdk (MIT), the same primitive Label Studio uses. */
export default function Palette() {
  const { lang, paletteOpen, setPaletteOpen, setScreen, setLang, setTheme } = useAlmanac();
  const go = (id: (typeof SCREENS)[number]) => { setScreen(id); setPaletteOpen(false); };

  useEffect(() => {
    if (!paletteOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPaletteOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen, setPaletteOpen]);

  if (!paletteOpen) return null;
  return (
    <div className={s.overlay} onMouseDown={(e) => { if (e.target === e.currentTarget) setPaletteOpen(false); }}>
      <Command className={s.cmd} label={tr(lang, "palettePlaceholder")} loop>
        <Command.Input autoFocus className={s.cmdInput} placeholder={tr(lang, "palettePlaceholder")} aria-label={tr(lang, "palettePlaceholder")} />
        <Command.List className={s.cmdList}>
          <Command.Empty className={s.cmdEmpty}>{tr(lang, "paletteEmpty")}</Command.Empty>
          <Command.Group heading={<span className={s.cmdGroup}>{tr(lang, "paletteGo")}</span>}>
            {SCREENS.map((id) => (
              <Command.Item key={id} className={s.cmdItem} value={tr(lang, NAV_KEY[id])} onSelect={() => go(id)}>
                {tr(lang, NAV_KEY[id])}
              </Command.Item>
            ))}
          </Command.Group>
          <Command.Group heading={<span className={s.cmdGroup}>{tr(lang, "paletteActions")}</span>}>
            {(["en", "vi", "de"] as const).map((l) => (
              <Command.Item key={l} className={s.cmdItem} value={`${tr(lang, "settingsLanguage")} ${l.toUpperCase()}`} onSelect={() => { setLang(l); setPaletteOpen(false); }}>
                {tr(lang, "settingsLanguage")}: {l.toUpperCase()}
              </Command.Item>
            ))}
            {(["light", "dark", "system"] as const).map((t) => (
              <Command.Item key={t} className={s.cmdItem} value={`${tr(lang, "settingsTheme")} ${t}`} onSelect={() => { setTheme(t); setPaletteOpen(false); }}>
                {tr(lang, "settingsTheme")}: {tr(lang, t === "light" ? "themeLight" : t === "dark" ? "themeDark" : "themeSystem")}
              </Command.Item>
            ))}
          </Command.Group>
        </Command.List>
      </Command>
    </div>
  );
}

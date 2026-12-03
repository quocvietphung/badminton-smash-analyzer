"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef } from "react";
import { Clapperboard, LayoutDashboard, ListTree, ClipboardCheck, FileDown, Keyboard, Library, MessageSquare, Search, Settings, Upload } from "lucide-react";
import { isScreen, useRoom, type ScreenId } from "./store";
import { tr } from "./copy";
import { NAV_KEY } from "./nav";
import { isHelpKey } from "./shortcuts";
import IngestScreen from "./ingest-screen";
import SettingsScreen from "./settings-screen";
import BootBanner from "./boot-banner";
import RunWatcher, { openPending } from "./run-watcher";
import { bootLive } from "../../../lib/redesign/live/boot";
import { readFrameParam, readJobParam, withFrameParam, withJobParam } from "../../../lib/redesign/live/select";
import s from "./cutting-room.module.css";

const ShortcutsSheet = dynamic(() => import("./shortcuts-sheet"), { ssr: false });
const Palette = dynamic(() => import("./palette"), { ssr: false });
const loading = () => <p className={s.note} role="status">…</p>;
const OverviewScreen = dynamic(() => import("./overview-screen"), { loading });
const WorkbenchScreen = dynamic(() => import("./workbench-screen"), { loading });
const LogScreen = dynamic(() => import("./log-screen"), { loading });
const ReviewScreen = dynamic(() => import("./review-screen"), { loading });
const ExportScreen = dynamic(() => import("./export-screen"), { loading });
const SessionsScreen = dynamic(() => import("./sessions-screen"), { loading });
const CoachScreen = dynamic(() => import("./coach-screen"), { loading });

const NAV: { id: ScreenId; Icon: typeof Upload }[] = [
  { id: "ingest", Icon: Upload },
  { id: "overview", Icon: LayoutDashboard },
  { id: "workbench", Icon: Clapperboard },
  { id: "log", Icon: ListTree },
  { id: "review", Icon: ClipboardCheck },
  { id: "export", Icon: FileDown },
  { id: "sessions", Icon: Library },
  { id: "coach", Icon: MessageSquare },
];

export default function CuttingRoom() {
  const { screen, lang, theme, setScreen, setLang, setTheme, setPaletteOpen, paletteOpen, setShortcutsOpen, live, boot, openLive, setBoot, run } = useRoom();

  // The screen named in the address at load; without one, a real analysis opens in the Workbench.
  const askedScreen = useRef(typeof window === "undefined" ? false : isScreen(window.location.hash.slice(1)));

  // Real by default: open the analysis named by ?job=<id>, else the newest completed one. The mock is the fallback.
  const start = useCallback((signal?: AbortSignal) => {
    setBoot("probing");
    // A frame link (?f=) opens at that frame; read it before opening, which resets the playhead.
    const linkFrame = readFrameParam(window.location.search);
    bootLive(readJobParam(window.location.search), signal).then((r) => {
      if (signal?.aborted) return;
      if (r.kind === "live") {
        openLive(r.source, r.match, r.note);
        if (linkFrame != null && !r.note) useRoom.getState().setFrame(linkFrame);
        if (!askedScreen.current) setScreen("workbench");
      }
      else setBoot(r.kind, r.kind === "empty" ? r.note : null);
    });
  }, [openLive, setBoot, setScreen]);

  useEffect(() => {
    const ctrl = new AbortController();
    start(ctrl.signal);
    return () => ctrl.abort();
  }, [start]);

  // The address follows the playhead while paused (?f=), so a reload or a shared link opens the same frame.
  useEffect(() => useRoom.subscribe((st, prev) => {
    if (st.boot === "probing" || st.playing) return;
    if (st.frame === prev.frame && st.playing === prev.playing && st.live === prev.live) return;
    const next = withFrameParam(window.location.href, st.boot === "live" ? st.frame : null);
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", next);
  }), []);

  // Keep ?job=<id> in the address so a reload or a shared link opens the same analysis.
  useEffect(() => {
    if (boot === "probing") return;
    const next = withJobParam(window.location.href, live?.jobId ?? null);
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", next);
  }, [boot, live]);

  useEffect(() => {
    try {
      const l = localStorage.getItem("cuttingroom.lang");
      if (l === "en" || l === "vi" || l === "de") setLang(l);
      const th = localStorage.getItem("cuttingroom.theme");
      if (th === "light" || th === "dark" || th === "system") setTheme(th);
    } catch { /* storage unavailable */ }
    const fromHash = () => { const h = window.location.hash.slice(1); if (isScreen(h)) setScreen(h); };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [setLang, setTheme, setScreen]);

  useEffect(() => {
    try { localStorage.setItem("cuttingroom.lang", lang); localStorage.setItem("cuttingroom.theme", theme); } catch { /* ignore */ }
    document.documentElement.lang = lang;
  }, [lang, theme]);

  useEffect(() => {
    if (window.location.hash.slice(1) !== screen) window.history.replaceState(null, "", `#${screen}`);
  }, [screen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isHelpKey(e)) { e.preventDefault(); setShortcutsOpen(!useRoom.getState().shortcutsOpen); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPaletteOpen(!useRoom.getState().paletteOpen); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPaletteOpen, setShortcutsOpen]);

  const t = (k: string) => tr(lang, k);
  const flush = screen === "workbench";
  return (
    <div className={s.root} data-theme={theme}>
      <a className={s.skip} href="#cr-main">{t("skip")}</a>
      <BootBanner onRetry={() => start()} />
      <div className={s.frame}>
        <header className={s.top}>
          <span className={s.brand}><span className={s.brandMark} aria-hidden>S</span>{t("brand")}</span>
          <span className={s.crumb}>{t(NAV_KEY[screen])}</span>
          <span className={s.spacer} />
          {run && (
            <button className={s.runChip} data-phase={run.ready ? "ready" : run.view?.phase ?? "queued"} aria-live="polite"
              onClick={() => { if (!(run.ready && openPending(run.jobId))) setScreen("ingest"); }}>
              {run.ready ? t("runChipReady") : run.view?.phase === "failed" ? t("runChipFailed") : t("runChip").replace("{pct}", run.view ? `${Math.round(run.view.progress * 100)}%` : "…")}
            </button>
          )}
          <button className={s.iconBtn} onClick={() => setShortcutsOpen(true)} aria-label={t("shortcutsOpen")} title={`${t("shortcutsOpen")} (?)`}><Keyboard size={16} aria-hidden /></button>
          <button className={s.searchBtn} onClick={() => setPaletteOpen(true)} aria-haspopup="dialog" aria-expanded={paletteOpen}>
            <Search size={14} aria-hidden /><span className={s.searchLabel}>{t("search")}</span><span className={s.kbd} aria-hidden>Ctrl K</span>
          </button>
        </header>
        <nav className={s.rail} aria-label={t("navLabel")}>
          {NAV.map(({ id, Icon }) => (
            <button key={id} className={s.railBtn} aria-current={screen === id ? "page" : undefined} onClick={() => setScreen(id)}>
              <Icon size={18} aria-hidden /><span>{t(NAV_KEY[id])}</span>
            </button>
          ))}
          <span className={s.railSpacer} />
          <button className={s.railBtn} aria-current={screen === "settings" ? "page" : undefined} onClick={() => setScreen("settings")}>
            <Settings size={18} aria-hidden /><span>{t("navSettings")}</span>
          </button>
        </nav>
        <main id="cr-main" className={`${s.main} ${flush ? s.mainFlush : ""}`} tabIndex={-1}>
          {boot === "probing" && screen !== "ingest" && screen !== "settings" ? (
            <div className={s.booting} role="status" aria-live="polite">
              <p className={s.note}>{t("bootProbing")}</p>
              {[0, 1, 2].map((i) => <div key={i} className={s.skeleton} style={{ height: 56 }} />)}
            </div>
          ) : <>
          {screen === "ingest" && <IngestScreen />}
          {screen === "overview" && <OverviewScreen />}
          {screen === "workbench" && <WorkbenchScreen />}
          {screen === "log" && <LogScreen />}
          {screen === "review" && <ReviewScreen />}
          {screen === "export" && <ExportScreen />}
          {screen === "sessions" && <SessionsScreen />}
          {screen === "coach" && <CoachScreen />}
          {screen === "settings" && <SettingsScreen />}
          </>}
          {!flush && <p className={s.note} style={{ marginTop: 32 }}>{t("footnote")}</p>}
        </main>
      </div>
      <RunWatcher />
      <Palette />
      <ShortcutsSheet />
    </div>
  );
}

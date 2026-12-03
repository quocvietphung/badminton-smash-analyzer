"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect } from "react";
import { Activity, FileText, ListChecks, Library, MessageSquare, Play, Search, Settings } from "lucide-react";
import { isScreen, useAlmanac, type ScreenId } from "./store";
import { tr } from "./copy";
import AnalyseScreen from "./analyse-screen";
import SettingsScreen from "./settings-screen";
import { bootLive } from "../../../lib/redesign/live/boot";
import { readFrameParam, readJobParam, withFrameParam, withJobParam } from "../../../lib/redesign/live/select";
import { bootNoteText } from "../v-2026-12-01/boot-copy";
import { useJobPoll } from "../../../lib/redesign/live/use-job-poll";
import { listCorrections } from "../../../lib/redesign/live/corrections-client";

/** Reads corrections.json of the open analysis for Errata and Evidence; again whenever a screen bumps `savedRev`. */
function CorrectionsLoader() {
  const jobId = useAlmanac((x) => x.live?.jobId ?? null);
  const rev = useAlmanac((x) => x.savedRev);
  useEffect(() => {
    if (!jobId) return;
    const ctrl = new AbortController();
    listCorrections(jobId, ctrl.signal)
      .then((entries) => useAlmanac.getState().setSaved({ jobId, rev, state: "ready", entries }))
      .catch(() => { if (!ctrl.signal.aborted) useAlmanac.getState().setSaved({ jobId, rev, state: "error", entries: [] }); });
    return () => ctrl.abort();
  }, [jobId, rev]);
  return null;
}

/** Follows the analysis started on Analyse. Opens the result in Evidence if the reader is still on Analyse. */
function RunFollower() {
  const jobId = useAlmanac((x) => x.run?.jobId ?? null);
  useJobPoll(jobId, {
    onView: (view) => useAlmanac.getState().patchRun({ view, pollError: false }),
    onPollError: () => useAlmanac.getState().patchRun({ pollError: true }),
    onFailed: () => useAlmanac.getState().patchRun({ failed: true }),
    onUnknown: () => useAlmanac.getState().setRun(null),
    onDone: (loaded) => {
      const st = useAlmanac.getState();
      if (!loaded) { st.patchRun({ pollError: true }); return; }
      if (st.screen === "analyse") { st.openLive(loaded.source, loaded.match); st.setScreen("evidence"); st.setRun(null); }
      else st.patchRun({ ready: loaded.source, readyMatch: loaded.match });
    },
  });
  return null;
}
import s from "./shell.module.css";

const Palette = dynamic(() => import("./palette"), { ssr: false });
const loading = () => <p className={s.note} role="status">…</p>;
const ReportScreen = dynamic(() => import("./report-screen"), { loading });
const EvidenceScreen = dynamic(() => import("./evidence-screen"), { loading });
const SessionsScreen = dynamic(() => import("./sessions-screen"), { loading });
const CoachScreen = dynamic(() => import("./coach-screen"), { loading });
const ErrataScreen = dynamic(() => import("./errata-screen"), { loading });

const NAV: { id: ScreenId; key: string; Icon: typeof Play }[] = [
  { id: "analyse", key: "navAnalyse", Icon: Play },
  { id: "report", key: "navReport", Icon: FileText },
  { id: "evidence", key: "navEvidence", Icon: Activity },
  { id: "errata", key: "navErrata", Icon: ListChecks },
  { id: "sessions", key: "navSessions", Icon: Library },
  { id: "coach", key: "navCoach", Icon: MessageSquare },
  { id: "settings", key: "navSettings", Icon: Settings },
];

export default function Almanac() {
  const { screen, lang, theme, setScreen, setLang, setTheme, setPaletteOpen, paletteOpen, boot, bootNote, live, openLive, closeLive, setBoot } = useAlmanac();

  // Real by default: the analysis named by ?job=<id>, else the newest completed one; the mock only as a fallback.
  const start = useCallback((signal?: AbortSignal) => {
    setBoot("probing");
    // A frame link (?f=) opens at that frame; read it before opening, which resets the playhead.
    const linkFrame = readFrameParam(window.location.search);
    bootLive(readJobParam(window.location.search), signal).then((r) => {
      if (signal?.aborted) return;
      if (r.kind === "live") {
        openLive(r.source, r.match, r.note);
        if (linkFrame != null && !r.note) useAlmanac.getState().setFrame(linkFrame);
      }
      else setBoot(r.kind, r.kind === "empty" ? r.note : null);
    });
  }, [openLive, setBoot]);
  useEffect(() => {
    const ctrl = new AbortController();
    start(ctrl.signal);
    return () => ctrl.abort();
  }, [start]);
  // The address follows the playhead while paused (?f=), so a reload or a shared link opens the same frame.
  useEffect(() => useAlmanac.subscribe((st, prev) => {
    if (st.boot === "probing" || st.playing) return;
    if (st.frame === prev.frame && st.playing === prev.playing && st.live === prev.live) return;
    const next = withFrameParam(window.location.href, st.boot === "live" ? st.frame : null);
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", next);
  }), []);
  useEffect(() => {
    if (boot === "probing") return;
    const next = withJobParam(window.location.href, live?.jobId ?? null);
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", next);
  }, [boot, live]);

  // Restore preferences and the screen from the hash. Storage can throw, so every access is guarded.
  useEffect(() => {
    try {
      const l = localStorage.getItem("almanac.lang");
      if (l === "en" || l === "vi" || l === "de") setLang(l);
      const th = localStorage.getItem("almanac.theme");
      if (th === "light" || th === "dark" || th === "system") setTheme(th);
    } catch { /* storage unavailable */ }
    const fromHash = () => { const h = window.location.hash.slice(1); if (isScreen(h)) setScreen(h); };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [setLang, setTheme, setScreen]);

  useEffect(() => {
    try { localStorage.setItem("almanac.lang", lang); localStorage.setItem("almanac.theme", theme); } catch { /* ignore */ }
    document.documentElement.lang = lang;
  }, [lang, theme]);

  useEffect(() => {
    if (window.location.hash.slice(1) !== screen) window.history.replaceState(null, "", `#${screen}`);
  }, [screen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPaletteOpen(!useAlmanac.getState().paletteOpen); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPaletteOpen]);

  const t = (k: string) => tr(lang, k);
  return (
    <div className={s.root} data-theme={theme === "system" ? undefined : theme}>
      <a className={s.skip} href="#almanac-main">{t("skip")}</a>
      {boot === "probing" ? (
        <div className={`${s.banner} ${s.bannerLive}`} role="status">{t("bootProbing")}</div>
      ) : boot === "live" && live ? (
        <div className={`${s.banner} ${s.bannerLive}`} role="note">
          <span>{t("liveBanner")}: {live.name} · {t("unvalidated")}</span>
          {bootNote && <span>{bootNoteText(lang, bootNote)}</span>}
          <button className={s.bannerBtn} onClick={closeLive}>{t("liveBack")}</button>
        </div>
      ) : (
        <div className={`${s.banner} ${s.bannerRow}`} role="note">
          <span>{t("mockBanner")}</span>
          <span>{t(boot === "offline" ? "bootOffline" : boot === "empty" ? "bootEmpty" : "bootChosen")}</span>
          {bootNote && <span>{bootNoteText(lang, bootNote)}</span>}
          <button className={s.bannerBtn} onClick={() => start()}>{t(boot === "offline" ? "bootRetry" : "bootOpenNewest")}</button>
        </div>
      )}
      <header className={s.masthead}>
        <span className={s.brand}>{t("brand")}</span>
        <button className={s.paletteBtn} onClick={() => setPaletteOpen(true)} aria-haspopup="dialog" aria-expanded={paletteOpen}>
          <Search size={14} aria-hidden />{t("paletteHint")}
        </button>
      </header>
      <main id="almanac-main" className={s.main} tabIndex={-1}>
        {screen === "analyse" && <AnalyseScreen />}
        {screen === "report" && <ReportScreen />}
        {screen === "evidence" && <EvidenceScreen />}
        {screen === "errata" && <ErrataScreen />}
        {screen === "sessions" && <SessionsScreen />}
        {screen === "coach" && <CoachScreen />}
        {screen === "settings" && <SettingsScreen />}
        <p className={s.note} style={{ marginTop: 40 }}>{t("footnote")}</p>
      </main>
      <nav className={s.dock} aria-label="SmashLab">
        {NAV.map(({ id, key, Icon }) => (
          <button key={id} className={s.dockItem} aria-current={screen === id ? "page" : undefined} onClick={() => setScreen(id)}>
            <Icon size={18} aria-hidden />
            <span className={s.dockLabel}>{t(key)}</span>
          </button>
        ))}
      </nav>
      <RunFollower />
      <CorrectionsLoader />
      <Palette />
    </div>
  );
}

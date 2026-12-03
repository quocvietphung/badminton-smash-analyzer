"use client";

import { useShallow } from "zustand/react/shallow";
import dynamic from "next/dynamic";
import { useCallback, useEffect } from "react";
import { Clapperboard, Library, MessageCircleQuestion, Moon, PlusCircle, ShieldCheck, Sun, SunMoon } from "lucide-react";
import { bootLive } from "../../../lib/redesign/live/boot";
import { readFrameParam, readJobParam, withFrameParam, withJobParam } from "../../../lib/redesign/live/select";
import { useJobPoll } from "../../../lib/redesign/live/use-job-poll";
import { MatchDocLoader } from "./use-match-doc";
import { LANGS, type Lang } from "../../../lib/redesign/format";
import { adjacentRallyStart } from "./feed-logic";
import { CHANNELS, isChannel, useCourtside, watchMatchOf, type Channel, type Theme } from "./store";
import { bootNote, tr } from "./copy";
import WatchScreen from "./watch-screen";
import KeysSheet from "./keys-sheet";
import s from "./courtside.module.css";

const loading = () => <p className={s.muted} role="status">…</p>;
const LibraryScreen = dynamic(() => import("./library-screen"), { loading });
const RunScreen = dynamic(() => import("./run-screen"), { loading });
const ReviewScreen = dynamic(() => import("./review-screen"), { loading });
const AskScreen = dynamic(() => import("./ask-screen"), { loading });

const ICON: Record<Channel, typeof Library> = { watch: Clapperboard, library: Library, run: PlusCircle, review: ShieldCheck, ask: MessageCircleQuestion };
const THEMES: Theme[] = ["system", "light", "dark"];
const THEME_ICON = { system: SunMoon, light: Sun, dark: Moon } as const;

/** Follows the run started on New run; opens the result on Watch if the reader is still on New run. */
function RunFollower() {
  const jobId = useCourtside((x) => x.run?.jobId ?? null);
  useJobPoll(jobId, {
    onView: (view) => useCourtside.getState().patchRun({ view, pollError: false }),
    onPollError: () => useCourtside.getState().patchRun({ pollError: true }),
    onFailed: () => useCourtside.getState().patchRun({ failed: true }),
    onUnknown: () => useCourtside.getState().setRun(null),
    onDone: (loaded) => {
      const st = useCourtside.getState();
      if (!loaded) { st.patchRun({ pollError: true }); return; }
      if (st.channel === "run") { st.openLive(loaded.source, loaded.match); st.setRun(null); st.setChannel("watch"); }
      else st.patchRun({ ready: loaded.source, readyMatch: loaded.match });
    },
  });
  return null;
}

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

export default function Courtside() {
  const { channel, lang, theme, boot, live, run, setChannel, setLang, setTheme, setBoot, openLive, closeLive } = useCourtside(useShallow((x) => ({ channel: x.channel, lang: x.lang, theme: x.theme, boot: x.boot, live: x.live, run: x.run, setChannel: x.setChannel, setLang: x.setLang, setTheme: x.setTheme, setBoot: x.setBoot, openLive: x.openLive, closeLive: x.closeLive })));
  const note = useCourtside((x) => x.bootNote);
  const t = (k: string) => tr(lang, k);

  // Real by default: ?job=<id>, else the newest completed analysis; the mock only when the backend does not answer.
  const start = useCallback((signal?: AbortSignal) => {
    setBoot("probing");
    // Read before opening: opening an analysis rewrites ?f= to its first frame.
    const linkFrame = readFrameParam(window.location.search);
    bootLive(readJobParam(window.location.search), signal).then((r) => {
      if (signal?.aborted) return;
      if (r.kind === "live") {
        openLive(r.source, r.match, r.note);
        // A frame link (?f=) opens at that frame, when the analysis it names is the one that opened.
        if (linkFrame != null && !r.note) useCourtside.getState().setFrame(linkFrame);
      } else setBoot(r.kind, r.kind === "empty" ? r.note : null);
    });
  }, [openLive, setBoot]);
  useEffect(() => {
    const ctrl = new AbortController();
    start(ctrl.signal);
    return () => ctrl.abort();
  }, [start]);
  useEffect(() => {
    if (boot === "probing") return;
    const next = withJobParam(window.location.href, live?.jobId ?? null);
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", next);
  }, [boot, live]);

  // The address follows the playhead while paused (?f=), so a reload or a copied link opens the same frame.
  useEffect(() => useCourtside.subscribe((st, prev) => {
    if (st.boot === "probing" || st.playing) return;
    if (st.frame === prev.frame && st.playing === prev.playing && st.live === prev.live) return;
    const next = withFrameParam(window.location.href, st.boot === "live" ? st.frame : null);
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", next);
  }), []);

  // Preferences and the channel from the hash. Storage can throw (private mode), so each access is guarded.
  useEffect(() => {
    try {
      const l = localStorage.getItem("courtside.lang");
      if (l === "en" || l === "vi" || l === "de") setLang(l);
      const th = localStorage.getItem("courtside.theme");
      if (th === "light" || th === "dark" || th === "system") setTheme(th);
    } catch { /* storage unavailable */ }
    const fromHash = () => { const h = window.location.hash.slice(1); if (isChannel(h)) setChannel(h); };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [setLang, setTheme, setChannel]);
  useEffect(() => {
    try { localStorage.setItem("courtside.lang", lang); localStorage.setItem("courtside.theme", theme); } catch { /* ignore */ }
    document.documentElement.lang = lang;
  }, [lang, theme]);
  useEffect(() => {
    if (window.location.hash.slice(1) !== channel) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${channel}`);
  }, [channel]);

  // Media keys as in common players (Plyr, Video.js): Space or K play, arrows step a frame, Shift + arrows one second,
  // [ and ] previous and next rally, 1 to 5 switch channel.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      const st = useCourtside.getState();
      if (e.key === "?") { e.preventDefault(); st.setKeysOpen(!st.keysOpen); return; }
      if (st.keysOpen) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= CHANNELS.length) { st.setChannel(CHANNELS[n - 1]); return; }
      if (st.channel !== "watch") return;
      if (e.target instanceof HTMLButtonElement && (e.key === " " || e.key === "Enter")) return;
      const fps = st.match.fps;
      if (e.key === " " || e.key.toLowerCase() === "k") { e.preventDefault(); if (st.live) st.setPlaying(!st.playing); }
      else if (e.key === "ArrowRight") { e.preventDefault(); st.stepFrame(e.shiftKey ? Math.round(fps) : 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); st.stepFrame(e.shiftKey ? -Math.round(fps) : -1); }
      else if (e.key === "]" || e.key === "[") {
        const f = adjacentRallyStart(watchMatchOf(st).rallies, st.frame, e.key === "]" ? 1 : -1);
        if (f != null) { st.setPlaying(false); st.setFrame(f); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const ThemeIcon = THEME_ICON[theme];
  const nextTheme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
  const runActive = run != null && !run.failed && !run.ready;

  return (
    <div className={s.root} data-theme={theme === "system" ? undefined : theme}>
      <a className={s.skip} href="#courtside-main">{t("skip")}</a>
      <header className={s.top}>
        <div className={s.brandRow}>
          <span className={s.brand}><span className={s.brandMark} aria-hidden />SmashLab <b>Courtside</b></span>
          <span className={s.source} aria-live="polite">
            {boot === "probing" ? t("bootProbing") : boot === "live" && live ? <><span className={s.onAir}>{t("onAir")}</span> {live.name}</> : <span className={s.offAir}>{t("mockTag")}</span>}
          </span>
          <div className={s.prefs}>
            <label className={s.visuallyHidden} htmlFor="cs-lang">{t("language")}</label>
            <select id="cs-lang" className={s.select} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
              {LANGS.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
            </select>
            <button type="button" className={s.iconBtn} onClick={() => setTheme(nextTheme)} aria-label={`${t("theme")}: ${t(`theme_${theme}`)}. ${t("themeNext")} ${t(`theme_${nextTheme}`)}`}>
              <ThemeIcon size={16} aria-hidden />
            </button>
          </div>
        </div>
        <nav className={s.channels} aria-label={t("channels")}>
          {CHANNELS.map((c, i) => {
            const Icon = ICON[c];
            return (
              <button key={c} type="button" className={s.channel} aria-current={channel === c ? "page" : undefined} onClick={() => setChannel(c)}>
                <span className={s.channelNum} aria-hidden>{i + 1}</span>
                <Icon size={16} aria-hidden />
                <span className={s.channelLabel}>{t(`ch_${c}`)}</span>
                {c === "run" && runActive && <span className={s.dot} aria-label={t("runActive")} />}
              </button>
            );
          })}
        </nav>
      </header>

      {boot !== "probing" && boot !== "live" && (
        <div className={s.banner} role="note">
          <strong>{t("mockBanner")}</strong>
          <span>{t(boot === "offline" ? "bootOffline" : boot === "empty" ? "bootEmpty" : "bootChosen")}</span>
          {note && <span>{bootNote(lang, note)}</span>}
          <button type="button" className={s.btn} onClick={() => start()}>{t(boot === "offline" ? "bootRetry" : "bootOpenNewest")}</button>
        </div>
      )}
      {boot === "live" && live && note && (
        <div className={s.banner} data-tone="info" role="note"><span>{bootNote(lang, note)}</span></div>
      )}
      {run?.ready && channel !== "run" && (
        <div className={s.banner} data-tone="info" role="status">
          <span>{t("runReady")} {run.ready.name}</span>
          <button type="button" className={s.btn} onClick={() => { openLive(run.ready!, run.readyMatch!); useCourtside.getState().setRun(null); setChannel("watch"); }}>{t("runOpen")}</button>
        </div>
      )}

      <main id="courtside-main" className={s.main} tabIndex={-1}>
        {channel === "watch" && <WatchScreen />}
        {channel === "library" && <LibraryScreen />}
        {channel === "run" && <RunScreen />}
        {channel === "review" && <ReviewScreen />}
        {channel === "ask" && <AskScreen />}
      </main>
      <footer className={s.foot}>
        <p>{t("footRules")}</p>
        {boot === "live" && <button type="button" className={s.linkBtn} onClick={closeLive}>{t("showMock")}</button>}
      </footer>
      <RunFollower />
      <MatchDocLoader />
      <KeysSheet />
    </div>
  );
}

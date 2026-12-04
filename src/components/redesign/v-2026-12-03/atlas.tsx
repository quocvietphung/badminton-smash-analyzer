"use client";

import dynamic from "next/dynamic";
import { SiteGate } from "@/components/site-gate";
import { useShotClassification } from "@/lib/match/shot-classification";
import { createContext, useCallback, useContext, useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { Images, MessagesSquare, Microscope, Moon, Sun, SunMoon, Video } from "lucide-react";
import { bootLive, type BootNote } from "../../../lib/redesign/live/boot";
import { loadMatchDocument } from "../../../lib/redesign/live/corrections-client";
import { readJobParam, withJobParam } from "../../../lib/redesign/live/select";
import { useShotSuggestions, type SuggestionsState } from "../../../lib/redesign/live/shots/use-shot-suggestions";
import { LANGS, type Lang } from "../../../lib/redesign/format";
import { isStep, STEPS, useAtlas, type Theme } from "./store";
import { tr } from "./copy";
import Wall from "./wall";
import s from "./atlas.module.css";

const Videos = dynamic(() => import("./videos"), { loading: () => <p className={s.muted} role="status">…</p> });
const Ask = dynamic(() => import("./ask"), { loading: () => <p className={s.muted} role="status">…</p> });
const Study = dynamic(() => import("./study"), { loading: () => <p className={s.muted} role="status">…</p> });

/** The shot suggestions of the open analysis, built once in the shell and read by the wall and the study. */
export interface AtlasData { classification: ReturnType<typeof useShotClassification>; sug: SuggestionsState; docState: "loading" | "error" | "ready"; raw: unknown; reload: () => void }
const Ctx = createContext<AtlasData | null>(null);
export function useAtlasData(): AtlasData {
  const v = useContext(Ctx);
  if (!v) throw new Error("AtlasData is provided by the shell");
  return v;
}

const ICON = { videos: Video, atlas: Images, study: Microscope, ask: MessagesSquare } as const;
const THEMES: Theme[] = ["system", "light", "dark"];
const THEME_ICON = { system: SunMoon, light: Sun, dark: Moon } as const;

function noteText(lang: Lang, n: BootNote): string {
  return tr(lang, n.kind === "requested_not_ready" ? "bootNoteNotReady" : n.kind === "requested_unknown" ? "bootNoteUnknown" : "bootNoteFailed");
}

export default function Atlas() {
  const lang = useAtlas((x) => x.lang);
  return <SiteGate language={lang}><AtlasWorkspace /></SiteGate>;
}

function AtlasWorkspace() {
  const { step, lang, theme, boot, live, selected, bootNote, matchDoc, matchRev } = useAtlas(useShallow((x) => ({ step: x.step, lang: x.lang, theme: x.theme, boot: x.boot, live: x.live, selected: x.selected, bootNote: x.bootNote, matchDoc: x.matchDoc, matchRev: x.matchRev })));
  const t = (k: string) => tr(lang, k);
  const jobId = live?.jobId ?? null;
  const classification = useShotClassification(jobId, matchRev);

  // Real by default: ?job=<id>, else the active analysis of the newest session. The offline state shows no analysis at all.
  const start = useCallback((signal?: AbortSignal) => {
    useAtlas.getState().setBoot("probing");
    bootLive(readJobParam(window.location.search), signal).then((r) => {
      if (signal?.aborted) return;
      const st = useAtlas.getState();
      if (r.kind === "live") st.openLive(r.source, r.match, r.note);
      else {
        st.setBoot(r.kind, r.kind === "empty" ? r.note : null);
        if (r.kind === "empty") st.setStep("videos");
      }
    });
  }, []);
  useEffect(() => { const c = new AbortController(); start(c.signal); return () => c.abort(); }, [start]);
  useEffect(() => {
    if (boot === "probing") return;
    const next = withJobParam(window.location.href, jobId);
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(null, "", next);
  }, [boot, jobId]);

  // The match document of the open analysis; read again after each saved correction (the backend applies them).
  useEffect(() => {
    if (!jobId) return;
    const ctrl = new AbortController();
    const rev = matchRev;
    loadMatchDocument(jobId, ctrl.signal).then(
      (raw) => { if (!ctrl.signal.aborted) useAtlas.getState().setMatchDoc({ jobId, rev, state: "ready", raw }); },
      () => { if (!ctrl.signal.aborted) { const keep = useAtlas.getState().matchDoc; useAtlas.getState().setMatchDoc({ jobId, rev, state: "error", raw: keep?.jobId === jobId ? keep.raw : null }); } },
    );
    return () => ctrl.abort();
  }, [jobId, matchRev]);
  const held = matchDoc && matchDoc.jobId === jobId ? matchDoc : null;
  const sug = useShotSuggestions(jobId, held?.state === "ready" || held?.state === "error" ? held.raw : null, held?.rev ?? 0);
  const reload = useCallback(() => useAtlas.getState().bumpMatchRev(), []);

  // Preferences and the step from the address.
  useEffect(() => {
    try {
      const l = localStorage.getItem("atlas.lang"); if (l === "en" || l === "vi" || l === "de") useAtlas.getState().setLang(l);
      const th = localStorage.getItem("atlas.theme"); if (th === "light" || th === "dark" || th === "system") useAtlas.getState().setTheme(th);
    } catch { /* storage unavailable */ }
    const fromHash = () => {
      const step = window.location.hash.slice(1);
      if (isStep(step) && step !== "study") {
        useAtlas.getState().setStep(step);
        return;
      }
      const previousView = new URLSearchParams(window.location.search).get("view");
      if (previousView === "sessions") useAtlas.getState().setStep("videos");
      if (previousView === "coach") useAtlas.getState().setStep("ask");
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  useEffect(() => {
    try { localStorage.setItem("atlas.lang", lang); localStorage.setItem("atlas.theme", theme); } catch { /* ignore */ }
    document.documentElement.lang = lang;
  }, [lang, theme]);
  useEffect(() => {
    if (window.location.hash.slice(1) !== step) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${step}`);
  }, [step]);

  const ThemeIcon = THEME_ICON[theme];
  const nextTheme = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
  const studyReady = selected != null && boot === "live";

  return (
    <div className={s.root} data-theme={theme === "system" ? undefined : theme}>
      <a className={s.skip} href="#atlas-main">{t("skip")}</a>
      <header className={s.top}>
        <span className={s.brand}><span className={s.mark} aria-hidden />SmashLab <b>{t("brand")}</b></span>
        <nav className={s.steps} aria-label={t("steps")}>
          <ol>
            {STEPS.map((id, i) => {
              const Icon = ICON[id];
              const disabled = id === "study" && !studyReady;
              return (
                <li key={id}>
                  <button type="button" className={s.step} aria-current={step === id ? "step" : undefined} disabled={disabled} title={disabled ? t("stepStudyNeed") : undefined}
                    onClick={() => useAtlas.getState().setStep(id)}>
                    <span className={s.stepNum} aria-hidden>{i + 1}</span><Icon size={16} aria-hidden /><span>{t(`step_${id}`)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        <div className={s.prefs}>
          <span className={s.source} aria-live="polite">{boot === "probing" ? t("probing") : boot === "live" && live ? live.name : t("mockTag")}</span>
          <label className={s.hidden} htmlFor="atlas-lang">{t("language")}</label>
          <select id="atlas-lang" className={s.select} value={lang} onChange={(e) => useAtlas.getState().setLang(e.target.value as Lang)}>
            {LANGS.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
          </select>
          <button type="button" className={s.iconBtn} onClick={() => useAtlas.getState().setTheme(nextTheme)} aria-label={`${t("theme")}: ${t(`theme_${theme}`)}. ${t("themeNext")} ${t(`theme_${nextTheme}`)}`}>
            <ThemeIcon size={16} aria-hidden />
          </button>
        </div>
      </header>
      {bootNote && <p className={s.banner} role="note">{noteText(lang, bootNote)}</p>}
      <main id="atlas-main" className={s.main} tabIndex={-1}>
        <Ctx.Provider value={{ classification, sug, docState: held?.state ?? "loading", raw: held?.raw ?? null, reload }}>
          {step === "videos" && <Videos />}
          {step === "atlas" && (boot === "live" ? <Wall /> : <Gate boot={boot} onRetry={() => start()} />)}
          {step === "ask" && (boot === "live" ? <Ask /> : <Gate boot={boot} onRetry={() => start()} />)}
          {step === "study" && (studyReady ? <Study /> : <Gate boot={boot} onRetry={() => start()} />)}
        </Ctx.Provider>
      </main>
      <footer className={s.foot}><p>{t("footRules")}</p></footer>
    </div>
  );
}

/** The atlas has nothing to show without a real analysis: probing, offline or empty, said plainly. */
function Gate({ boot, onRetry }: { boot: string; onRetry: () => void }) {
  const lang = useAtlas((x) => x.lang);
  const t = (k: string) => tr(lang, k);
  if (boot === "probing") return <div className={s.skeleton} role="status" aria-label={t("probing")}><span /><span /><span /></div>;
  const empty = boot === "empty";
  return (
    <section className={s.callout} role="alert" data-tone={empty ? "info" : "warn"}>
      <h1 className={s.h1}>{t(empty ? "emptyTitle" : "offlineTitle")}</h1>
      <p>{t(empty ? "emptyBody" : "offlineBody")}</p>
      <button type="button" className={s.btnPrimary} onClick={onRetry}>{t("retry")}</button>
    </section>
  );
}

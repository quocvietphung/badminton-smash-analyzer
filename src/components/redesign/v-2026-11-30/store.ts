import { create } from "zustand";
import type { Lang } from "../../../lib/redesign/format.ts";
import { clamp } from "../../../lib/redesign/format.ts";
import { MOCK_MATCH } from "../../../lib/redesign/mock/match.ts";
import type { MockMatch } from "../../../lib/redesign/mock/types.ts";
import type { LiveSource } from "../../../lib/redesign/live/adapter.ts";
import type { BootNote } from "../../../lib/redesign/live/boot.ts";
import type { JobView } from "../../../lib/redesign/live/ingest.ts";
import type { CorrectionEntry } from "../../../lib/redesign/live/corrections.ts";

/** corrections.json of the open analysis, read once by the shell and again after each save (`rev`). */
export interface SavedCorrections {
  jobId: string; rev: number; state: "ready" | "error"; entries: CorrectionEntry[];
  /** A reread failed: the entries are the last good list and may miss the latest save. */
  stale?: boolean;
}

/** A real analysis started from Analyse; followed from the shell so it continues on every screen. */
export interface AlmanacRun { jobId: string; view: JobView | null; pollError: boolean; ready: LiveSource | null; readyMatch: MockMatch | null; failed: boolean }

/** Where the data comes from: asking the backend, a real analysis, or the mock (offline, empty or chosen). */
export type Boot = "probing" | "live" | "offline" | "empty" | "mock";

export type ScreenId = "analyse" | "report" | "evidence" | "errata" | "sessions" | "coach" | "settings";
export const SCREENS: ScreenId[] = ["analyse", "report", "evidence", "errata", "sessions", "coach", "settings"];
export type Theme = "system" | "light" | "dark";
export type ViewState = "normal" | "empty" | "error";

interface AlmanacState {
  screen: ScreenId;
  lang: Lang;
  theme: Theme;
  /** Shared playhead, in frames. Evidence and the Report's detection log both read it. */
  frame: number;
  sessionsView: ViewState;
  paletteOpen: boolean;
  setScreen: (s: ScreenId) => void;
  setLang: (l: Lang) => void;
  setTheme: (t: Theme) => void;
  setFrame: (f: number) => void;
  stepFrame: (delta: number) => void;
  setSessionsView: (v: ViewState) => void;
  setPaletteOpen: (o: boolean) => void;
  /** The match every screen reads: the mock, or a local analysis. */
  match: MockMatch;
  live: LiveSource | null;
  playing: boolean;
  setPlaying: (p: boolean) => void;
  boot: Boot;
  bootNote: BootNote | null;
  setBoot: (b: Boot, note?: BootNote | null) => void;
  openLive: (source: LiveSource, match: MockMatch, note?: BootNote | null) => void;
  closeLive: () => void;
  /** After a saved correction: the rebuilt derived files of the same analysis; the playhead stays where it is. */
  refreshLive: (source: LiveSource, match: MockMatch) => void;
  /** A question another screen prepared for the Coach; the Coach takes it into its field once. */
  askDraft: string | null;
  setAskDraft: (q: string | null) => void;
  saved: SavedCorrections | null;
  savedRev: number;
  setSaved: (s: SavedCorrections) => void;
  /** Read corrections.json again (after a save, or Retry). */
  bumpSaved: () => void;
  run: AlmanacRun | null;
  setRun: (r: AlmanacRun | null) => void;
  patchRun: (p: Partial<AlmanacRun>) => void;
}

export const isScreen = (v: string): v is ScreenId => (SCREENS as string[]).includes(v);

export const useAlmanac = create<AlmanacState>((set) => ({
  screen: "analyse",
  lang: "en",
  theme: "system",
  frame: 0,
  sessionsView: "normal",
  paletteOpen: false,
  setScreen: (screen) => set({ screen }),
  setLang: (lang) => set({ lang }),
  setTheme: (theme) => set({ theme }),
  setFrame: (frame) => set((s) => ({ frame: clamp(Math.round(frame), 0, s.match.frameCount - 1) })),
  stepFrame: (delta) => set((s) => ({ frame: clamp(s.frame + delta, 0, s.match.frameCount - 1) })),
  setSessionsView: (sessionsView) => set({ sessionsView }),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  match: MOCK_MATCH,
  live: null,
  playing: false,
  setPlaying: (playing) => set({ playing }),
  boot: "probing",
  bootNote: null,
  setBoot: (boot, note = null) => set({ boot, bootNote: note }),
  openLive: (live, match, note = null) => set({ live, match, boot: "live", bootNote: note, frame: 0, playing: false, askDraft: null }),
  askDraft: null,
  setAskDraft: (askDraft) => set({ askDraft }),
  saved: null,
  savedRev: 0,
  // A failed reread keeps the last good list of the same analysis on screen.
  setSaved: (saved) => set((st) => (saved.state === "error" && st.saved?.jobId === saved.jobId && st.saved.state === "ready" ? { saved: { ...st.saved, rev: saved.rev, stale: true } } : { saved })),
  bumpSaved: () => set((st) => ({ savedRev: st.savedRev + 1 })),
  run: null,
  setRun: (run) => set({ run }),
  patchRun: (p) => set((st) => (st.run ? { run: { ...st.run, ...p } } : {})),
  refreshLive: (live, match) => set((st) => ({ live, match, frame: clamp(st.frame, 0, match.frameCount - 1) })),
  closeLive: () => set({ live: null, match: MOCK_MATCH, boot: "mock", bootNote: null, frame: 0, playing: false, askDraft: null }),
}));

/** The saved corrections of the open analysis, and whether a (re)read is still on its way. Null list: not read yet. */
export function savedOf(st: Pick<AlmanacState, "live" | "saved" | "savedRev">): { list: SavedCorrections | null; loading: boolean } {
  const list = st.live && st.saved?.jobId === st.live.jobId ? st.saved : null;
  return { list, loading: !!st.live && (!list || list.rev !== st.savedRev) };
}

/**
 * Whether the ledger of a real analysis can be trusted: corrections.json read, current and not stale. Without it the
 * lab cannot tell open items from corrected ones, so it offers no correction (a second save would only duplicate).
 */
export function ledgerKnown(st: Pick<AlmanacState, "live" | "saved" | "savedRev">): boolean {
  if (!st.live) return true;
  const { list, loading } = savedOf(st);
  return !loading && list?.state === "ready" && !list.stale;
}

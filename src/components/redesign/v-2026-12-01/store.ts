import { create } from "zustand";
import type { Lang } from "../../../lib/redesign/format.ts";
import { clamp } from "../../../lib/redesign/format.ts";
import { MOCK_MATCH } from "../../../lib/redesign/mock/match.ts";
import type { MockMatch } from "../../../lib/redesign/mock/types.ts";
import type { LiveSource } from "../../../lib/redesign/live/adapter.ts";
import type { BootNote } from "../../../lib/redesign/live/boot.ts";
import type { JobView } from "../../../lib/redesign/live/ingest.ts";

/** A real analysis started from the Ingest screen. It is polled from the shell, so it keeps going on every screen. */
export interface RunState {
  jobId: string;
  view: JobView | null;
  /** The last poll failed (backend busy or restarting); polling continues with a longer delay. */
  pollError: boolean;
  /** Completed and loaded, but not opened because the user was on another screen. */
  ready: boolean;
}
import type { Win } from "./logic.ts";
import { nextSeq, undoLast, type Correction, type CorrectionAction } from "./review-logic.ts";

export type ScreenId = "ingest" | "overview" | "workbench" | "log" | "review" | "export" | "sessions" | "coach" | "settings";
export const SCREENS: ScreenId[] = ["ingest", "overview", "workbench", "log", "review", "export", "sessions", "coach", "settings"];
export type Theme = "system" | "light" | "dark";
export type ViewState = "normal" | "empty" | "error";
/**
 * Where the data on screen comes from. probing: asking the local backend; live: a real analysis is open;
 * offline: the backend does not answer, so the mock fallback is shown; empty: the backend answers but has no
 * completed analysis yet; mock: the user chose the mock on purpose.
 */
export type Boot = "probing" | "live" | "offline" | "empty" | "mock";

interface CuttingRoomState {
  screen: ScreenId;
  lang: Lang;
  theme: Theme;
  /** Shared playhead in frames; the workbench, the movement chart and the overview all read it. */
  frame: number;
  win: Win;
  playing: boolean;
  rate: number;
  sessionsView: ViewState;
  paletteOpen: boolean;
  shortcutsOpen: boolean;
  setShortcutsOpen: (o: boolean) => void;
  /** Manual identity corrections. Kept apart from the raw mock output, which is never edited. */
  corrections: Correction[];
  addCorrection: (eventId: string, action: CorrectionAction, frame: number, timeSec: number) => void;
  undoCorrection: () => void;
  clearCorrections: () => void;
  setScreen: (s: ScreenId) => void;
  setLang: (l: Lang) => void;
  setTheme: (t: Theme) => void;
  setFrame: (f: number) => void;
  stepFrame: (d: number) => void;
  setWin: (w: Win) => void;
  setPlaying: (p: boolean) => void;
  setRate: (r: number) => void;
  setSessionsView: (v: ViewState) => void;
  setPaletteOpen: (o: boolean) => void;
  /** The match every screen reads: the mock, or a local analysis opened from Sessions. */
  match: MockMatch;
  /** The open local analysis, or null while the mock is shown. */
  live: LiveSource | null;
  /** Shows a local analysis. The playhead, window and corrections start fresh, because they belong to one match. */
  openLive: (source: LiveSource, match: MockMatch, note?: BootNote | null) => void;
  closeLive: () => void;
  /** Replaces the open analysis's view after the backend rebuilt its derived files; the playhead stays. */
  refreshLive: (source: LiveSource, match: MockMatch) => void;
  boot: Boot;
  bootNote: BootNote | null;
  setBoot: (boot: Boot, note?: BootNote | null) => void;
  run: RunState | null;
  setRun: (run: RunState | null) => void;
  patchRun: (patch: Partial<RunState>) => void;
}

export const isScreen = (v: string): v is ScreenId => (SCREENS as string[]).includes(v);

const fresh = (match: MockMatch) => ({ match, frame: 0, playing: false, win: { start: 0, end: match.durationSec }, corrections: [] as Correction[] });

export const useRoom = create<CuttingRoomState>((set) => ({
  screen: "ingest",
  lang: "en",
  theme: "system",
  frame: 0,
  win: { start: 0, end: MOCK_MATCH.durationSec },
  playing: false,
  rate: 1,
  sessionsView: "normal",
  paletteOpen: false,
  shortcutsOpen: false,
  setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
  corrections: [],
  addCorrection: (eventId, action, frame, timeSec) => set((st) => ({ corrections: [...st.corrections, { seq: nextSeq(st.corrections), eventId, action, frame, timeSec }] })),
  undoCorrection: () => set((st) => ({ corrections: undoLast(st.corrections) })),
  clearCorrections: () => set({ corrections: [] }),
  setScreen: (screen) => set({ screen }),
  setLang: (lang) => set({ lang }),
  setTheme: (theme) => set({ theme }),
  setFrame: (f) => set((s) => ({ frame: clamp(Math.round(f), 0, s.match.frameCount - 1) })),
  stepFrame: (d) => set((s) => ({ frame: clamp(s.frame + d, 0, s.match.frameCount - 1) })),
  setWin: (win) => set({ win }),
  setPlaying: (playing) => set({ playing }),
  setRate: (rate) => set({ rate }),
  setSessionsView: (sessionsView) => set({ sessionsView }),
  setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
  match: MOCK_MATCH,
  live: null,
  openLive: (live, match, note = null) => set({ live, boot: "live", bootNote: note, ...fresh(match) }),
  closeLive: () => set({ live: null, boot: "mock", bootNote: null, ...fresh(MOCK_MATCH) }),
  refreshLive: (live, match) => set((st) => ({ live, match, frame: clamp(st.frame, 0, match.frameCount - 1) })),
  boot: "probing",
  bootNote: null,
  setBoot: (boot, note = null) => set({ boot, bootNote: note }),
  run: null,
  setRun: (run) => set({ run }),
  patchRun: (patch) => set((st) => (st.run ? { run: { ...st.run, ...patch } } : {})),
}));

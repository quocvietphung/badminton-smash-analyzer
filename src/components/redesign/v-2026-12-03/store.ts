import { create } from "zustand";
import type { Lang } from "../../../lib/redesign/format.ts";
import { clamp } from "../../../lib/redesign/format.ts";
import { MOCK_MATCH } from "../../../lib/redesign/mock/match.ts";
import type { MockMatch } from "../../../lib/redesign/mock/types.ts";
import type { LiveSource } from "../../../lib/redesign/live/adapter.ts";
import type { BootNote } from "../../../lib/redesign/live/boot.ts";

/** Where the data comes from: asking the backend, a real analysis, or the mock (offline or empty). */
export type Boot = "probing" | "live" | "offline" | "empty";
/** The four steps of the atlas: choose a video, read its plates, study one contact, ask the coach. */
export type Step = "videos" | "atlas" | "study" | "ask";
export const STEPS: Step[] = ["videos", "atlas", "study", "ask"];
export const isStep = (v: string): v is Step => (STEPS as string[]).includes(v);
export type Theme = "system" | "light" | "dark";
export type StatusFilter = "all" | "open" | "person";
export const STATUS_FILTERS: StatusFilter[] = ["all", "open", "person"];

export interface MatchDoc { jobId: string; rev: number; state: "loading" | "error" | "ready"; raw: unknown }

interface State {
  step: Step; lang: Lang; theme: Theme;
  boot: Boot; bootNote: BootNote | null;
  live: LiveSource | null; match: MockMatch;
  matchDoc: MatchDoc | null; matchRev: number;
  selected: string | null;
  statusFilter: StatusFilter; labelFilter: string;
  setStep: (s: Step) => void; setLang: (l: Lang) => void; setTheme: (t: Theme) => void;
  setBoot: (b: Boot, note?: BootNote | null) => void;
  openLive: (live: LiveSource, match: MockMatch, note?: BootNote | null) => void;
  closeLive: () => void;
  setMatchDoc: (d: MatchDoc | null) => void; bumpMatchRev: () => void;
  select: (id: string | null) => void;
  setStatusFilter: (f: StatusFilter) => void; setLabelFilter: (l: string) => void;
}

export const useAtlas = create<State>((set) => ({
  step: "atlas", lang: "en", theme: "system",
  boot: "probing", bootNote: null, live: null, match: MOCK_MATCH,
  matchDoc: null, matchRev: 0, selected: null, statusFilter: "all", labelFilter: "all",
  setStep: (step) => set({ step }),
  setLang: (lang) => set({ lang }),
  setTheme: (theme) => set({ theme }),
  setBoot: (boot, bootNote = null) => set({ boot, bootNote }),
  openLive: (live, match, bootNote = null) => set({ live, match, boot: "live", bootNote, selected: null, matchDoc: null, labelFilter: "all", statusFilter: "all" }),
  closeLive: () => set({ live: null, match: MOCK_MATCH, boot: "offline", selected: null, matchDoc: null }),
  setMatchDoc: (matchDoc) => set({ matchDoc }),
  bumpMatchRev: () => set((s) => ({ matchRev: s.matchRev + 1 })),
  select: (selected) => set((s) => ({ selected, step: selected ? "study" : s.step })),
  setStatusFilter: (statusFilter) => set({ statusFilter }),
  setLabelFilter: (labelFilter) => set({ labelFilter }),
}));

export const lastFrame = (m: MockMatch) => clamp(m.frameCount - 1, 0, Number.MAX_SAFE_INTEGER);

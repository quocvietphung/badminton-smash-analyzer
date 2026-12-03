import { create } from "zustand";
import type { Lang } from "../../../lib/redesign/format.ts";
import { clamp } from "../../../lib/redesign/format.ts";
import { MOCK_MATCH } from "../../../lib/redesign/mock/match.ts";
import type { MockMatch, Rally } from "../../../lib/redesign/mock/types.ts";
import type { LiveSource } from "../../../lib/redesign/live/adapter.ts";
import type { BootNote } from "../../../lib/redesign/live/boot.ts";
import type { JobView } from "../../../lib/redesign/live/ingest.ts";
import type { PlayMode } from "./feed-logic.ts";

/** Where the data comes from: asking the backend, a real analysis, or the mock (offline, empty or chosen). */
export type Boot = "probing" | "live" | "offline" | "empty" | "mock";

/** The five channels of the top bar. Watch is the home channel. */
export type Channel = "watch" | "library" | "run" | "review" | "ask";
export const CHANNELS: Channel[] = ["watch", "library", "run", "review", "ask"];
export const isChannel = (v: string): v is Channel => (CHANNELS as string[]).includes(v);

export type Theme = "system" | "light" | "dark";
/** Which video the theatre plays: the backend's annotated MP4, or the source video with the lab's own lens. */
export type Feed = "annotated" | "source";
/** Lens layers drawn by the lab over the source video (image space). */
export interface Layers { boxes: boolean; trail: boolean; uncertainOnly: boolean; /** Court-plane inset over the video. */ court: boolean; /** Tentative (unconfirmed) tracker boxes. */ tentative: boolean }

/** A run started on the New run channel; followed from the shell so it continues on every channel. */
export interface Run { jobId: string; view: JobView | null; pollError: boolean; ready: LiveSource | null; readyMatch: MockMatch | null; failed: boolean }

interface State {
  channel: Channel;
  lang: Lang;
  theme: Theme;
  frame: number;
  playing: boolean;
  rate: number;
  /** What playback does at the end of the rally it started in. */
  playMode: PlayMode;
  /** One rundown play: stop at that rally's end once, without changing the chosen mode. */
  playOnce: boolean;
  setPlayOnce: (o: boolean) => void;
  feed: Feed;
  layers: Layers;
  /** The evidence rail scrolls with the playhead until the reader scrolls it. */
  follow: boolean;
  match: MockMatch;
  live: LiveSource | null;
  boot: Boot;
  bootNote: BootNote | null;
  run: Run | null;
  /** The keyboard sheet (native dialog). */
  keysOpen: boolean;
  /** A question prepared on Watch for the Ask channel ("Ask about this moment"); consumed once. */
  askDraft: string | null;
  setAskDraft: (d: string | null) => void;
  setKeysOpen: (o: boolean) => void;
  setChannel: (c: Channel) => void;
  setLang: (l: Lang) => void;
  setTheme: (t: Theme) => void;
  setFrame: (f: number) => void;
  stepFrame: (d: number) => void;
  setPlaying: (p: boolean) => void;
  setRate: (r: number) => void;
  setPlayMode: (m: PlayMode) => void;
  setFeed: (f: Feed) => void;
  setLayers: (p: Partial<Layers>) => void;
  setFollow: (f: boolean) => void;
  setBoot: (b: Boot, note?: BootNote | null) => void;
  openLive: (source: LiveSource, match: MockMatch, note?: BootNote | null) => void;
  /** Same analysis, reloaded after a saved correction: keeps the playhead. */
  refreshLive: (source: LiveSource, match: MockMatch) => void;
  closeLive: () => void;
  setRun: (r: Run | null) => void;
  patchRun: (p: Partial<Run>) => void;
  /** The match document of the open analysis (GET .../match), shared by Watch and Review; loaded by the shell. */
  matchDoc: MatchDoc | null;
  /** Bumped after a saved correction, so the shell reads the match document again. */
  matchRev: number;
  setMatchDoc: (d: MatchDoc | null) => void;
  bumpMatchRev: () => void;
  chapterSource: ChapterSource;
  setChapterSource: (c: ChapterSource) => void;
  /** Side by side: the other video next to the main one, following the same playhead. */
  compare: boolean;
  setCompare: (c: boolean) => void;
  /** The match document's rallies as chapters for the open analysis (null until read, or when it has none). */
  matchChapters: { jobId: string; rallies: Rally[] } | null;
  setMatchChapters: (c: { jobId: string; rallies: Rally[] } | null) => void;
}

/** Where Watch's chapters come from: the pipeline's candidates (rallies.json) or the match document's rally list. */
export type ChapterSource = "pipeline" | "match";

export interface MatchDoc { jobId: string; rev: number; state: "loading" | "error" | "ready"; raw: unknown }

export const RATES = [0.25, 0.5, 1] as const;

export const useCourtside = create<State>((set) => ({
  channel: "watch",
  lang: "en",
  theme: "system",
  frame: 0,
  playing: false,
  rate: 1,
  playMode: "through",
  playOnce: false,
  setPlayOnce: (playOnce) => set({ playOnce }),
  feed: "annotated",
  layers: { boxes: true, trail: true, uncertainOnly: false, court: true, tentative: false },
  follow: true,
  match: MOCK_MATCH,
  live: null,
  boot: "probing",
  bootNote: null,
  run: null,
  keysOpen: false,
  askDraft: null,
  setAskDraft: (askDraft) => set({ askDraft }),
  setKeysOpen: (keysOpen) => set({ keysOpen }),
  setChannel: (channel) => set({ channel }),
  setLang: (lang) => set({ lang }),
  setTheme: (theme) => set({ theme }),
  setFrame: (f) => set((s) => ({ frame: clamp(Math.round(f), 0, Math.max(0, s.match.frameCount - 1)) })),
  stepFrame: (d) => set((s) => ({ frame: clamp(s.frame + d, 0, Math.max(0, s.match.frameCount - 1)), playing: false })),
  setPlaying: (playing) => set({ playing }),
  setRate: (rate) => set({ rate }),
  setPlayMode: (playMode) => set({ playMode }),
  setFeed: (feed) => set({ feed }),
  setLayers: (p) => set((s) => ({ layers: { ...s.layers, ...p } })),
  setFollow: (follow) => set({ follow }),
  setBoot: (boot, note = null) => set({ boot, bootNote: note }),
  openLive: (live, match, note = null) => set({ live, match, boot: "live", bootNote: note, frame: 0, playing: false }),
  // The backend re-renders annotated.mp4 after a correction; a revision parameter makes the browser load the new file.
  refreshLive: (live, match) => set((s) => ({
    live: { ...live, annotatedUrl: `${live.annotatedUrl}${live.annotatedUrl.includes("?") ? "&" : "?"}rev=${Date.now()}` },
    match, frame: clamp(s.frame, 0, Math.max(0, match.frameCount - 1)),
  })),
  closeLive: () => set({ live: null, match: MOCK_MATCH, boot: "mock", bootNote: null, frame: 0, playing: false }),
  setRun: (run) => set({ run }),
  matchDoc: null,
  matchRev: 0,
  setMatchDoc: (matchDoc) => set({ matchDoc }),
  bumpMatchRev: () => set((s) => ({ matchRev: s.matchRev + 1 })),
  chapterSource: "pipeline",
  setChapterSource: (chapterSource) => set({ chapterSource }),
  compare: false,
  setCompare: (compare) => set({ compare }),
  matchChapters: null,
  setMatchChapters: (matchChapters) => set({ matchChapters }),
  patchRun: (p) => set((s) => (s.run ? { run: { ...s.run, ...p } } : {})),
}));

const watchCache = new WeakMap<MockMatch, { rallies: Rally[]; m: MockMatch }>();

/** True when Watch shows the match document's rallies: chosen, read for the open analysis. */
export function usesMatchChapters(s: Pick<State, "chapterSource" | "matchChapters" | "live">): boolean {
  return s.chapterSource === "match" && s.live != null && s.matchChapters != null && s.matchChapters.jobId === s.live.jobId;
}

/**
 * The match as Watch shows it: the open match with its rallies taken from the chosen chapter source. The result is
 * cached per match and chapter list, so a selector returns the same object until either changes.
 */
export function watchMatchOf(s: Pick<State, "match" | "chapterSource" | "matchChapters" | "live">): MockMatch {
  if (!usesMatchChapters(s)) return s.match;
  const rallies = s.matchChapters!.rallies;
  const hit = watchCache.get(s.match);
  if (hit && hit.rallies === rallies) return hit.m;
  const m = { ...s.match, rallies };
  watchCache.set(s.match, { rallies, m });
  return m;
}

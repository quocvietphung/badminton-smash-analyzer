import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { adjacentRallyStart, densityFromMatch, feedItems, filterFeed, nowIndex, playersOnScreen, rallyAt } from "../src/components/redesign/v-2026-12-02/feed-logic.ts";
import { COPY, tr } from "../src/components/redesign/v-2026-12-02/copy.ts";
import { contrastRatio } from "../src/components/redesign/v-2026-12-01/contrast.ts";
import { COPY as SHARED } from "../src/components/redesign/v-2026-12-01/copy.ts";
import { START_ERROR_KEY, FAIL_KEY, STAGES, RUN_MODES } from "../src/lib/redesign/live/ingest.ts";
import { SAVE_ERROR_KEY } from "../src/lib/redesign/live/corrections.ts";
import { SUGGESTIONS } from "../src/lib/redesign/live/coach.ts";
import type { IdentityEvent, Rally } from "../src/lib/redesign/mock/types.ts";

// Synthetic fixtures only.
const fps = 30;
const rally = (index: number, sf: number, ef: number): Rally => ({
  index, start: { frame: sf, timeSec: sf / fps }, end: { frame: ef, timeSec: ef / fps }, shots: null, winner: null, shuttleCoverage: 0.4,
});
const ev = (id: string, frame: number, kind: IdentityEvent["kind"], player: IdentityEvent["player"] = "P1"): IdentityEvent => ({
  id, evidence: { frame, timeSec: frame / fps }, player, kind, confidence: 0.5, trackId: 3,
});
const m = { rallies: [rally(2, 200, 260), rally(1, 30, 120)], identityEvents: [ev("a", 30, "initialised"), ev("b", 90, "uncertain", "P2"), ev("c", 230, "swap_candidate", "P4")] };

test("feedItems orders by frame, rally start before an event at the same frame, rally end last", () => {
  const items = feedItems(m);
  assert.deepEqual(items.map((i) => i.key), ["rs1", "a", "b", "re1", "rs2", "c", "re2"]);
});

test("nowIndex is the last item at or before the playhead", () => {
  const items = feedItems(m);
  assert.equal(nowIndex(items, 0), -1);
  assert.equal(nowIndex(items, 30), 1);
  assert.equal(nowIndex(items, 119), 2);
  assert.equal(nowIndex(items, 9999), items.length - 1);
  assert.equal(nowIndex([], 10), -1);
});

test("filterFeed keeps rallies or the events that ask for review", () => {
  const items = feedItems(m);
  assert.equal(filterFeed(items, "all").length, 7);
  assert.deepEqual(filterFeed(items, "rallies").map((i) => i.key), ["rs1", "re1", "rs2", "re2"]);
  assert.deepEqual(filterFeed(items, "review").map((i) => i.key), ["b", "c"]);
});

test("rallyAt and adjacentRallyStart follow the rally candidates in time order", () => {
  assert.equal(rallyAt(m.rallies, 10), null);
  assert.deepEqual(rallyAt(m.rallies, 210)?.ordinal, 2);
  assert.equal(rallyAt(m.rallies, 120)?.rally.index, 1, "the last frame belongs to the rally");
  assert.equal(adjacentRallyStart(m.rallies, 0, 1), 30);
  assert.equal(adjacentRallyStart(m.rallies, 30, 1), 200);
  assert.equal(adjacentRallyStart(m.rallies, 260, 1), null);
  assert.equal(adjacentRallyStart(m.rallies, 210, -1), 200);
  assert.equal(adjacentRallyStart(m.rallies, 200, -1), 30);
  assert.equal(adjacentRallyStart(m.rallies, 30, -1), null);
});

test("playersOnScreen keeps roster order and ignores unassigned boxes", () => {
  assert.deepEqual(playersOnScreen(["P1", "P2", "P3", "P4"], ["P3", null, "P1"]), ["P1", "P3"]);
});

test("densityFromMatch is the share of frames with data, and real gaps stay zero", () => {
  const d = densityFromMatch({
    frameCount: 10, roster: ["P1", "P2"], activityBins: [0, 1, 0, 0, 0.2],
    detections: [0, 1, 2, 3, 4].map((f) => ({ frame: f, timeSec: f / fps, player: "P1" as const, x: 0.5, y: 0.5, confidence: 0.9 })),
  }, 5);
  assert.deepEqual(d.P1, [1, 1, 0.5, 0, 0]);
  assert.deepEqual(d.P2, [0, 0, 0, 0, 0]);
  assert.deepEqual(d.shuttle, [0, 1, 0, 0, 1]);
});

// Every key the version uses, including the template keys and the shared real-data layer's keys.
const SRC = new URL("../src/components/redesign/v-2026-12-02/", import.meta.url);
const files = readdirSync(SRC).filter((f) => f.endsWith(".tsx"));
const literal = new Set<string>();
for (const f of files) {
  const text = readFileSync(new URL(f, SRC), "utf8");
  for (const mm of text.matchAll(/\bt\("([A-Za-z_]+)"\)|tr\(lang, "([A-Za-z_]+)"\)/g)) literal.add(mm[1] ?? mm[2]);
}
const templated = [
  ...["watch", "library", "run", "review", "ask"].map((c) => `ch_${c}`),
  ...["system", "light", "dark"].map((x) => `theme_${x}`),
  ...[1, 2, 3, 4].flatMap((n) => [`p${n}`, `p${n}short`]),
  ...["uncertain", "swap_candidate", "resolved_manual", "initialised", "lost", "recovered", "other"].map((k) => `kind_${k}`),
  ...["all", "rallies", "review"].map((x) => `filter_${x}`),
  ...["annotated", "source"].map((x) => `feed_${x}`),
  ...["video", "raw", "derived", "corrections", "made"].flatMap((x) => [`export_${x}`, `export_${x}_note`]),
  ...["matched", "recovered", "manual", "uncertain", "lost", "not_initialised", "other"].map((x) => `status_${x}`),
  ...["through", "stop", "loop"].flatMap((x) => [`playMode_${x}`, `playMode_${x}_hint`]),
  ...["queued", "running", "completed", "failed"].map((x) => `state_${x}`),
  ...RUN_MODES.map((x) => `mode_${x}`),
  ...STAGES.map((x) => `stage_${x.id}`),
  ...["waiting", "running", "done", "failed"].map((x) => `stageState_${x}`),
];
const shared = [...Object.values(START_ERROR_KEY), ...Object.values(FAIL_KEY), ...Object.values(SAVE_ERROR_KEY), ...SUGGESTIONS, "bootNoteNotReady", "bootNoteUnknown", "bootNoteLoadFailed"];

test("every Courtside string exists in English, Vietnamese and German", () => {
  assert.ok(literal.size > 150, `found ${literal.size} literal keys`);
  for (const key of [...literal, ...templated, ...shared]) {
    for (const lang of ["en", "vi", "de"] as const) {
      const v = tr(lang, key);
      assert.ok(key in COPY[lang] || key in SHARED[lang], `${lang} is missing ${key}`);
      assert.ok(v.trim().length > 0, `${lang} ${key} is empty`);
    }
  }
  assert.deepEqual(Object.keys(COPY.vi).sort(), Object.keys(COPY.en).sort());
  assert.deepEqual(Object.keys(COPY.de).sort(), Object.keys(COPY.en).sort());
});

test("Courtside copy makes no physical speed or validation claim", () => {
  for (const lang of ["en", "vi", "de"] as const) {
    for (const [k, v] of Object.entries(COPY[lang])) {
      assert.doesNotMatch(v, /km\/h|m\/s\b/, `${lang}.${k}`);
      assert.doesNotMatch(v, /\b(accurate|production-ready|validated results)\b/i, `${lang}.${k}`);
    }
  }
});

const css = readFileSync(new URL("../src/components/redesign/v-2026-12-02/courtside.module.css", import.meta.url), "utf8");
const block = (sel: string) => { const i = css.indexOf(sel); assert.ok(i >= 0, sel); return css.slice(i, css.indexOf("}", i)); };
const vars = (b: string): Record<string, string> => Object.fromEntries([...b.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6})/g)].map((x) => [x[1], x[2]]));
const light = vars(block(".root {"));
const dark = { ...light, ...vars(block('.root[data-theme="dark"]')) };
const system = { ...light, ...vars(block('.root:not([data-theme="light"])')) };

for (const [name, t] of Object.entries({ light, dark, system })) {
  test(`${name}: text tokens reach 4.5:1 on every surface; badges, focus and edges reach their minimums`, () => {
    for (const surface of ["bg", "surface", "surface-2"]) {
      for (const fg of ["ink", "ink-2", "muted", "ok", "warn", "error"]) {
        const r = contrastRatio(t[fg], t[surface])!;
        assert.ok(r >= 4.5, `${name}: ${fg} on ${surface} is ${r.toFixed(2)}`);
      }
      for (const fg of ["p1", "p2", "p3", "p4", "line-strong", "focus", "shuttle-strip"]) {
        const r = contrastRatio(t[fg], t[surface])!;
        assert.ok(r >= 3, `${name}: ${fg} on ${surface} is ${r.toFixed(2)} (non-text needs 3:1)`);
      }
    }
    for (const p of ["p1", "p2", "p3", "p4", "unassigned"]) {
      const r = contrastRatio(t["badge-ink"], t[p])!;
      assert.ok(r >= 4.5, `${name}: badge number on ${p} is ${r.toFixed(2)}`);
    }
    assert.ok(contrastRatio(t["accent-ink"], t.accent)! >= 4.5);
    assert.ok(contrastRatio(t["slab-ink"], t.slab)! >= 4.5);
    assert.ok(contrastRatio(t["slab-muted"], t.slab)! >= 4.5);
    assert.ok(contrastRatio(t.surface, t.ink)! >= 4.5, "primary button text");
  });
}

import { snapshotName, snapshotStamp } from "../src/components/redesign/v-2026-12-02/lens-draw.ts";

test("snapshotName is safe and names the job prefix, frame and lens", () => {
  assert.equal(snapshotName("a".repeat(32), 305, true), "courtside-aaaaaaaa-f305-lens.png");
  assert.equal(snapshotName("../x y", -3.4, false), "courtside-xy-f0.png");
  assert.equal(snapshotName("", 7, false), "courtside-analysis-f7.png");
});

test("snapshotStamp carries time, frame, the video and the image-space note, and shortens long names", () => {
  const stamp = snapshotStamp({ name: "Sample A", clock: "00:10.167", frame: 305, feedLabel: "Source + lens", note: "image space" });
  assert.equal(stamp, "Sample A · 00:10.167 · f305 · Source + lens · image space");
  const long = snapshotStamp({ name: "n".repeat(80), clock: "00:00.000", frame: 0, feedLabel: "Annotated", note: "x" });
  assert.ok(long.startsWith(`${"n".repeat(57)}…`));
});

test("every key in the keyboard sheet has its action in all three languages", () => {
  // Node's type stripping cannot load JSX, so the action keys are read from the sheet's source.
  const src = readFileSync(new URL("../src/components/redesign/v-2026-12-02/keys-sheet.tsx", import.meta.url), "utf8");
  const actions = [...src.matchAll(/action: "([a-zA-Z]+)"/g)].map((x) => x[1]);
  assert.equal(actions.length, 6);
  for (const a of actions) for (const lang of ["en", "vi", "de"] as const) assert.ok(a in COPY[lang], `${lang} ${a}`);
});

import { atRallyEnd, rundown } from "../src/components/redesign/v-2026-12-02/feed-logic.ts";

test("rundown lists rally candidates in time order with length, shuttle share and events inside", () => {
  const rows = rundown({ ...m, fps });
  assert.deepEqual(rows.map((r) => [r.ordinal, r.rally.index, r.frames]), [[1, 1, 91], [2, 2, 61]]);
  assert.ok(Math.abs(rows[0].seconds - 91 / 30) < 1e-9);
  assert.deepEqual(rows.map((r) => [r.events, r.toReview]), [[2, 1], [1, 1]]);
  assert.equal(rows[0].shuttleShare, 0.4);
});

test("atRallyEnd stops or loops only after the rally playback started in", () => {
  const r = rally(1, 30, 120);
  assert.deepEqual(atRallyEnd("through", r, 500), { kind: "none" });
  assert.deepEqual(atRallyEnd("stop", r, 120), { kind: "none" });
  assert.deepEqual(atRallyEnd("stop", r, 121), { kind: "stop", frame: 120 });
  assert.deepEqual(atRallyEnd("loop", r, 125), { kind: "loop", frame: 30 });
  assert.deepEqual(atRallyEnd("loop", null, 125), { kind: "none" });
});

import { csvCell, EXPORT_GROUPS, rundownCsv } from "../src/components/redesign/v-2026-12-02/feed-logic.ts";
import { LOCAL_AI_ARTIFACT_NAMES } from "../src/lib/local-ai/client.ts";

test("rundownCsv writes frames and times for each rally candidate and marks them unvalidated", () => {
  const csv = rundownCsv(rundown({ ...m, fps }), "abc");
  const lines = csv.trimEnd().split("\r\n");
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^job_id,rally_ordinal,rally_index,start_frame,start_s/);
  assert.equal(lines[1], "abc,1,1,30,1.000,120,4.000,91,3.033,0.400,2,1,automatic,unvalidated,rallies_json");
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell(null), "");
});

test("every exported file name is one the backend serves as an artifact", () => {
  for (const g of EXPORT_GROUPS) for (const f of g.files) assert.ok((LOCAL_AI_ARTIFACT_NAMES as readonly string[]).includes(f), f);
});

import { momentQuestion } from "../src/components/redesign/v-2026-12-02/feed-logic.ts";

test("momentQuestion names the time, frame and rally in each language's template", () => {
  for (const lang of ["en", "vi", "de"] as const) {
    const q = momentQuestion(tr(lang, "askMomentTemplate"), "00:10.167", 305, "R2");
    assert.ok(q.includes("00:10.167") && q.includes("305") && q.includes("R2"), `${lang}: ${q}`);
    assert.doesNotMatch(q, /\{(time|frame|rally)\}/);
  }
});

import { nextRadioIndex } from "../src/components/redesign/v-2026-12-02/radio-keys.ts";

test("radio groups move with arrows, wrap at the ends and jump with Home and End", () => {
  assert.equal(nextRadioIndex(0, "ArrowRight", 3), 1);
  assert.equal(nextRadioIndex(2, "ArrowDown", 3), 0);
  assert.equal(nextRadioIndex(0, "ArrowLeft", 3), 2);
  assert.equal(nextRadioIndex(1, "Home", 3), 0);
  assert.equal(nextRadioIndex(0, "End", 3), 2);
  assert.equal(nextRadioIndex(0, "Enter", 3), null);
  assert.equal(nextRadioIndex(0, "ArrowRight", 0), null);
});

import { drawLens } from "../src/components/redesign/v-2026-12-02/lens-draw.ts";
import { buildOverlayIndex, containFit } from "../src/lib/redesign/live/overlay.ts";

/** A canvas context that records the boxes and labels drawn, enough for drawLens. */
function recorder() {
  const rects: { x: number; y: number; w: number; h: number; lw: number; dash: number }[] = [];
  const texts: string[] = [];
  let dash = 0;
  const ctx = {
    font: "", lineWidth: 1, strokeStyle: "", fillStyle: "", globalAlpha: 1,
    setLineDash(d: number[]) { dash = d.length; },
    strokeRect(x: number, y: number, w: number, h: number) { rects.push({ x, y, w, h, lw: ctx.lineWidth, dash }); },
    measureText(t: string) { return { width: t.length * 6 }; },
    fillRect() {}, fillText(t: string) { texts.push(t); },
    beginPath() {}, arc() {}, fill() {}, stroke() {},
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, rects, texts };
}
const paint = { player: () => "#c2410c", unassigned: "#5b6470", badgeInk: "#fff", shuttle: "#ffd400", label: (p: string | null) => p ?? "Track", fontPx: 12 };
const lensIndex = buildOverlayIndex({ source_width: 1280, source_height: 720, tracks: [
  { track_id: 1, observations: [{ frame: 0, x1: 100, y1: 100, x2: 200, y2: 300, identity: "P1", identity_status: "matched", confirmed: true }] },
  { track_id: 2, observations: [{ frame: 0, x1: 400, y1: 100, x2: 500, y2: 300, identity: null, confirmed: false }] },
] }, null, 1);
const allLayers = { boxes: true, trail: false, uncertainOnly: false, court: false, tentative: false };

test("drawLens maps source pixels through object-fit contain and hides tentative boxes by default", () => {
  const r = recorder();
  drawLens(r.ctx, lensIndex, 0, containFit(1280, 720, 640, 640), allLayers, paint);
  assert.equal(r.rects.length, 1, "the tentative box is hidden");
  assert.deepEqual([r.rects[0].x, r.rects[0].y, r.rects[0].w, r.rects[0].h], [50, 190, 50, 100], "scale 0.5, letterbox 140 px on top");
  assert.deepEqual(r.texts, ["P1"]);
});

test("drawLens shows tentative boxes dashed with ? on request, and emphasises the focused track", () => {
  const r = recorder();
  drawLens(r.ctx, lensIndex, 0, containFit(1280, 720, 1280, 720), { ...allLayers, tentative: true }, paint, { track: 2, showTrackIds: true });
  assert.equal(r.rects.length, 2);
  assert.equal(r.rects[1].dash > 0, true, "tentative and unassigned: dashed");
  assert.ok(r.rects[1].lw > r.rects[0].lw, "the focused track is thicker");
  assert.deepEqual(r.texts, ["P1 · #1", "Track ? · #2"]);
});

import { rallyForPlayback } from "../src/components/redesign/v-2026-12-02/feed-logic.ts";
import { chapterSegments as segs2, segmentAt as segAt2 } from "../src/lib/redesign/live/vtt.ts";

test("playback that starts on a rally's last frame plays on instead of stopping again", () => {
  const r = rally(1, 30, 120);
  assert.equal(rallyForPlayback([r], 60), r);
  assert.equal(rallyForPlayback([r], 120), null);
  assert.equal(rallyForPlayback([r], 10), null);
});

test("chapter segments use frame indices, so a rally's first frame is inside its chapter despite rounded seconds", () => {
  // start_frame 32 at 30 fps: the file says start_s 1.067, the playhead time is 1.0667.
  const r: Rally = { index: 1, start: { frame: 32, timeSec: 1.067 }, end: { frame: 90, timeSec: 3.0 }, shots: null, winner: null, shuttleCoverage: 0 };
  const s = segs2([r], 10, 30);
  assert.equal(s[segAt2(s, 32 / 30)].kind, "rally");
});

import { CONTACT_KEYS, IDENTITY_KEYS, SHOT_KEYS, contactKeyAction, identityKeyAction } from "../src/components/redesign/v-2026-12-02/review-keys.ts";

test("contact panel keys map to actions, leave modifiers alone and offer Players 3 and 4 only in doubles", () => {
  const singles = ["P1", "P2"], doubles = ["P1", "P2", "P3", "P4"];
  assert.deepEqual(contactKeyAction({ key: "c" }, singles), { kind: "confirm" });
  assert.deepEqual(contactKeyAction({ key: "X" }, singles), { kind: "reject" });
  assert.deepEqual(contactKeyAction({ key: "n" }, singles), { kind: "next" });
  assert.deepEqual(contactKeyAction({ key: "h" }, singles), { kind: "hit" });
  assert.deepEqual(contactKeyAction({ key: "," }, singles), { kind: "step", delta: -1 });
  assert.deepEqual(contactKeyAction({ key: "." }, singles), { kind: "step", delta: 1 });
  assert.deepEqual(contactKeyAction({ key: "2" }, singles), { kind: "player", player: "P2" });
  assert.deepEqual(contactKeyAction({ key: "3" }, singles), { kind: "ignore" }, "taken by the panel so it never switches the channel");
  assert.deepEqual(contactKeyAction({ key: "4" }, doubles), { kind: "player", player: "P4" });
  assert.equal(contactKeyAction({ key: "c", ctrlKey: true }, singles), null);
  assert.equal(contactKeyAction({ key: "c", metaKey: true }, singles), null);
  assert.equal(contactKeyAction({ key: "ArrowLeft" }, singles), null);
  assert.deepEqual(contactKeyAction({ key: "c", repeat: true }, singles), { kind: "ignore" }, "a held key decides once");
  assert.deepEqual(contactKeyAction({ key: ".", repeat: true }, singles), { kind: "step", delta: 1 }, "stepping may repeat");
});

test("Shift + letter chooses a shot label the backend lists; L saves; Shift + C never confirms", () => {
  const singles = ["P1", "P2"];
  const types = ["smash", "clear", "drop", "drive", "net_shot", "lift", "unknown"];
  assert.deepEqual(contactKeyAction({ key: "S", shiftKey: true }, singles, types), { kind: "shot", type: "smash" });
  assert.deepEqual(contactKeyAction({ key: "C", shiftKey: true }, singles, types), { kind: "shot", type: "clear" });
  assert.deepEqual(contactKeyAction({ key: "N", shiftKey: true }, singles, types), { kind: "shot", type: "net_shot" });
  assert.equal(contactKeyAction({ key: "X", shiftKey: true }, singles, types), null, "Shift + X must not reject; left to the page");
  assert.equal(contactKeyAction({ key: "K", shiftKey: true }, singles, types), null, "Shift + K still reaches play / pause");
  assert.deepEqual(contactKeyAction({ key: "S", shiftKey: true }, singles, ["clear", "unknown"]), { kind: "ignore" }, "a type the backend does not list");
  assert.deepEqual(contactKeyAction({ key: "l" }, singles, types), { kind: "label" });
  assert.deepEqual(contactKeyAction({ key: "l", repeat: true }, singles, types), { kind: "ignore" }, "a held L saves once");
  // Every backend shot type has exactly one key, and every key names a backend type.
  assert.deepEqual(Object.values(SHOT_KEYS).sort(), [...types].sort());
  assert.equal(new Set(Object.keys(SHOT_KEYS)).size, types.length);
  // The keymap row lists one entry per shot key.
  assert.equal(CONTACT_KEYS.find((k) => k.action === "keyCtShot")?.keys.length, types.length);
});

test("every contact panel key has its action in all three languages", () => {
  for (const lang of ["en", "vi", "de"] as const) {
    for (const k of [...CONTACT_KEYS.map((x) => x.action), ...IDENTITY_KEYS.map((x) => x.action), "keysIdentityTitle", "idKeysHint", "keysContactTitle", "ctKeysHint", "ctLabelChooseFirst", "ctTimingLead", "ctTiming", "tickCandidate", "tickConfirmed", "tickNote"]) {
      assert.ok(k in COPY[lang], `${lang} is missing ${k}`);
    }
  }
});

test("identity form keys: players, save once per press, interval from the preview, step and next", () => {
  const singles = ["P1", "P2"];
  assert.deepEqual(identityKeyAction({ key: "2" }, singles), { kind: "player", player: "P2" });
  assert.deepEqual(identityKeyAction({ key: "4" }, singles), { kind: "ignore" });
  assert.deepEqual(identityKeyAction({ key: "C" }, singles), { kind: "save" });
  assert.deepEqual(identityKeyAction({ key: "c", repeat: true }, singles), { kind: "ignore" });
  assert.deepEqual(identityKeyAction({ key: "i" }, singles), { kind: "in" });
  assert.deepEqual(identityKeyAction({ key: "o" }, singles), { kind: "out" });
  assert.deepEqual(identityKeyAction({ key: ",", repeat: true }, singles), { kind: "step", delta: -1 });
  assert.deepEqual(identityKeyAction({ key: "n" }, singles), { kind: "next" });
  assert.equal(identityKeyAction({ key: "s", ctrlKey: true }, singles), null);
  assert.equal(identityKeyAction({ key: "Enter" }, singles), null);
});

import { contactQuestion } from "../src/components/redesign/v-2026-12-02/feed-logic.ts";

test("Ask about this contact names time, frame, who, status and label in every language, and never a speed", () => {
  for (const lang of ["en", "vi", "de"] as const) {
    const q = contactQuestion(COPY[lang].askContactTemplate, { clock: "00:02.000", frame: 60, who: "P1", status: "S", label: "L" });
    for (const part of ["00:02.000", "60", "P1", "S", "L"]) assert.ok(q.includes(part), `${lang}: ${part}`);
    assert.doesNotMatch(q, /\{|km\/h|m\/s|speed|tốc độ|Geschwindigkeit/i);
  }
});

test("digits 5 to 9 stay in the review panels instead of switching the channel", () => {
  for (const key of ["5", "9"]) {
    assert.deepEqual(contactKeyAction({ key }, ["P1", "P2"]), { kind: "ignore" });
    assert.deepEqual(identityKeyAction({ key }, ["P1", "P2"]), { kind: "ignore" });
  }
});

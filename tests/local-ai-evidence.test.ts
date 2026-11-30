import assert from "node:assert/strict";
import test from "node:test";

import {
  courtOutline,
  countCorrectionsByType,
  formatFrameTime,
  frameAtFraction,
  frameAtTime,
  hitTestBox,
  identityCoverage,
  identitySpans,
  indexBoxesByFrame,
  intervalAround,
  markerEvents,
  activeEventIndex,
  adjacentEvent,
  rulerTicks,
  normalisePlaybackRate,
  formatPlaybackRate,
  PLAYBACK_RATES,
  transportKeyAction,
  validateIdentityDraft,
  type IdentityEvent,
  type PlayerTrack,
} from "../src/lib/local-ai/evidence.ts";

const observation = (frame: number, identity: string, x1: number, y1: number, x2: number, y2: number) => ({
  frame,
  time_s: frame / 30,
  x1,
  y1,
  x2,
  y2,
  score: 0.9,
  confirmed: true,
  identity,
  identity_status: "matched",
  identity_confidence: 0.8,
});

test("frame and time conversions clamp to the analysed frames", () => {
  assert.equal(frameAtTime(1.0, 30, 450), 30);
  assert.equal(frameAtTime(-1, 30, 450), 0);
  assert.equal(frameAtTime(100, 30, 450), 449);
  assert.equal(frameAtTime(2, 0, 450), 0);
  assert.equal(formatFrameTime(104, 30), "3.47 s · frame 104");
});

test("boxes are indexed by frame and a click picks the smallest box under the pointer", () => {
  const tracks: PlayerTrack[] = [
    { track_id: 1, confirmed: true, observations: [observation(5, "P1", 0, 0, 100, 200)] },
    { track_id: 2, confirmed: true, observations: [observation(5, "P2", 40, 40, 60, 80)] },
  ];
  const index = indexBoxesByFrame(tracks);
  assert.equal(index.get(5)?.length, 2);
  assert.equal(index.get(6), undefined);
  assert.equal(hitTestBox(index.get(5) ?? [], 50, 60)?.trackId, 2);
  assert.equal(hitTestBox(index.get(5) ?? [], 90, 150)?.trackId, 1);
  assert.equal(hitTestBox(index.get(5) ?? [], 500, 500), null);
});

test("timeline spans are fractions of the analysed duration", () => {
  const spans = identitySpans(
    [
      { status: "matched", start_frame: 0, end_frame: 9, start_s: 0, end_s: 0.3 },
      { status: "lost", start_frame: 10, end_frame: 19, start_s: 0.3, end_s: 0.6 },
    ],
    20,
  );
  assert.deepEqual(spans, [
    { startFraction: 0, endFraction: 0.5, status: "matched" },
    { startFraction: 0.5, endFraction: 1, status: "lost" },
  ]);
});

test("the court outline projects the template through the homography", () => {
  // court metres -> image pixels: x = 600 + 100 x, y = 1700 - 100 y
  const homography = [
    [100, 0, 600],
    [0, -100, 1700],
    [0, 0, 1],
  ];
  const outline = courtOutline(homography);
  assert.ok(outline);
  assert.equal(outline.length, 6);
  assert.deepEqual(outline[0], [600, 1700]);
  assert.deepEqual(outline[2], [1210, 360]);
  assert.deepEqual(outline[4], [600, 1030]);
  assert.equal(courtOutline(null), null);
  assert.equal(courtOutline([[1, 0], [0, 1]]), null);
});

test("identity drafts follow the backend rules for singles and doubles", () => {
  const base = { trackId: 1, identity: "P1", startFrame: 0, endFrame: 10 };
  assert.equal(validateIdentityDraft(base, 2, 100), null);
  assert.equal(validateIdentityDraft({ ...base, trackId: null }, 2, 100), "track");
  assert.equal(validateIdentityDraft({ ...base, identity: "P3" }, 2, 100), "identity");
  assert.equal(validateIdentityDraft({ ...base, identity: "P3" }, 4, 100), null);
  assert.equal(validateIdentityDraft({ ...base, startFrame: 20, endFrame: 10 }, 2, 100), "interval");
  assert.equal(validateIdentityDraft({ ...base, endFrame: 100 }, 2, 100), "interval");
});

test("an interval around a frame is clamped to the video", () => {
  assert.deepEqual(intervalAround(3, 15, 100), { start: 0, end: 18 });
  assert.deepEqual(intervalAround(95, 15, 100), { start: 80, end: 99 });
});

test("identity coverage counts only matched, recovered and manual frames", () => {
  const coverage = identityCoverage(
    [
      { status: "matched", start_frame: 0, end_frame: 9, start_s: 0, end_s: 0.3 },
      { status: "lost", start_frame: 10, end_frame: 19, start_s: 0.3, end_s: 0.6 },
    ],
    20,
  );
  assert.equal(coverage, 0.5);
  assert.equal(identityCoverage([], 0), null);
});

test("only identity changes appear as timeline markers", () => {
  const events: IdentityEvent[] = [
    { frame: 1, time_s: 0.03, kind: "identity_initialised", identity: "P1", track_id: 1, confidence: null, message: "" },
    { frame: 9, time_s: 0.3, kind: "identity_lost", identity: "P2", track_id: null, confidence: 0, message: "" },
  ];
  assert.deepEqual(markerEvents(events).map((event) => event.kind), ["identity_lost"]);
  assert.deepEqual(countCorrectionsByType([
    { id: "a", type: "identity", created_at: 1 },
    { id: "b", type: "identity", created_at: 2 },
    { id: "c", type: "mode", created_at: 3 },
  ]), { identity: 2, mode: 1 });
});

test("transportKeyAction maps arrows to one-frame and Shift to five-frame steps", () => {
  assert.deepEqual(transportKeyAction("ArrowLeft"), { kind: "step", delta: -1 });
  assert.deepEqual(transportKeyAction("ArrowRight"), { kind: "step", delta: 1 });
  assert.deepEqual(transportKeyAction("ArrowLeft", { shift: true }), { kind: "step", delta: -5 });
  assert.deepEqual(transportKeyAction("ArrowRight", { shift: true }), { kind: "step", delta: 5 });
});

test("transportKeyAction handles play, jump keys and ignores browser chords and other keys", () => {
  assert.deepEqual(transportKeyAction(" "), { kind: "toggle" });
  assert.deepEqual(transportKeyAction("Home"), { kind: "jump", to: "start" });
  assert.deepEqual(transportKeyAction("End"), { kind: "jump", to: "end" });
  assert.equal(transportKeyAction("ArrowLeft", { ctrl: true }), null);
  assert.equal(transportKeyAction("ArrowRight", { meta: true }), null);
  assert.equal(transportKeyAction("a"), null);
});

test("transportKeyAction maps [ and ] to event jumps and ignores chords", () => {
  assert.deepEqual(transportKeyAction("["), { kind: "event", direction: -1 });
  assert.deepEqual(transportKeyAction("]"), { kind: "event", direction: 1 });
  assert.equal(transportKeyAction("]", { ctrl: true }), null);
});

test("adjacentEvent finds the nearest event strictly before or after, regardless of order", () => {
  const events = [{ frame: 90 }, { frame: 10 }, { frame: 50 }];
  assert.deepEqual(adjacentEvent(events, 50, 1), { frame: 90 });
  assert.deepEqual(adjacentEvent(events, 50, -1), { frame: 10 });
  assert.deepEqual(adjacentEvent(events, 0, 1), { frame: 10 });
  assert.equal(adjacentEvent(events, 90, 1), null);
  assert.equal(adjacentEvent(events, 10, -1), null);
  assert.equal(adjacentEvent([], 5, 1), null);
});

test("activeEventIndex returns the latest event at or before the frame, or -1 before the first", () => {
  const events = [{ frame: 10 }, { frame: 40 }, { frame: 90 }];
  assert.equal(activeEventIndex(events, 5), -1);
  assert.equal(activeEventIndex(events, 10), 0);
  assert.equal(activeEventIndex(events, 89), 1);
  assert.equal(activeEventIndex(events, 500), 2);
  assert.equal(activeEventIndex([], 3), -1);
});

test("rulerTicks starts at frame 0 and puts every tick on a whole frame", () => {
  const ticks = rulerTicks(301, 30);
  assert.equal(ticks[0].frame, 0);
  assert.equal(ticks[0].label, "0 s");
  assert.ok(ticks.length >= 2 && ticks.length <= 9);
  for (const tick of ticks) {
    assert.ok(Number.isInteger(tick.frame));
    assert.ok(tick.fraction >= 0 && tick.fraction < 1);
  }
  assert.ok(ticks.every((tick, index) => index === 0 || tick.frame > ticks[index - 1].frame));
});

test("rulerTicks widens the step for long clips and uses decimals for short ones", () => {
  const short = rulerTicks(31, 30);
  assert.match(short[1].label, /^0\.\d s$/);
  const long = rulerTicks(30 * 3600 + 1, 30);
  assert.ok(long.length <= 9);
  assert.equal(long[1].timeS, 600);
});

test("rulerTicks returns nothing for unusable input", () => {
  assert.deepEqual(rulerTicks(1, 30), []);
  assert.deepEqual(rulerTicks(100, 0), []);
  assert.deepEqual(rulerTicks(Number.NaN, 30), []);
  assert.deepEqual(rulerTicks(100, 30, 1), []);
});

test("frameAtFraction maps a bar position to a whole frame index and clamps", () => {
  assert.equal(frameAtFraction(0, 301), 0);
  assert.equal(frameAtFraction(1, 301), 300);
  assert.equal(frameAtFraction(0.5, 301), 150);
  assert.equal(frameAtFraction(-0.2, 301), 0);
  assert.equal(frameAtFraction(1.7, 301), 300);
  assert.equal(frameAtFraction(0.3333, 100), 33);
});

test("frameAtFraction returns null for unusable input", () => {
  assert.equal(frameAtFraction(Number.NaN, 100), null);
  assert.equal(frameAtFraction(0.5, 0), null);
  assert.equal(frameAtFraction(0.5, Number.POSITIVE_INFINITY), null);
});

test("normalisePlaybackRate snaps to a slow-motion step and falls back to real time", () => {
  assert.deepEqual([...PLAYBACK_RATES], [0.25, 0.5, 1]);
  assert.equal(normalisePlaybackRate("0.5"), 0.5);
  assert.equal(normalisePlaybackRate(0.3), 0.25);
  assert.equal(normalisePlaybackRate(4), 1);
  for (const bad of [0, -1, Number.NaN, "x", null, undefined]) assert.equal(normalisePlaybackRate(bad), 1);
});

test("formatPlaybackRate only labels valid steps", () => {
  assert.equal(formatPlaybackRate(0.25), "0.25×");
  assert.equal(formatPlaybackRate(7), "1×");
});

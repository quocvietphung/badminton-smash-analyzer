import test from "node:test";
import assert from "node:assert/strict";
import { chapterSegments, chaptersVtt, eventsVtt, parseEventCue, segmentAt, segmentFill, vttTime } from "../src/lib/redesign/live/vtt.ts";
import { boxesAt, buildOverlayIndex, containFit, densityStrips, isUncertainBox, trailAt } from "../src/lib/redesign/live/overlay.ts";
import type { IdentityEvent, Rally } from "../src/lib/redesign/mock/types.ts";

// Synthetic fixtures shaped like the backend files. No real analysis data.
const fps = 30;
const rally = (index: number, sf: number, ef: number): Rally => ({
  index, start: { frame: sf, timeSec: sf / fps }, end: { frame: ef, timeSec: ef / fps }, shots: null, winner: null, shuttleCoverage: 0.5,
});

test("vttTime writes HH:MM:SS.mmm and clamps negatives", () => {
  assert.equal(vttTime(0), "00:00:00.000");
  assert.equal(vttTime(3661.2345), "01:01:01.235");
  assert.equal(vttTime(-4), "00:00:00.000");
});

test("chaptersVtt writes one cue per rally ending one frame after its last frame, safe labels", () => {
  const vtt = chaptersVtt([rally(2, 90, 149), rally(1, 0, 59)], fps, (r) => `Rally ${r.index} --> x`);
  const lines = vtt.split("\n");
  assert.equal(lines[0], "WEBVTT");
  const first = lines.indexOf("rally-1");
  assert.ok(first > 0 && first < lines.indexOf("rally-2"), "cues are in time order");
  assert.equal(lines[first + 1], "00:00:00.000 --> 00:00:02.000");
  assert.equal(lines[first + 2], "Rally 1 → x");
});

test("eventsVtt writes JSON payloads that parseEventCue reads back; foreign text is refused", () => {
  const ev: IdentityEvent = { id: "ie3", evidence: { frame: 45, timeSec: 1.5 }, player: "P3", kind: "uncertain", confidence: 0.41, trackId: 7 };
  const vtt = eventsVtt([ev], 1);
  assert.match(vtt, /00:00:01\.500 --> 00:00:02\.500/);
  const payloadLine = vtt.split("\n").find((l) => l.startsWith("{"))!;
  assert.deepEqual(parseEventCue(payloadLine), { id: "ie3", frame: 45, player: "P3", kind: "uncertain", confidence: 0.41 });
  assert.equal(parseEventCue("Rally 1"), null);
  assert.equal(parseEventCue('{"id":1}'), null);
});

test("chapterSegments fills the gaps, cuts overlaps and adds up to 100 percent", () => {
  const segs = chapterSegments([rally(1, 30, 89), rally(2, 80, 149)], 10, fps);
  assert.deepEqual(segs.map((s) => [s.kind, s.rally]), [["gap", null], ["rally", 1], ["rally", 2], ["gap", null]]);
  assert.equal(segs[2].start, 3, "the overlap is cut at the previous end");
  assert.ok(Math.abs(segs.reduce((a, s) => a + s.widthPct, 0) - 100) < 1e-9);
  assert.deepEqual(chapterSegments([], 0, fps), []);
  assert.deepEqual(chapterSegments([], 4, fps).map((s) => s.kind), ["gap"]);
});

test("segmentFill and segmentAt follow the playhead", () => {
  const seg = { start: 2, end: 4 };
  assert.equal(segmentFill(seg, 1), 0);
  assert.equal(segmentFill(seg, 3), 50);
  assert.equal(segmentFill(seg, 9), 100);
  const segs = chapterSegments([rally(1, 30, 89)], 10, fps);
  assert.equal(segmentAt(segs, 0.5), 0);
  assert.equal(segmentAt(segs, 2.5), 1);
  assert.equal(segmentAt(segs, 10), segs.length - 1);
  assert.equal(segmentAt([], 1), -1);
});

const tracks = {
  source_width: 1280, source_height: 720,
  tracks: [
    { track_id: 1, observations: [
      { frame: 0, x1: 100, y1: 200, x2: 160, y2: 360, score: 0.9, identity: "P1", identity_status: "matched", identity_confidence: 0.92 },
      { frame: 1, x1: 102, y1: 200, x2: 162, y2: 360, score: 0.9, identity: "P1", identity_status: "uncertain", identity_confidence: 0.4 },
    ] },
    { track_id: 5, observations: [
      { frame: 1, x1: 600, y1: 100, x2: 640, y2: 200, score: 0.7, identity: null, identity_status: null, identity_confidence: null },
      { frame: 2, x1: 10, y1: 10, x2: 5, y2: 20, score: 0.7, identity: "P2" },
    ] },
  ],
};
const shuttle = {
  frames: [
    { frame: 0, x: 10, y: 10, visible: true, refined: false },
    { frame: 1, x: 12, y: 11, visible: true, refined: true },
    { frame: 2, x: 14, y: 12, visible: true, refined: false },
    { frame: 3, x: null, y: null, visible: false, refined: false },
    { frame: 8, x: 40, y: 30, visible: true, refined: false },
  ],
};

test("buildOverlayIndex keeps boxes per frame, drops broken boxes and keeps unassigned tracks unassigned", () => {
  const idx = buildOverlayIndex(tracks, shuttle, 10);
  assert.equal(idx.width, 1280);
  assert.equal(boxesAt(idx, 0).length, 1);
  assert.equal(boxesAt(idx, 1).length, 2);
  assert.equal(boxesAt(idx, 2).length, 0, "a box with x2 <= x1 is dropped, never repaired");
  assert.equal(boxesAt(idx, 9).length, 0);
  const [p1, free] = boxesAt(idx, 1);
  assert.equal(p1.player, "P1");
  assert.equal(isUncertainBox(p1), true, "uncertain status is drawn as uncertain");
  assert.equal(free.player, null);
  assert.equal(isUncertainBox(free), true);
  assert.equal(isUncertainBox(boxesAt(idx, 0)[0]), false);
  assert.equal(idx.shuttle.length, 4, "invisible frames are not points");
});

test("trailAt never joins detections across a gap and leaves refined points out by default", () => {
  const idx = buildOverlayIndex(tracks, shuttle, 10);
  assert.deepEqual(trailAt(idx, 2).map((p) => p.frame), [0, 2]);
  assert.deepEqual(trailAt(idx, 2, 12, 3, true).map((p) => p.frame), [0, 1, 2]);
  assert.deepEqual(trailAt(idx, 8).map((p) => p.frame), [8], "frame 2 is 6 frames back: the trail breaks");
  assert.deepEqual(trailAt(idx, 7), [], "a gap of more than maxGap before the playhead shows no trail");
  assert.deepEqual(buildOverlayIndex(null, null, 0).shuttle, []);
});

test("containFit letterboxes like object-fit: contain", () => {
  assert.deepEqual(containFit(1280, 720, 640, 640), { scale: 0.5, dx: 0, dy: 140 });
  assert.deepEqual(containFit(0, 720, 640, 640), { scale: 0, dx: 0, dy: 0 });
});

test("densityStrips counts the share of frames with data per stream and bin", () => {
  const idx = buildOverlayIndex(tracks, shuttle, 10);
  const d = densityStrips(idx, ["P1", "P2"], 5);
  assert.deepEqual(d.P1, [1, 0, 0, 0, 0]);
  assert.deepEqual(d.P2, [0, 0, 0, 0, 0], "the broken P2 box adds nothing");
  assert.deepEqual(d.shuttle, [0.5, 0.5, 0, 0, 0.5], "refined points are not counted");
});

import { mapSegments, problemRuns, statusAt, statusShares } from "../src/lib/redesign/live/segments.ts";

const segFile = { segments: {
  P1: [{ status: "matched", start_frame: 0, end_frame: 4 }, { status: "uncertain", start_frame: 5, end_frame: 6 }, { status: "weird", start_frame: 7, end_frame: 7 }],
  P2: [{ status: "lost", start_frame: 3, end_frame: 50 }, { status: "matched", start_frame: 9, end_frame: 2 }],
  P3: [{ status: "matched", start_frame: 0, end_frame: 9 }],
} };

test("mapSegments keeps roster players, clamps runs to the clip and drops broken runs", () => {
  const s = mapSegments(segFile, ["P1", "P2"], 10);
  assert.deepEqual(Object.keys(s), ["P1", "P2"]);
  assert.deepEqual(s.P1.map((r) => r.status), ["matched", "uncertain", "other"]);
  assert.deepEqual(s.P2, [{ status: "lost", start: 3, end: 9 }], "clamped to frame 9; the end-before-start run is dropped");
  assert.deepEqual(mapSegments(null, ["P1"], 10).P1, []);
});

test("statusShares counts frames per status and leaves uncovered frames as none", () => {
  const s = mapSegments(segFile, ["P1", "P2"], 10);
  const p1 = statusShares(s.P1, 10);
  assert.equal(p1.matched, 0.5);
  assert.equal(p1.uncertain, 0.2);
  assert.equal(p1.other, 0.1);
  assert.equal(Math.round(p1.none * 10) / 10, 0.2);
  assert.equal(statusShares(s.P2, 10).lost, 0.7);
});

test("statusAt finds the run covering a frame, or null; problemRuns lists uncertain and lost runs by frame", () => {
  const s = mapSegments(segFile, ["P1", "P2"], 10);
  assert.equal(statusAt(s.P1, 0), "matched");
  assert.equal(statusAt(s.P1, 6), "uncertain");
  assert.equal(statusAt(s.P1, 9), null);
  assert.deepEqual(problemRuns(s).map((x) => [x.player, x.run.start]), [["P2", 3], ["P1", 5]]);
});

import { readFrameParam, withFrameParam, withJobParam } from "../src/lib/redesign/live/select.ts";

test("frame links read and write ?f= and keep ?job= and the hash", () => {
  assert.equal(readFrameParam("?job=abc&f=305"), 305);
  assert.equal(readFrameParam("f=0"), 0);
  assert.equal(readFrameParam("?f=-3"), null);
  assert.equal(readFrameParam("?f=12.5"), null);
  assert.equal(readFrameParam("?f=x"), null);
  assert.equal(readFrameParam(""), null);
  const job = "a".repeat(32);
  const href = `http://localhost:3002${withJobParam(`http://localhost:3002/redesign/v-2026-12-02#watch`, job)}`;
  assert.equal(withFrameParam(href, 305), `/redesign/v-2026-12-02?job=${job}&f=305#watch`);
  assert.equal(withFrameParam(`http://x/p?job=${job}&f=9#watch`, null), `/p?job=${job}#watch`);
});

test("buildOverlayIndex keeps the tracker's confirmed flag; a missing flag counts as confirmed", () => {
  const idx = buildOverlayIndex({ tracks: [{ track_id: 9, observations: [
    { frame: 0, x1: 0, y1: 0, x2: 10, y2: 10, confirmed: false },
    { frame: 1, x1: 0, y1: 0, x2: 10, y2: 10 },
  ] }] }, null, 2);
  assert.equal(boxesAt(idx, 0)[0].confirmed, false);
  assert.equal(boxesAt(idx, 1)[0].confirmed, true);
});

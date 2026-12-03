import assert from "node:assert/strict";
import test from "node:test";
import { MOCK_MATCH } from "../src/lib/redesign/mock/match.ts";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";
import {
  timecode, zoomWindow, panWindow, timeToX, xToTime, buildLanes, trackingRuns, visibleSegments, segmentAt, lateralSeries, nextPlaybackRate,
} from "../src/components/redesign/v-2026-12-01/logic.ts";

test("timecode shows minutes, seconds and the frame inside the second", () => {
  assert.equal(timecode(0, 30), "00:00:00");
  assert.equal(timecode(30, 30), "00:01:00");
  assert.equal(timecode(3561, 30), "01:58:21");
  assert.equal(timecode(-5, 30), "00:00:00");
});

test("zoomWindow keeps the anchor fixed, stays inside the clip and respects the minimum span", () => {
  const total = 312;
  const w = zoomWindow({ start: 0, end: total }, 0.5, 100, total);
  assert.ok(Math.abs(w.end - w.start - 156) < 1e-9);
  const frac = (100 - w.start) / (w.end - w.start);
  assert.ok(Math.abs(frac - 100 / total) < 1e-9);
  const tiny = zoomWindow({ start: 10, end: 20 }, 0.0001, 15, total);
  assert.equal(tiny.end - tiny.start, 4);
  const out = zoomWindow({ start: 10, end: 20 }, 100, 15, total);
  assert.deepEqual(out, { start: 0, end: total });
  const edge = zoomWindow({ start: 300, end: 312 }, 2, 312, total);
  assert.ok(edge.end <= total + 1e-9 && edge.start >= 0);
});

test("panWindow clamps to both ends", () => {
  assert.deepEqual(panWindow({ start: 10, end: 20 }, -50, 312), { start: 0, end: 10 });
  assert.deepEqual(panWindow({ start: 10, end: 20 }, 1000, 312), { start: 302, end: 312 });
});

test("timeToX and xToTime are inverse inside the window", () => {
  const win = { start: 40, end: 100 };
  for (const t of [40, 55.5, 100]) assert.ok(Math.abs(xToTime(timeToX(t, win, 600), win, 600) - t) < 1e-9);
  assert.equal(xToTime(-20, win, 600), 40);
  assert.equal(xToTime(9999, win, 600), 100);
});

test("lanes cover every rally, shot and identity event with a frame index", () => {
  const lanes = buildLanes(MOCK_MATCH);
  const byKey = Object.fromEntries(lanes.map((l) => [l.key, l]));
  assert.equal(byKey.rallies.segments.length, MOCK_MATCH.rallies.length);
  assert.equal(byKey.p1.segments.length + byKey.p2.segments.length, MOCK_MATCH.shots.length);
  assert.equal(byKey.identity.segments.length, MOCK_MATCH.identityEvents.length);
  for (const l of lanes) for (const s of l.segments) {
    assert.ok(Number.isInteger(s.frame) && s.frame >= 0);
    assert.ok(s.endSec > s.startSec);
  }
  assert.ok(byKey.p1.segments.every((s) => s.player === "P1"));
  assert.ok(byKey.p2.segments.every((s) => s.player === "P2"));
});

test("trackingRuns only marks detections below the threshold and merges close ones", () => {
  const runs = trackingRuns(MOCK_MATCH, 0.6, 0.4);
  const low = MOCK_MATCH.detections.filter((d) => d.confidence < 0.6);
  assert.ok(low.length > 0 && runs.length > 0 && runs.length <= low.length);
  for (let i = 1; i < runs.length; i++) assert.ok(runs[i].startSec - runs[i - 1].endSec > 0.4 - 1e-9);
  assert.equal(trackingRuns(MOCK_MATCH, 0, 0.4).length, 0);
});

test("visibleSegments and segmentAt", () => {
  const segs = [{ startSec: 1, endSec: 3, label: "a", frame: 30 }, { startSec: 10, endSec: 12, label: "b", frame: 300 }];
  assert.deepEqual(visibleSegments(segs, { start: 2, end: 5 }).map((s) => s.label), ["a"]);
  assert.equal(segmentAt(segs, 11)?.label, "b");
  assert.equal(segmentAt(segs, 5), null);
});

test("lateralSeries stays within 0..1 and has one point per step", () => {
  const s = lateralSeries(MOCK_MATCH, 2);
  assert.equal(s.t.length, s.p1.length);
  assert.equal(s.t.length, s.p2.length);
  assert.equal(s.t.length, Math.floor(MOCK_MATCH.durationSec / 2) + 1);
  for (const v of [...s.p1, ...s.p2]) assert.ok(v >= 0 && v <= 1);
});

test("playback rates cycle through slow-motion steps only", () => {
  assert.equal(nextPlaybackRate(1), 0.25);
  assert.equal(nextPlaybackRate(0.25), 0.5);
  assert.equal(nextPlaybackRate(0.5), 1);
  assert.equal(nextPlaybackRate(7), 1);
});

test("every copy key exists in English, Vietnamese and German and is not empty", () => {
  const keys = Object.keys(COPY.en);
  for (const lang of ["vi", "de"] as const) {
    assert.deepEqual(Object.keys(COPY[lang]).sort(), [...keys].sort(), `${lang} keys differ`);
  }
  for (const lang of ["en", "vi", "de"] as const) for (const k of keys) assert.ok(COPY[lang][k].trim().length > 0, `${lang}.${k} empty`);
});

test("the mock banner and product-rule wording exist in all languages", () => {
  assert.equal(COPY.en.mockBanner, "Mock data: design study, not an analysis result");
  assert.match(COPY.vi.mockBanner, /^Dữ liệu mô phỏng/);
  assert.match(COPY.de.mockBanner, /^Mock-Daten/);
  for (const lang of ["en", "vi", "de"] as const) {
    assert.ok(COPY[lang].unvalidated.length > 20);
    assert.ok(!/km\/h|m\/s/.test(Object.values(COPY[lang]).join(" ")), "no physical speed unit in copy");
  }
});

test("density grid counts every detection of the player exactly once", async () => {
  const { densityGrid, densityStep, stepRanges, courtPoint, rallyDuration } = await import("../src/components/redesign/v-2026-12-01/logic.ts");
  for (const p of ["P1", "P2"] as const) {
    const g = densityGrid(MOCK_MATCH, p, 6, 10);
    assert.equal(g.cells.length, 60);
    assert.equal(g.cells.reduce((a, b) => a + b, 0), MOCK_MATCH.detections.filter((d) => d.player === p).length);
    assert.equal(g.max, Math.max(...g.cells));
  }
  assert.equal(densityStep(0, 10), 0);
  assert.equal(densityStep(1, 100), 1);
  assert.equal(densityStep(100, 100), 4);
  assert.equal(densityStep(51, 100), 3);
  const ranges = stepRanges(100);
  assert.deepEqual(ranges.map((r) => [r.from, r.to]), [[1, 25], [26, 50], [51, 75], [76, 100]]);
  assert.deepEqual(courtPoint(2, -1), { x: 61, y: 0 });
  const r = MOCK_MATCH.rallies[0];
  assert.ok(rallyDuration(r) > 0);
});

test("ensureVisible only moves the window when the playhead is outside it", async () => {
  const { ensureVisible } = await import("../src/components/redesign/v-2026-12-01/logic.ts");
  const w = { start: 50, end: 80 };
  assert.equal(ensureVisible(w, 60, 312), w);
  const right = ensureVisible(w, 120, 312);
  assert.ok(120 >= right.start && 120 <= right.end && Math.abs(right.end - right.start - 30) < 1e-9);
  const left = ensureVisible(w, 1, 312);
  assert.equal(left.start, 0);
  const end = ensureVisible(w, 312, 312);
  assert.equal(end.end, 312);
});

test("positionsAt returns the last detection at or before the frame and null before the first", async () => {
  const { positionsAt, eventFrames } = await import("../src/components/redesign/v-2026-12-01/logic.ts");
  const at = positionsAt(MOCK_MATCH, 100);
  assert.ok(at.P1 && at.P2);
  assert.ok(at.P1!.frame <= 100 && 100 - at.P1!.frame < 6);
  assert.ok(positionsAt(MOCK_MATCH, -1).P1 === null);
  const frames = eventFrames(MOCK_MATCH);
  assert.deepEqual(frames, [...new Set(frames)].sort((a, b) => a - b));
  assert.ok(frames.length >= MOCK_MATCH.shots.length);
});

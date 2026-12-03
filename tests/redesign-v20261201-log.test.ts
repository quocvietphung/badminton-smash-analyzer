import assert from "node:assert/strict";
import test from "node:test";
import { MOCK_MATCH } from "../src/lib/redesign/mock/match.ts";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";
import { LOW_CONFIDENCE, filterDetections, filterShots, lowConfidenceShare, nextRowIndex, rowNearFrame } from "../src/components/redesign/v-2026-12-01/log-logic.ts";

test("filters narrow by player and by low confidence without mutating the mock", () => {
  const all = filterDetections(MOCK_MATCH, { player: "all", lowOnly: false });
  assert.equal(all.length, MOCK_MATCH.detections.length);
  const p1 = filterDetections(MOCK_MATCH, { player: "P1", lowOnly: false });
  assert.ok(p1.length > 0 && p1.every((d) => d.player === "P1"));
  const low = filterDetections(MOCK_MATCH, { player: "all", lowOnly: true });
  assert.ok(low.every((d) => d.confidence < LOW_CONFIDENCE));
  assert.ok(low.length < all.length);
  const shots = filterShots(MOCK_MATCH, { player: "P2", lowOnly: false });
  assert.ok(shots.length > 0 && shots.every((x) => x.player === "P2"));
  assert.equal(MOCK_MATCH.detections.length, all.length);
});

test("nextRowIndex clamps at both ends and handles an empty list", () => {
  assert.equal(nextRowIndex(0, "ArrowUp", 5), 0);
  assert.equal(nextRowIndex(4, "ArrowDown", 5), 4);
  assert.equal(nextRowIndex(2, "PageDown", 100), 12);
  assert.equal(nextRowIndex(95, "PageDown", 100), 99);
  assert.equal(nextRowIndex(5, "PageUp", 100), 0);
  assert.equal(nextRowIndex(3, "Home", 10), 0);
  assert.equal(nextRowIndex(3, "End", 10), 9);
  assert.equal(nextRowIndex(3, "a", 10), 3);
  assert.equal(nextRowIndex(0, "ArrowDown", 0), -1);
});

test("rowNearFrame finds the closest row in a sorted frame list", () => {
  const frames = [10, 20, 40, 80];
  assert.equal(rowNearFrame(frames, 0), 0);
  assert.equal(rowNearFrame(frames, 21), 1);
  assert.equal(rowNearFrame(frames, 31), 2);
  assert.equal(rowNearFrame(frames, 1000), 3);
  assert.equal(rowNearFrame([], 5), -1);
});

test("lowConfidenceShare is null for no rows and a fraction otherwise", () => {
  assert.equal(lowConfidenceShare([]), null);
  const share = lowConfidenceShare(MOCK_MATCH.detections);
  assert.ok(share != null && share >= 0 && share <= 1);
});

test("every detection and shot row has a time and a frame index", () => {
  for (const d of MOCK_MATCH.detections) assert.ok(Number.isInteger(d.frame) && d.timeSec >= 0);
  for (const sh of MOCK_MATCH.shots) assert.ok(Number.isInteger(sh.evidence.frame));
});

test("log copy keys exist in English, Vietnamese and German", () => {
  const keys = Object.keys(COPY.en).filter((k) => k.startsWith("log") || k === "navLog");
  assert.ok(keys.length >= 20);
  for (const lang of ["vi", "de"] as const) for (const k of keys) assert.ok(COPY[lang][k]?.trim().length > 0, `${lang}.${k}`);
});

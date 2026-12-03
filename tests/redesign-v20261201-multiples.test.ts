import assert from "node:assert/strict";
import test from "node:test";
import { MOCK_MATCH } from "../src/lib/redesign/mock/match.ts";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";
import { rallySparkline, sparkPeak, sparkPoints } from "../src/components/redesign/v-2026-12-01/logic.ts";

test("rallySparkline returns the requested number of points drawn from the rally's bins", () => {
  for (const r of MOCK_MATCH.rallies) {
    const v = rallySparkline(MOCK_MATCH, r, 24);
    assert.equal(v.length, 24);
    assert.ok(v.every((n) => Number.isFinite(n) && n >= 0));
    assert.ok(Math.max(...v) <= Math.max(...MOCK_MATCH.activityBins));
  }
});

test("the peak of the resampled series is the peak of the underlying bins", () => {
  const r = MOCK_MATCH.rallies[0];
  const binSec = MOCK_MATCH.durationSec / MOCK_MATCH.activityBins.length;
  const a = Math.floor(r.start.timeSec / binSec), b = Math.ceil(r.end.timeSec / binSec);
  const raw = Math.max(...MOCK_MATCH.activityBins.slice(a, Math.max(a + 1, b)));
  assert.equal(sparkPeak(rallySparkline(MOCK_MATCH, r, 24))?.value, raw);
});

test("sparkPoints maps onto the box with a shared maximum and handles empty and flat series", () => {
  assert.equal(sparkPoints([], 100, 40, 1), "");
  const pts = sparkPoints([0, 5, 10], 100, 40, 10, 2).split(" ").map((p) => p.split(",").map(Number));
  assert.deepEqual(pts[0], [2, 38]);
  assert.deepEqual(pts[2], [98, 2]);
  assert.ok(pts[1][1] > pts[2][1] && pts[1][1] < pts[0][1]);
  const flat = sparkPoints([0, 0], 100, 40, 0, 2);
  assert.equal(flat, "2.0,38.0 98.0,38.0");
  assert.equal(sparkPeak([]), null);
  assert.deepEqual(sparkPeak([1, 3, 2]), { index: 1, value: 3 });
});

test("multiples copy exists in all languages and never claims a physical speed", () => {
  for (const lang of ["en", "vi", "de"] as const) {
    for (const k of ["tileMultiples", "tileMultiplesNote", "multiplesPeak", "unitPxFrame", "multiplesNoData"]) assert.ok(COPY[lang][k]?.trim().length > 0, `${lang}.${k}`);
    assert.doesNotMatch(COPY[lang].unitPxFrame, /km\/h|m\/s/);
  }
});

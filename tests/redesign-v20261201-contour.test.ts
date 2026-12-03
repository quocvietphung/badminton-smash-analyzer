import assert from "node:assert/strict";
import test from "node:test";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";
import { CONTOUR_LEVELS, contourPaths, smoothedDensity } from "../src/components/redesign/v-2026-12-01/contour-logic.ts";
import { MOCK_MATCH } from "../src/lib/redesign/mock/match.ts";
import type { MockMatch } from "../src/lib/redesign/mock/types.ts";

test("smoothed density peaks at exactly 1 and counts the player's detections", () => {
  for (const p of ["P1", "P2"] as const) {
    const g = smoothedDensity(MOCK_MATCH, p, 24, 40);
    assert.equal(Math.max(...g.values), 1);
    assert.ok(Math.min(...g.values) >= 0);
    assert.equal(g.n, MOCK_MATCH.detections.filter((d) => d.player === p).length);
  }
});

test("contours exist for every level, stay inside the court drawing, and nest by area", () => {
  const paths = contourPaths(MOCK_MATCH, "P1");
  assert.equal(paths.length, CONTOUR_LEVELS.length);
  for (const p of paths) {
    assert.ok(p.rings >= 1, `level ${p.level}`);
    for (const m of p.d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) {
      assert.ok(Number(m[1]) >= -0.5 && Number(m[1]) <= 61.5, `x ${m[1]}`);
      assert.ok(Number(m[2]) >= -0.5 && Number(m[2]) <= 134.5, `y ${m[2]}`);
    }
  }
  assert.ok(paths[0].d.length >= paths[3].d.length, "lower levels enclose more");
});

test("no detections gives no contours instead of an invented shape", () => {
  const empty = { ...MOCK_MATCH, detections: [] } as MockMatch;
  assert.deepEqual(contourPaths(empty, "P1"), []);
  assert.equal(smoothedDensity(empty, "P2", 24, 40).peak, 0);
});

test("contour copy exists in English, Vietnamese and German and states the scale", () => {
  for (const lang of ["en", "vi", "de"] as const) {
    for (const k of ["densityTabBins", "densityTabContours", "densityViews", "contourNote", "contourPeak", "contourDetections"]) assert.ok(COPY[lang][k]?.trim().length > 0, `${lang}.${k}`);
    assert.match(COPY[lang].contourNote, /15/);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { buildSheet } from "../src/components/redesign/v-2026-12-02/sheet-logic.ts";
import { COPY } from "../src/components/redesign/v-2026-12-02/copy.ts";
import type { ContactRow } from "../src/lib/redesign/live/contacts.ts";

// Synthetic view-model values (no real analysis data).
const m = {
  fps: 30, frameCount: 600, durationSec: 20,
  rallies: [
    { index: 2, start: { frame: 300, timeSec: 10 }, end: { frame: 449, timeSec: 14.97 }, shots: null, winner: null, shuttleCoverage: 0.8, origin: "automatic" as const },
    { index: 1, start: { frame: 32, timeSec: 1.07 }, end: { frame: 236, timeSec: 7.87 }, shots: null, winner: null, shuttleCoverage: 0, origin: "person" as const, coverageUnknown: true },
  ],
  identityEvents: [
    { id: "e2", evidence: { frame: 300, timeSec: 10 }, player: "P2" as const, kind: "uncertain" as const, confidence: 0.4 },
    { id: "e1", evidence: { frame: 0, timeSec: 0 }, player: "P1" as const, kind: "initialised" as const, confidence: 1 },
  ],
};
const rows: ContactRow[] = [
  { id: "c1", frame: 60, timeSec: 2, player: "P1", trackId: 1, status: "confirmed", source: "heuristic", evidence: null, shot: { type: "smash", source: "manual", estimate: "drop", flags: [], rallyId: "r1", hitFrame: 58 } },
  { id: "c2", frame: 95, timeSec: 3.17, player: null, trackId: null, status: "rejected", source: "heuristic", evidence: null, shot: null },
];

test("the match sheet lists rallies in order with who set them, never filling an unknown share", () => {
  const s = buildSheet(m, rows);
  assert.deepEqual(s.rallies.map((r) => [r.ordinal, r.startFrame, r.setBy, r.shuttleShare]), [[1, 32, "person", null], [2, 300, "automatic", 0.8]]);
  assert.equal(s.rallies[0].startSec, 32 / 30);
  assert.equal(s.rallies[1].lengthSec, 150 / 30);
});

test("contacts keep a person's label, hit frame and decision; identity events list only those to review", () => {
  const s = buildSheet(m, rows);
  assert.deepEqual(s.contacts![0], { frame: 60, timeSec: 2, player: "P1", status: "confirmed", manual: false, label: "smash", labelSource: "manual", hitFrame: 58 });
  assert.deepEqual(s.contacts![1], { frame: 95, timeSec: 3.17, player: null, status: "rejected", manual: false, label: null, labelSource: "none", hitFrame: null });
  assert.deepEqual(s.toReview, [{ frame: 300, timeSec: 10, player: "P2", kind: "uncertain" }]);
  assert.equal(buildSheet(m, null).contacts, null, "without the match document the section is Unavailable");
});

test("the sheet's words exist in three languages and claim no speed", () => {
  const keys = Object.keys(COPY.en).filter((k) => k.startsWith("sheet"));
  assert.ok(keys.length >= 15);
  for (const lang of ["vi", "de"] as const) for (const k of keys) assert.ok(k in COPY[lang], `${lang} is missing ${k}`);
  for (const lang of ["en", "vi", "de"] as const) for (const k of keys) assert.doesNotMatch(COPY[lang][k], /km\/h|m\/s/);
});

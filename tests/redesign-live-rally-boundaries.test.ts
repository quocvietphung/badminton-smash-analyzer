import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildBoundaryPayload, coverShare, detectedFrameSet, detectedShare, newRallyDraft, parseMatchRallies, rallyOrigin,
  savedBoundaries, wouldSupersede,
} from "../src/lib/redesign/live/rally-boundaries.ts";
import { framesPerPixel, frameShare, moveRegion, regionWindow } from "../src/lib/redesign/live/region.ts";

// A synthetic match-document rally block shaped like backend/app/analytics/match.py output (no real analysis data).
const doc = {
  schema: "smashlab.match/v1",
  rallies: {
    status: "candidate", validated: false, method: "contact_sequence",
    items: [
      { id: "r2", index: 2, start_frame: 300, end_frame: 420, status: "confirmed", source: "manual", validated: true, evidence: { shuttle_coverage: null, contacts: null }, contacts: 0 },
      { id: "r1", index: 1, start_frame: 30, end_frame: 180, status: "candidate", source: "contact_sequence", validated: false, evidence: { shuttle_coverage: 0.82, contacts: 4 }, contacts: 4 },
      { id: "bad", index: 3, start_frame: 500, end_frame: 450, status: "candidate", source: "contact_sequence" },
      { id: "r4", index: 4, start_frame: 600, end_frame: 700, status: "confirmed", source: "shuttle_runs", validated: true, evidence: { shuttle_coverage: 1.7 } },
      { id: "r5", index: 5, start_frame: 800, end_frame: 900, status: "weird", source: "other" },
    ],
  },
};

test("match rallies are read, sorted, and inconsistent items are dropped, not repaired", () => {
  const m = parseMatchRallies(doc);
  assert.ok(m);
  assert.equal(m.method, "contact_sequence");
  assert.deepEqual(m.items.map((r) => r.startFrame), [30, 300, 600, 800]);
  assert.equal(m.items[0].shuttleCoverage, 0.82);
  assert.equal(m.items[0].contacts, 4);
  assert.equal(m.items[1].shuttleCoverage, null, "a person's boundary has no shuttle share from the backend");
  assert.equal(rallyOrigin(m.items[1]), "person");
  assert.equal(m.items[1].validated, true);
});

test("only a manual source counts as a person's confirmation; unknown values read as cautious", () => {
  const m = parseMatchRallies(doc)!;
  const r4 = m.items.find((r) => r.index === 4)!;
  assert.equal(r4.status, "uncertain", "confirmed without source manual is not trusted");
  assert.equal(r4.validated, false);
  assert.equal(r4.shuttleCoverage, 1, "share is clamped to 0..1");
  const r5 = m.items.find((r) => r.index === 5)!;
  assert.equal(r5.status, "uncertain");
  assert.equal(rallyOrigin(r5), "automatic");
});

test("no rally block gives null", () => {
  assert.equal(parseMatchRallies(null), null);
  assert.equal(parseMatchRallies({}), null);
  assert.equal(parseMatchRallies({ rallies: { items: "x" } }), null);
});

test("payload mirrors the backend's rally_boundary validation", () => {
  assert.deepEqual(buildBoundaryPayload({ rallyIndex: 1, start: 30, end: 200, note: "  late serve " }, 1000), {
    ok: true, payload: { type: "rally_boundary", rally_index: 1, start_frame: 30, end_frame: 200, note: "late serve" },
  });
  assert.deepEqual(buildBoundaryPayload({ rallyIndex: null, start: 0, end: 1, note: "" }, 1000), {
    ok: true, payload: { type: "rally_boundary", start_frame: 0, end_frame: 1 },
  });
  assert.deepEqual(buildBoundaryPayload({ rallyIndex: null, start: 10, end: 10, note: "" }, 1000), { ok: false, problem: "interval" });
  assert.deepEqual(buildBoundaryPayload({ rallyIndex: null, start: 10, end: 1000, note: "" }, 1000), { ok: false, problem: "interval" });
  assert.deepEqual(buildBoundaryPayload({ rallyIndex: null, start: -1, end: 5, note: "" }, 1000), { ok: false, problem: "interval" });
  assert.deepEqual(buildBoundaryPayload({ rallyIndex: null, start: 1.5, end: 5, note: "" }, 1000), { ok: false, problem: "interval" });
  assert.deepEqual(buildBoundaryPayload({ rallyIndex: 0, start: 1, end: 5, note: "" }, 1000), { ok: false, problem: "index" });
  assert.deepEqual(buildBoundaryPayload({ rallyIndex: null, start: 1, end: 5, note: "x".repeat(281) }, 1000), { ok: false, problem: "note" });
});

test("supersede preview follows the backend's more-than-half rule on automatic candidates only", () => {
  const m = parseMatchRallies(doc)!;
  assert.equal(coverShare({ startFrame: 30, endFrame: 180 }, { startFrame: 30, endFrame: 105 }), 76 / 151);
  assert.deepEqual(wouldSupersede(m.items, { start: 30, end: 105 }).map((r) => r.index), [1]);
  assert.deepEqual(wouldSupersede(m.items, { start: 30, end: 100 }).map((r) => r.index), [], "70 of 151 frames is not more than half");
  assert.deepEqual(wouldSupersede(m.items, { start: 300, end: 420 }).map((r) => r.index), [], "a person's rally is never superseded");
  assert.deepEqual(wouldSupersede(m.items, { start: 50, end: 50 }), []);
});

test("saved boundaries are the rally_boundary entries with frames", () => {
  const entries = [
    { id: "a", type: "identity", start_frame: 1, end_frame: 2 },
    { id: "b", type: "rally_boundary", start_frame: 30, end_frame: 90 },
    { id: "c", type: "rally_boundary", start_frame: null, end_frame: 90 },
  ];
  assert.deepEqual(savedBoundaries(entries).map((e) => e.id), ["b"]);
});

test("detected shuttle share counts detections only and is null when frames are not loaded", () => {
  const set = detectedFrameSet({ shuttle: [
    { frame: 10, x: 1, y: 1, refined: false }, { frame: 11, x: 1, y: 1, refined: true }, { frame: 12, x: 1, y: 1, refined: false },
  ] });
  assert.deepEqual([...set!].sort(), [10, 12]);
  assert.equal(detectedShare(set, 10, 13), 0.5);
  assert.equal(detectedShare(null, 10, 13), null);
  assert.equal(detectedShare(set, 13, 10), null);
});

test("a new rally draft starts at the playhead and lasts one second inside the video", () => {
  assert.deepEqual(newRallyDraft(100, 30, 1000), { start: 100, end: 130 });
  assert.deepEqual(newRallyDraft(990, 30, 1000), { start: 990, end: 999 });
  assert.deepEqual(newRallyDraft(999, 30, 1000), { start: 998, end: 999 });
  assert.equal(newRallyDraft(0, 30, 1), null);
});

test("moving a region edge stays inside the video and keeps the minimum length", () => {
  assert.deepEqual(moveRegion({ start: 30, end: 180 }, "start", -10, 899), { start: 20, end: 180 });
  assert.deepEqual(moveRegion({ start: 30, end: 180 }, "start", -100, 899), { start: 0, end: 180 });
  assert.deepEqual(moveRegion({ start: 30, end: 180 }, "end", 900, 899), { start: 30, end: 899 });
  assert.deepEqual(moveRegion({ start: 30, end: 180 }, "start", 400, 899), { start: 179, end: 180 }, "snaps one frame before the end");
  assert.deepEqual(moveRegion({ start: 30, end: 180 }, "end", -400, 899), { start: 30, end: 31 });
  assert.deepEqual(moveRegion({ start: 30, end: 180 }, "end", 2.6, 899), { start: 30, end: 183 }, "frames are integers");
});

test("moving the whole region clamps the delta so its length is kept (as wavesurfer's plain drag)", () => {
  assert.deepEqual(moveRegion({ start: 30, end: 180 }, "both", -100, 899), { start: 0, end: 150 });
  assert.deepEqual(moveRegion({ start: 800, end: 880 }, "both", 100, 899), { start: 819, end: 899 });
});

test("strip window and pixel conversions", () => {
  assert.deepEqual(regionWindow({ start: 30, end: 180 }, 90, 899), { start: 0, end: 270 });
  assert.equal(framesPerPixel({ start: 0, end: 299 }, 600), 0.5);
  assert.equal(framesPerPixel({ start: 0, end: 299 }, 0), 0);
  assert.equal(frameShare(150, { start: 0, end: 299 }), 0.5);
  assert.equal(frameShare(-5, { start: 0, end: 299 }), 0);
});

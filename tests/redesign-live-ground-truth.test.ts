import { test } from "node:test";
import assert from "node:assert/strict";
import { groundTruthFrom, groundTruthName } from "../src/lib/redesign/live/ground-truth.ts";

// A synthetic match document shaped like backend/app/analytics/match.py output (no real analysis data).
function doc(extra: Record<string, unknown> = {}) {
  return {
    schema: "smashlab.match/v1", fps: 30, players: ["P1", "P2"],
    positions: { series: {} }, summary: {}, speed: {}, court: {},
    contacts: { items: [{ frame: 60, status: "confirmed" }, { frame: 120, status: "candidate" }, { frame: 200, status: "rejected" }, { frame: 260, status: "rejected" }] },
    rallies: { items: [
      { id: "r1", index: 1, start_frame: 30, end_frame: 180, status: "confirmed", source: "manual" },
      { id: "r2", index: 2, start_frame: 240, end_frame: 400, status: "candidate", source: "contact_sequence" },
    ] },
    shots: { items: [
      { id: "s1", frame: 60, time_s: 2, player: "P1", contact_status: "confirmed", type: "smash", type_source: "manual", evidence_source: "shuttle_turn", hit_frame: 58, trajectory: { best_guess_label: "drop" } },
      { id: "s2", frame: 120, time_s: 4, player: "P2", contact_status: "candidate", type: "clear", type_source: "trajectory_estimate", evidence_source: "shuttle_turn" },
      { id: "s3", frame: 200, time_s: 6.67, player: null, contact_status: "rejected", type: "unknown", type_source: "none", evidence_source: "shuttle_turn" },
    ] },
    annotations: { unmatched: [], transferred: [], rule: "nearest within window" },
    ...extra,
  };
}

test("only a person's decisions become labels, and the summary counts them", () => {
  const r = groundTruthFrom(doc(), "a".repeat(32), "2026-12-02T10:00:00.000Z")!;
  assert.equal(r.payload.schema, "smashlab.ground-truth/v1");
  assert.deepEqual(r.payload.confirmed_rally_boundaries, [{ start_frame: 30, end_frame: 180, set_by: "person" }]);
  const [s1, s2, s3] = r.payload.shots;
  assert.equal(s1.shot_type, "smash");
  assert.equal(s1.label_source, "manual");
  assert.equal(s1.hit_frame, 58);
  assert.equal(s1.hit_time_s, 58 / 30);
  assert.equal(s1.trajectory_estimate?.label_kind, "trajectory_estimate_unverified");
  assert.equal(s2.shot_type, null, "an estimate is never written as a label");
  assert.equal(s2.hit_frame, null);
  assert.equal(s3.contact_status, "rejected");
  assert.deepEqual(r.summary, { rallies: 1, confirmed: 1, candidates: 1, rejected: 2, labels: 1, hitFrames: 1 }, "rejections come from the contact list, as the backend builds no shot on them");
});

test("a document without annotations still exports; a malformed one gives null", () => {
  const { annotations: _a, ...rest } = doc();
  void _a;
  const r = groundTruthFrom(rest, "b".repeat(32), "2026-12-02T10:00:00.000Z")!;
  assert.deepEqual(r.payload.unmatched_annotations, []);
  assert.equal(groundTruthFrom({ ...doc(), schema: "other" }, "x", "t"), null);
  assert.equal(groundTruthFrom(null, "x", "t"), null);
  assert.equal(groundTruthFrom({ ...doc(), fps: 0 }, "x", "t"), null);
});

test("the file is named as the studio names it", () => {
  assert.equal(groundTruthName("c".repeat(32)), `smashlab-ground-truth-${"c".repeat(32)}.json`);
});

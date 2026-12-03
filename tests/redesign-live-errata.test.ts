import test from "node:test";
import assert from "node:assert/strict";
import { buildLedger, countByKind, describeAll, describeCorrection, REVIEW_KINDS } from "../src/lib/redesign/live/errata.ts";
import type { IdentityEvent } from "../src/lib/redesign/mock/types.ts";
import type { CorrectionEntry } from "../src/lib/redesign/live/corrections.ts";

const ev = (id: string, frame: number, kind: IdentityEvent["kind"], trackId: number | null = 2): IdentityEvent => ({
  id, evidence: { frame, timeSec: frame / 30 }, player: "P2", kind, confidence: 0.4, trackId,
});

test("ledger: only uncertain and switch events ask for a person, sorted by frame", () => {
  assert.ok(REVIEW_KINDS.has("uncertain") && REVIEW_KINDS.has("swap_candidate") && !REVIEW_KINDS.has("lost"));
  const l = buildLedger([ev("b", 450, "swap_candidate"), ev("a", 300, "uncertain"), ev("c", 100, "lost"), ev("d", 10, "initialised")], []);
  assert.deepEqual(l.open.map((x) => x.event.id), ["a", "b"]);
  assert.equal(l.resolved.length, 0);
});

test("ledger: a saved identity correction over the track and frame resolves the event; the last one wins", () => {
  const entries: CorrectionEntry[] = [
    { id: "1", type: "identity", track_id: 2, identity: "P1", start_frame: 290, end_frame: 310 },
    { id: "2", type: "identity", track_id: 2, identity: "P2", start_frame: 295, end_frame: 305 },
    { id: "3", type: "identity", track_id: 9, identity: "P1", start_frame: 440, end_frame: 460 },
  ];
  const l = buildLedger([ev("a", 300, "uncertain"), ev("b", 450, "swap_candidate")], entries);
  assert.deepEqual(l.resolved.map((x) => [x.event.id, x.correction?.id]), [["a", "2"]]);
  assert.deepEqual(l.open.map((x) => x.event.id), ["b"]); // another track does not cover it
});

test("ledger: an event without a tracker id cannot be corrected and is listed apart", () => {
  const l = buildLedger([ev("a", 300, "uncertain", null)], []);
  assert.equal(l.open.length, 0);
  assert.deepEqual(l.uncorrectable.map((x) => x.event.id), ["a"]);
});

test("describe: every backend correction type becomes a ledger line with its frames", () => {
  const all = describeAll([
    { id: "h", type: "hit_frame", frame: 60, hit_frame: 58, created_at: 6 },
    { id: "i", type: "identity", track_id: 2, identity: "P3", start_frame: 290, end_frame: 310, note: "  back court  ", created_at: 1 },
    { id: "r", type: "rally_boundary", start_frame: 32, end_frame: 236, rally_index: 1, created_at: 2 },
    { id: "c", type: "contact_review", frame: 60, decision: "confirmed", player: "P1", created_at: 3 },
    { id: "l", type: "shot_label", frame: 130, shot_type: "smash", created_at: 4 },
    { id: "m", type: "mode", mode: "doubles", created_at: 5 },
    { id: "k", type: "court_calibration", created_at: 7 },
    { id: "x", type: "future_kind", frame: 12, created_at: 8 },
  ]);
  assert.deepEqual(all.map((e) => [e.id, e.kind, e.order]), [
    ["i", "identity", 1], ["r", "rally", 2], ["c", "contact", 3], ["l", "label", 4], ["m", "mode", 5], ["h", "hit", 6], ["k", "court", 7], ["x", "other", 8],
  ]);
  const [i, r, c, l, m, h, , x] = all;
  assert.deepEqual([i.frame, i.last, i.player, i.detail.track, i.note], [290, 310, "P3", 2, "back court"]);
  assert.deepEqual([r.frame, r.last, r.detail.rallyIndex], [32, 236, 1]);
  assert.deepEqual([c.frame, c.player, c.detail.decision], [60, "P1", "confirmed"]);
  assert.deepEqual([l.frame, l.player, l.detail.shotType], [130, null, "smash"]);
  assert.deepEqual([m.frame, m.detail.mode], [null, "doubles"]);
  assert.deepEqual([h.frame, h.detail.hitFrame], [60, 58]);
  assert.deepEqual([x.frame, x.detail.type], [12, "future_kind"]);
  assert.deepEqual(countByKind(all), { identity: 1, rally: 1, contact: 1, label: 1, mode: 1, hit: 1, court: 1, other: 1 });
});

test("describe: malformed values become null, never a made-up frame or player", () => {
  const e = describeCorrection({ id: "z", type: "identity", identity: "P9", start_frame: -3, end_frame: 1.5, note: "   " }, 1);
  assert.deepEqual([e.frame, e.last, e.player, e.note], [null, null, null, null]);
});

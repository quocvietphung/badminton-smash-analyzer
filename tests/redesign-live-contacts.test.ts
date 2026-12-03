import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildContactReview, buildHitFrame, buildShotLabel, contactCounts, contactsAt, hitOffset, hitTiming, reviewSummary, contactNear, filterContacts, nextOpen, parseMatchContacts,
} from "../src/lib/redesign/live/contacts.ts";
import { feedItems, filterFeed } from "../src/components/redesign/v-2026-12-02/feed-logic.ts";

// Synthetic match-document blocks shaped like backend/app/analytics/match.py output (no real analysis data).
const doc = {
  schema: "smashlab.match/v1", fps: 30, players: ["P1", "P2"],
  contacts: {
    method: "shuttle_turn", status: "candidate", validated: false, dedupe_window_frames: 6, turns_without_player: 1,
    items: [
      { id: "c2", frame: 120, time_s: 4.0, player: "P2", track_id: 2, status: "confirmed", source: "heuristic", validated: true,
        evidence: { turn_deg: 140.5, step_before_px: 22, step_after_px: 30, distance_to_player_px: 41, shuttle_confidence: 0.9, identity_status: "matched", interpolated_neighbours: 0 } },
      { id: "c1", frame: 60, time_s: 2.0, player: "P1", track_id: 1, status: "candidate", source: "heuristic", validated: false, evidence: null },
      { id: "c3", frame: 200, player: null, status: "rejected", source: "heuristic" },
      { id: "m1", frame: 300, time_s: 10, player: "P1", status: "confirmed", source: "manual", evidence: null },
      { id: "bad", frame: 12.5, status: "candidate" },
    ],
  },
  shots: {
    types: ["smash", "clear", "drop", "drive", "net_shot", "lift", "unknown"],
    items: [
      { id: "s1", contact_id: "c1", frame: 60, type: "clear", type_source: "trajectory_estimate", rally_id: "r1", flags: [], trajectory: { best_guess_label: "clear" } },
      { id: "s2", contact_id: "c2", frame: 120, type: "smash", type_source: "manual", rally_id: "r1", flags: ["same_player_twice"], trajectory: { best_guess_label: "drop" }, hit_frame: 118 },
    ],
  },
};

test("contacts are read with their shots, sorted, and items without a whole frame dropped", () => {
  const m = parseMatchContacts(doc)!;
  assert.deepEqual(m.rows.map((r) => r.id), ["c1", "c2", "c3", "m1"]);
  assert.equal(m.window, 6);
  assert.deepEqual(m.players, ["P1", "P2"]);
  const c2 = m.rows[1];
  assert.equal(c2.evidence?.turnDeg, 140.5);
  assert.deepEqual(c2.shot, { type: "smash", source: "manual", estimate: "drop", flags: ["same_player_twice"], rallyId: "r1", hitFrame: 118 });
  assert.equal(m.rows[0].shot?.hitFrame, null);
  assert.equal(m.rows[0].shot?.source, "trajectory_estimate");
  assert.equal(m.rows[2].shot, null);
  assert.equal(m.rows[2].timeSec, 200 / 30, "time falls back to frame / fps");
  assert.equal(m.rows[3].source, "manual");
});

test("no contact block gives null; missing lists fall back to the backend defaults", () => {
  assert.equal(parseMatchContacts({}), null);
  const m = parseMatchContacts({ fps: 25, contacts: { items: [] } })!;
  assert.deepEqual(m.players, ["P1", "P2"]);
  assert.ok(m.types.includes("net_shot"));
  assert.equal(m.window, 1);
});

test("filters, counts and the next open candidate", () => {
  const rows = parseMatchContacts(doc)!.rows;
  assert.deepEqual(contactCounts(rows), { all: 4, open: 1, confirmed: 2, rejected: 1 });
  assert.deepEqual(filterContacts(rows, "open").map((r) => r.id), ["c1"]);
  assert.equal(nextOpen(rows, 60)?.id, "c1", "wraps to the first open candidate");
  assert.equal(nextOpen(rows.filter((r) => r.status !== "candidate"), 0), null);
});

test("contact review payloads mirror the backend's checks", () => {
  const players = ["P1", "P2"];
  assert.deepEqual(buildContactReview({ frame: 60, decision: "confirmed", player: "P2" }, 900, players), { ok: true, payload: { type: "contact_review", frame: 60, decision: "confirmed", player: "P2" } });
  assert.deepEqual(buildContactReview({ frame: 60, decision: "rejected", player: "P2" }, 900, players), { ok: true, payload: { type: "contact_review", frame: 60, decision: "rejected" } }, "a rejection names no player");
  assert.deepEqual(buildContactReview({ frame: 60, decision: "added", player: null }, 900, players), { ok: false, problem: "player" });
  assert.deepEqual(buildContactReview({ frame: 60, decision: "added", player: "P3" }, 900, players), { ok: false, problem: "player" });
  assert.deepEqual(buildContactReview({ frame: 900, decision: "confirmed", player: null }, 900, players), { ok: false, problem: "frame" });
  assert.deepEqual(buildContactReview({ frame: 5, decision: "confirmed", player: null, note: "x".repeat(281) }, 900, players), { ok: false, problem: "note" });
});

test("shot label payloads accept only the listed types", () => {
  const types = parseMatchContacts(doc)!.types;
  assert.deepEqual(buildShotLabel({ frame: 120, shotType: "drop", player: null }, 900, ["P1", "P2"], types), { ok: true, payload: { type: "shot_label", frame: 120, shot_type: "drop" } });
  assert.deepEqual(buildShotLabel({ frame: 120, shotType: "serve", player: null }, 900, ["P1", "P2"], types), { ok: false, problem: "type" });
  assert.deepEqual(buildShotLabel({ frame: 120, shotType: "lift", player: "P4" }, 900, ["P1", "P2"], types), { ok: false, problem: "player" });
});

test("a contact near a frame is found within the backend's window", () => {
  const rows = parseMatchContacts(doc)!.rows;
  assert.equal(contactNear(rows, 64, 6)?.id, "c1");
  assert.equal(contactNear(rows, 90, 6), null);
});

test("Courtside rail lists counted contacts by frame and leaves rejected candidates out", () => {
  const rows = parseMatchContacts(doc)!.rows;
  const m = { rallies: [{ index: 1, start: { frame: 50, timeSec: 50 / 30 }, end: { frame: 120, timeSec: 4 }, shots: null, winner: null, shuttleCoverage: 1 }], identityEvents: [] };
  const items = feedItems(m, rows);
  assert.deepEqual(items.map((i) => i.key), ["rs1", "ct-c1", "ct-c2", "re1", "ct-m1"], "the contact at the rally's last frame comes before its end");
  assert.deepEqual(filterFeed(items, "contacts").map((i) => i.key), ["ct-c1", "ct-c2", "ct-m1"]);
  assert.deepEqual(filterFeed(items, "rallies").map((i) => i.key), ["rs1", "re1"]);
  assert.equal(feedItems(m).length, 2, "without the match document the rail has rallies and events only");
});

test("a hit frame is a person's mark shaped as the backend accepts it", () => {
  assert.deepEqual(buildHitFrame({ frame: 120, hitFrame: 118 }, 900), { ok: true, payload: { type: "hit_frame", frame: 120, hit_frame: 118 } });
  assert.deepEqual(buildHitFrame({ frame: 120, hitFrame: 118, note: "  racket face  " }, 900), { ok: true, payload: { type: "hit_frame", frame: 120, hit_frame: 118, note: "racket face" } });
  assert.deepEqual(buildHitFrame({ frame: 120, hitFrame: 900 }, 900), { ok: false, problem: "hit" });
  assert.deepEqual(buildHitFrame({ frame: 120, hitFrame: 1.5 }, 900), { ok: false, problem: "hit" });
  assert.deepEqual(buildHitFrame({ frame: -1, hitFrame: 3 }, 900), { ok: false, problem: "frame" });
  assert.deepEqual(buildHitFrame({ frame: 120, hitFrame: 3, note: "x".repeat(281) }, 900), { ok: false, problem: "note" });
});

test("hit offset is signed in frames and seconds, and has no seconds without a frame rate", () => {
  assert.deepEqual(hitOffset(120, 118, 30), { frames: -2, seconds: -2 / 30 });
  assert.deepEqual(hitOffset(120, 123, 30), { frames: 3, seconds: 0.1 });
  assert.deepEqual(hitOffset(120, 120, 0), { frames: 0, seconds: null });
});

test("hit timing describes a person's marks against the candidates, rejected ones left out", () => {
  const m = parseMatchContacts(doc)!;
  const t = hitTiming(m.rows, 30)!;
  assert.deepEqual(t, { n: 1, medianFrames: -2, minFrames: -2, maxFrames: -2, medianSec: -2 / 30, frames: [120] });
  const rows = m.rows.map((r, i) => (r.shot ? { ...r, shot: { ...r.shot, hitFrame: r.frame + (i === 0 ? 1 : 4) } } : r));
  const two = hitTiming(rows, 0)!;
  assert.equal(two.n, 2);
  assert.equal(two.medianFrames, 2.5);
  assert.equal(two.medianSec, null);
  const rejected = m.rows.map((r) => ({ ...r, status: "rejected" as const }));
  assert.equal(hitTiming(rejected, 30), null);
  assert.equal(hitTiming([], 30), null);
});

test("contact captions show counted contacts for the hold time, the latest kept", () => {
  const m = parseMatchContacts(doc)!;
  assert.deepEqual(contactsAt(m.rows, 59, 45).map((r) => r.id), []);
  assert.deepEqual(contactsAt(m.rows, 60, 45).map((r) => r.id), ["c1"]);
  assert.deepEqual(contactsAt(m.rows, 104, 45).map((r) => r.id), ["c1"]);
  assert.deepEqual(contactsAt(m.rows, 105, 45).map((r) => r.id), []);
  assert.deepEqual(contactsAt(m.rows, 125, 45, 2).map((r) => r.id), ["c2"]);
  assert.deepEqual(contactsAt(m.rows, 210, 45).map((r) => r.id), [], "a rejected candidate has no caption");
  assert.deepEqual(contactsAt(m.rows, 300, 0).map((r) => r.id), ["m1"], "at least one frame");
});

test("the review summary counts a person's contact decisions and rally boundaries", () => {
  const withRallies = { ...doc, rallies: { items: [{ start_frame: 30, end_frame: 180, source: "manual", status: "confirmed" }, { start_frame: 240, end_frame: 400, source: "contact_sequence" }, { source: "manual" }, null] } };
  assert.deepEqual(reviewSummary(withRallies), { decided: 3, all: 4, personRallies: 1 });
  assert.deepEqual(reviewSummary(doc), { decided: 3, all: 4, personRallies: 0 });
  assert.equal(reviewSummary({ fps: 30 }), null);
});

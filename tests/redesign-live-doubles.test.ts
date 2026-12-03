import test from "node:test";
import assert from "node:assert/strict";
import { buildLiveMatch, mapDetections, mapEvents, rosterFor, type LiveFiles } from "../src/lib/redesign/live/adapter.ts";
import { buildLanes, lateralSeries, positionsAt, rosterOf, shotMix } from "../src/components/redesign/v-2026-12-01/logic.ts";
import { otherPlayer } from "../src/components/redesign/v-2026-12-01/review-logic.ts";
import { PLAYER_DASH, PLAYER_KEY, PLAYER_SHAPE, PLAYER_VAR } from "../src/components/redesign/v-2026-12-01/players.ts";
import { MOCK_MATCH } from "../src/lib/redesign/mock/match.ts";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";

// A synthetic doubles analysis: four logical identities, calibrated court. No real data.
const ids = ["P1", "P2", "P3", "P4"] as const;
function doubles(): LiveFiles {
  return {
    analysis: { video: { fps: 30, frames_analysed: 60, duration_s: 2, width: 1280, height: 720 }, mode: "doubles", logical_identities: 4, court: { status: "calibrated" } },
    rallies: { rallies: [] },
    events: { events: ids.map((p, i) => ({ frame: i, time_s: i / 30, kind: "identity_uncertain", identity: p, confidence: 0.4, track_id: i + 1 })) },
    tracks: { tracks: ids.map((p, i) => ({ track_id: i + 1, observations: [0, 30].map((f) => ({ frame: f, time_s: f / 30, score: 0.9, identity: p, court_x_m: 1 + i, court_y_m: 2 + i })) })) },
    shuttle: { frames: [] },
  };
}

test("rosterFor gives four identities only when the analysis has four", () => {
  assert.deepEqual(rosterFor(2), ["P1", "P2"]);
  assert.deepEqual(rosterFor(4), ["P1", "P2", "P3", "P4"]);
  assert.deepEqual(rosterOf(MOCK_MATCH), ["P1", "P2"]);
});

test("a doubles analysis keeps Player 3 and Player 4 in events, positions, movement and coverage", () => {
  const r = buildLiveMatch(doubles());
  assert.ok(r.ok);
  const m = r.match;
  assert.deepEqual(m.roster, ["P1", "P2", "P3", "P4"]);
  assert.deepEqual(m.identityEvents.map((e) => e.player), ["P1", "P2", "P3", "P4"]);
  assert.deepEqual([...new Set(m.detections.map((d) => d.player))].sort(), ["P1", "P2", "P3", "P4"]);
  assert.ok(m.movement.P3 && m.movement.P4);
  assert.equal(m.coverage.p3, 2 / 60);
  assert.equal(m.coverage.p4, 2 / 60);
  assert.equal(m.players.P4?.label, "Player 4");
  assert.equal(r.info.partialPlayers, false);
});

test("an identity outside Player 1 to 4 is counted, not mapped", () => {
  const { events, otherIdentities } = mapEvents({ events: [{ frame: 1, time_s: 0, kind: "identity_uncertain", identity: "P5", confidence: 0.5 }] });
  assert.equal(events.length, 0);
  assert.equal(otherIdentities, 1);
  assert.equal(mapDetections({ tracks: [{ track_id: 1, observations: [{ frame: 0, time_s: 0, score: 1, identity: "P9", court_x_m: 1, court_y_m: 1 }] }] }).length, 0);
});

test("lanes, lateral series, positions and the shot mix follow the roster", () => {
  const r = buildLiveMatch(doubles());
  assert.ok(r.ok);
  const m = r.match;
  assert.deepEqual(buildLanes(m).map((l) => l.key), ["rallies", "p1", "p2", "p3", "p4", "identity", "tracking"]);
  assert.deepEqual(buildLanes(MOCK_MATCH).map((l) => l.key), ["rallies", "p1", "p2", "identity", "tracking"]);
  const series = lateralSeries(m, 1);
  assert.deepEqual(Object.keys(series.by).sort(), ["P1", "P2", "P3", "P4"]);
  assert.equal(series.by.P4![1], (1 + 3) / 6.1);
  const pos = positionsAt(m, 31);
  assert.equal(pos.P3?.frame, 30);
  assert.equal(positionsAt(m, 0).P4?.frame, 0);
  assert.deepEqual(shotMix(m).facets.map((f) => f.player), ["P1", "P2", "P3", "P4"]);
  assert.deepEqual(Object.keys(positionsAt(MOCK_MATCH, 0)).sort(), ["P1", "P2"]);
});

test("each player has its own colour token, shape, dash and label in all three languages", () => {
  assert.equal(new Set(Object.values(PLAYER_SHAPE)).size, 4);
  assert.equal(new Set(Object.values(PLAYER_VAR)).size, 4);
  assert.equal(new Set(Object.values(PLAYER_DASH).map((d) => JSON.stringify(d ?? null))).size, 4);
  for (const lang of ["en", "vi", "de"] as const) for (const p of ids) {
    assert.ok(COPY[lang][PLAYER_KEY[p]]?.trim(), `${lang}.${PLAYER_KEY[p]}`);
    assert.ok(COPY[lang][`laneP${p.slice(1)}`]?.trim(), `${lang}.laneP${p.slice(1)}`);
  }
});

test("the mock's in-tab swap pairs Player 1 with 2 and Player 3 with 4", () => {
  assert.equal(otherPlayer("P1"), "P2");
  assert.equal(otherPlayer("P2"), "P1");
  assert.equal(otherPlayer("P3"), "P4");
  assert.equal(otherPlayer("P4"), "P3");
});

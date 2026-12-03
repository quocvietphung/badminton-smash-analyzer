import test from "node:test";
import assert from "node:assert/strict";
import {
  buildLiveMatch,
  frameAtTime,
  identityCoverage,
  mapDetections,
  mapEventKind,
  motionBins,
  shuttleSteps,
  timeForFrame,
  type LiveFiles,
} from "../src/lib/redesign/live/adapter.ts";
import { applyCorrections, openCount } from "../src/components/redesign/v-2026-12-01/review-logic.ts";

// Small synthetic files shaped like the backend's evidence files. No real analysis data.
function files(over: Partial<LiveFiles> = {}): LiveFiles {
  return {
    analysis: { video: { fps: 30, frames_analysed: 90, duration_s: 3, width: 1920, height: 1080 }, mode: "singles", logical_identities: 2, court: { status: "calibrated" } },
    rallies: { rallies: [{ index: 1, start_frame: 6, end_frame: 65, start_s: 0.2, end_s: 2.167, detected_shuttle_frames: 30 }] },
    events: {
      events: [
        { frame: 3, time_s: 0.1, kind: "identity_initialised", identity: "P1", confidence: 1 },
        { frame: 40, time_s: 1.333, kind: "identity_uncertain", identity: "P2", confidence: 0.46 },
        { frame: 50, time_s: 1.667, kind: "identity_switch_suspected", identity: "P3", confidence: 0.4 },
      ],
    },
    tracks: {
      tracks: [
        {
          track_id: 1,
          observations: [
            { frame: 0, time_s: 0, score: 0.9, identity: "P1", identity_confidence: 0.95, court_x_m: 3.05, court_y_m: 10.05 },
            { frame: 1, time_s: 0.033, score: 0.5, identity: "P1", identity_confidence: 0.95, court_x_m: null, court_y_m: null },
          ],
        },
        { track_id: 2, observations: [{ frame: 0, time_s: 0, score: 0.8, identity: "P2", identity_confidence: 0.9, court_x_m: 1.525, court_y_m: 3.35 }] },
      ],
    },
    shuttle: {
      frames: [
        { frame: 10, time_s: 0.333, x: 100, y: 100, visible: true, refined: false },
        { frame: 11, time_s: 0.367, x: 103, y: 104, visible: true, refined: false },
        { frame: 12, time_s: 0.4, x: 200, y: 104, visible: true, refined: true },
        { frame: 13, time_s: 0.433, x: 203, y: 108, visible: true, refined: false },
        { frame: 14, time_s: 0.467, x: 215, y: 113, visible: true, refined: false },
        { frame: 15, time_s: 0.5, x: null, y: null, visible: false, refined: false },
      ],
    },
    ...over,
  };
}

function built(over: Partial<LiveFiles> = {}) {
  const r = buildLiveMatch(files(over));
  assert.equal(r.ok, true);
  if (!r.ok) throw new Error("not ok");
  return r;
}

test("video facts come from analysis.json", () => {
  const { match, info } = built();
  assert.equal(match.fps, 30);
  assert.equal(match.frameCount, 90);
  assert.equal(match.durationSec, 3);
  assert.equal(info.courtPlane, true);
  assert.equal(info.partialPlayers, false);
});

test("rally candidates keep their frames; shots and winners stay unknown", () => {
  const { match } = built();
  assert.deepEqual(match.rallies.map((r) => [r.index, r.start.frame, r.end.frame, r.shots, r.winner]), [[1, 6, 65, null, null]]);
  assert.equal(match.shots.length, 0);
});

test("no statistic is filled in: shots, longest rally, racket contact and shuttle speed have no value", () => {
  const { match } = built();
  const by = Object.fromEntries(match.stats.map((s) => [s.key, s]));
  assert.deepEqual([by.shots.value, by.shots.status], [null, "not_evaluated"]);
  assert.deepEqual([by.longestRally.value, by.longestRally.status], [null, "not_evaluated"]);
  assert.deepEqual([by.racketContact.value, by.racketContact.status], [null, "unavailable"]);
  assert.deepEqual([by.shuttleSpeed.value, by.shuttleSpeed.status], [null, "not_evaluated"]);
  assert.equal(by.rallies.value, 1);
  assert.deepEqual(by.rallies.evidence, { timeSec: 0.2, frame: 6 });
  for (const p of ["P1", "P2"] as const) assert.equal(match.movement[p].distanceM.value, null);
});

test("peak image motion is a real step between two detected frames, with its frame", () => {
  const { match } = built();
  const peak = match.stats.find((s) => s.key === "peakImageMotion")!;
  assert.equal(peak.value, 13 * 30);
  assert.equal(peak.unit, "px/s");
  assert.deepEqual(peak.evidence, { timeSec: 0.467, frame: 14 });
});

test("shuttle steps skip interpolated frames and gaps", () => {
  const steps = shuttleSteps(files().shuttle!);
  assert.deepEqual(steps.map((s) => [s.frame, s.px]), [[11, 5], [14, 13]]);
});

test("identity events map their kinds; events of other identities are not shown as P1 or P2", () => {
  const { match } = built();
  assert.deepEqual(match.identityEvents.map((e) => [e.player, e.kind, e.evidence.frame]), [["P1", "initialised", 3], ["P2", "uncertain", 40]]);
  assert.equal(mapEventKind("identity_switch_suspected"), "swap_candidate");
  assert.equal(mapEventKind("identity_lost"), "lost");
  assert.equal(mapEventKind("identity_recovered"), "recovered");
  assert.equal(mapEventKind("something_new"), "other");
});

test("court positions are normalised to the doubles template and need a court-plane point", () => {
  const d = mapDetections(files().tracks!);
  assert.deepEqual(d.map((x) => [x.player, x.frame, x.x, x.y, x.confidence]), [["P1", 0, 0.5, 0.75, 0.9], ["P2", 0, 0.25, 0.25, 0.8]]);
});

test("without a calibrated court there are no court positions", () => {
  const analysis = { ...files().analysis!, court: { status: "failed" } };
  const { match, info } = built({ analysis });
  assert.equal(info.courtPlane, false);
  assert.equal(match.detections.length, 0);
  assert.equal(match.calibration.status, "unavailable");
});

test("a doubles analysis shows all four identities, so no panel is partial", () => {
  const analysis = { ...files().analysis!, mode: "doubles", logical_identities: 4 };
  const { info, match } = built({ analysis });
  assert.equal(info.identities, 4);
  assert.equal(info.partialPlayers, false);
  assert.deepEqual(match.roster, ["P1", "P2", "P3", "P4"]);
  assert.ok(match.identityEvents.some((e) => e.player === "P3"));
});

test("a missing file or missing video facts stop the view instead of showing a partial match", () => {
  assert.deepEqual(buildLiveMatch(files({ tracks: null })), { ok: false, reason: "missing_files", missing: ["player_tracks.json"] });
  assert.deepEqual(buildLiveMatch(files({ analysis: { video: { fps: 30 } } })), { ok: false, reason: "missing_video" });
});

test("coverage counts frames with an observation of the identity", () => {
  assert.equal(identityCoverage(files().tracks!, "P1", 90), 2 / 90);
  assert.equal(identityCoverage(files().tracks!, "P2", 90), 1 / 90);
});

test("frame and media time convert both ways and stay inside the clip", () => {
  for (const f of [0, 1, 29, 89]) assert.equal(frameAtTime(timeForFrame(f, 30), 30, 90), f);
  assert.equal(frameAtTime(0.999 / 30, 30, 90), 0);
  assert.equal(frameAtTime(1 / 30, 30, 90), 1);
  assert.equal(frameAtTime(99, 30, 90), 89);
  assert.equal(frameAtTime(-1, 30, 90), 0);
});

test("logged identity kinds are not open items; uncertain identities are", () => {
  const { match } = built();
  const derived = applyCorrections(match.identityEvents, []);
  assert.deepEqual(derived.map((d) => [d.event.kind, d.status]), [["initialised", "logged"], ["uncertain", "uncertain"]]);
  assert.equal(openCount(derived), 1);
});

test("motion bins are fractions of the scale; a zero scale draws nothing", () => {
  const steps = shuttleSteps(files().shuttle!);
  const bins = motionBins(steps, 3, 10, 30);
  assert.equal(bins.length, 30);
  assert.equal(Math.max(...bins), 1);
  assert.ok(bins.every((v) => v >= 0 && v <= 1));
  assert.ok(motionBins(steps, 3, 0, 30).every((v) => v === 0));
});

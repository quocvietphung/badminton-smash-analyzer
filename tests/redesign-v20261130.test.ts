import assert from "node:assert/strict";
import test from "node:test";
import { MOCK_MATCH, MOCK_FPS, ACTIVITY_BINS, rng } from "../src/lib/redesign/mock/match.ts";
import { MOCK_SESSIONS, MOCK_COACH } from "../src/lib/redesign/mock/sessions.ts";
import {
  clamp, formatClock, formatEvidence, pointerToFrame, timeToFrame, toPeaks, statDisplay, densityClass,
} from "../src/lib/redesign/format.ts";
import { COPY } from "../src/components/redesign/v-2026-11-30/copy.ts";

test("rng is deterministic and the mock has the expected size", () => {
  const a = rng(7);
  const b = rng(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
  assert.equal(MOCK_MATCH.rallies.length, 14);
  assert.equal(MOCK_MATCH.detections.length, 2 * Math.ceil(MOCK_MATCH.frameCount / 6));
});

test("every shot and rally has time and a consistent frame index", () => {
  for (const s of MOCK_MATCH.shots) {
    assert.equal(s.evidence.frame, Math.round(s.evidence.timeSec * MOCK_FPS));
    assert.equal(s.confirmed, false);
    assert.ok(s.at.x >= 0 && s.at.x <= 1 && s.at.y >= 0 && s.at.y <= 1);
  }
  for (const r of MOCK_MATCH.rallies) assert.ok(r.end.frame > r.start.frame);
  assert.ok(MOCK_MATCH.rallies.at(-1)!.end.timeSec < MOCK_MATCH.durationSec);
});

test("only logical player identities are used", () => {
  const ids = new Set(MOCK_MATCH.shots.map((s) => s.player));
  assert.deepEqual([...ids].sort(), ["P1", "P2"]);
  assert.equal(MOCK_MATCH.players.P1.label, "Player 1");
});

test("stats obey the product rules", () => {
  for (const st of MOCK_MATCH.stats) {
    if (st.value == null) assert.equal(st.evidence, null);
    else assert.ok(st.evidence, `stat ${st.key} needs evidence`);
    assert.ok(!/km\/h|m\/s/.test(st.unit), "no physical shuttle speed");
  }
  const speed = MOCK_MATCH.stats.find((s) => s.key === "shuttleSpeed")!;
  assert.equal(speed.value, null);
  assert.equal(MOCK_MATCH.calibration.reprojectionErrorPx, null);
});

test("sessions cover every state", () => {
  assert.deepEqual(new Set(MOCK_SESSIONS.map((s) => s.state)), new Set(["queued", "running", "completed", "failed"]));
  assert.ok(MOCK_COACH.length >= 2);
});

test("activity bins fit the declared size", () => {
  assert.equal(MOCK_MATCH.activityBins.length, ACTIVITY_BINS);
  assert.ok(MOCK_MATCH.activityBins.every((v) => v >= 0 && v <= 1));
});

test("clock and evidence formatting", () => {
  assert.equal(formatClock(0), "00:00.000");
  assert.equal(formatClock(75.5), "01:15.500");
  assert.equal(formatClock(-3), "00:00.000");
  assert.equal(formatEvidence({ timeSec: 1.5, frame: 45 }), "00:01.500 · f45");
});

test("frame mapping clamps and round-trips", () => {
  assert.equal(timeToFrame(1, 30, 100), 30);
  assert.equal(timeToFrame(99, 30, 100), 99);
  assert.equal(pointerToFrame(0, 300, 9360), 0);
  assert.equal(pointerToFrame(300, 300, 9360), 9359);
  assert.equal(pointerToFrame(10, 0, 9360), 0);
  assert.equal(clamp(5, 0, 3), 3);
});

test("toPeaks produces min/max columns", () => {
  const p = toPeaks([0, 1, 0.5, 0.2, 0.9, 0], 3);
  assert.equal(p.length, 3);
  assert.deepEqual(p[0], { min: 0, max: 1 });
  assert.deepEqual(toPeaks([], 4), []);
});

test("statDisplay never fabricates", () => {
  const words = { unavailable: "U", notEvaluated: "N" };
  assert.equal(statDisplay({ key: "a", value: null, unit: "", status: "unavailable", evidence: null }, words), "U");
  assert.equal(statDisplay({ key: "a", value: null, unit: "", status: "not_evaluated", evidence: null }, words), "N");
  assert.equal(statDisplay({ key: "a", value: 3.14, unit: "", status: "estimate", evidence: { timeSec: 0, frame: 0 } }, words), "3.1");
  assert.equal(densityClass(1, 5), 4);
});

test("every copy key exists in English, Vietnamese and German", () => {
  const keys = Object.keys(COPY.en);
  for (const lang of ["vi", "de"] as const) {
    assert.deepEqual(Object.keys(COPY[lang]).sort(), [...keys].sort(), `${lang} keys differ`);
    for (const k of keys) assert.ok(COPY[lang][k].trim().length > 0, `${lang}.${k} empty`);
  }
  for (const m of MOCK_COACH) for (const l of ["en", "vi", "de"] as const) assert.ok(m.text[l].length > 0);
  assert.ok(COPY.en.mockBanner.startsWith("Mock data"));
});

import { adjacentEvent, eventsNear } from "../src/lib/redesign/format.ts";

test("adjacentEvent finds neighbours and stays at the ends", () => {
  const f = [30, 90, 60];
  assert.equal(adjacentEvent(f, 30, 1), 60);
  assert.equal(adjacentEvent(f, 60, -1), 30);
  assert.equal(adjacentEvent(f, 90, 1), 90);
  assert.equal(adjacentEvent(f, 10, -1), 10);
});

test("eventsNear orders by distance", () => {
  const e = [{ frame: 100 }, { frame: 95 }, { frame: 400 }];
  assert.deepEqual(eventsNear(e, 97, 10).map((x) => x.frame), [95, 100]);
});

import { shotLabelKey } from "../src/lib/redesign/format.ts";
test("every shot label maps to a copy key in all languages", () => {
  for (const sh of MOCK_MATCH.shots) {
    const k = shotLabelKey(sh.label);
    for (const l of ["en", "vi", "de"] as const) assert.ok(COPY[l][k], `${l}.${k}`);
  }
});

import { readFileSync as readCss } from "node:fs";
import { contrastRatio as ratio } from "../src/components/redesign/v-2026-12-01/contrast.ts";

test("Almanac lens: label ink (--paper) reaches 4.5:1 on every player colour in both themes", () => {
  const css = readCss(new URL("../src/components/redesign/v-2026-11-30/shell.module.css", import.meta.url), "utf8");
  const blockOf = (sel: string) => { const i = css.indexOf(sel); assert.ok(i >= 0, sel); return css.slice(i, css.indexOf("}", i)); };
  const varsOf = (b: string): Record<string, string> => Object.fromEntries([...b.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,6})/g)].map((m) => [m[1], m[2]]));
  const light = varsOf(blockOf(".root {"));
  const dark = { ...light, ...varsOf(blockOf('.root[data-theme="dark"]')) };
  for (const [name, t] of Object.entries({ light, dark })) {
    for (const p of ["p1", "p2", "p3", "p4"]) {
      const r = ratio(t.paper, t[p]);
      assert.ok(r != null && r >= 4.5, `${name} paper on ${p}: ${r}`);
    }
  }
});

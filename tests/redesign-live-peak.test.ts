import test from "node:test";
import assert from "node:assert/strict";
import { buildLiveMatch, peakStep, quantileStep, type LiveFiles, type Step } from "../src/lib/redesign/live/adapter.ts";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";

// 200 synthetic steps of 10..19 px plus one detection jump of 460 px at frame 104. No real data.
const steps: Step[] = Array.from({ length: 200 }, (_, i) => ({ frame: i + 1, timeSec: (i + 1) / 30, px: 10 + (i % 10) }));
steps[103] = { frame: 104, timeSec: 104 / 30, px: 460 };

test("quantileStep returns a real step with its frame, and the 99th percentile ignores a single jump", () => {
  const p99 = quantileStep(steps, 0.99)!;
  assert.equal(p99.px, 19);
  assert.ok(steps.includes(p99));
  assert.equal(peakStep(steps)!.frame, 104);
  assert.equal(quantileStep([], 0.99), null);
  assert.equal(quantileStep([steps[0]], 0.99), steps[0]);
});

test("the peak tile uses the 99th-percentile step and keeps the largest step only as context", () => {
  const frames = [{ frame: 0, time_s: 0, x: 0, y: 0, visible: true, refined: false }];
  let x = 0;
  for (const s of steps) { x += s.px; frames.push({ frame: s.frame, time_s: s.timeSec, x, y: 0, visible: true, refined: false }); }
  const files: LiveFiles = {
    analysis: { video: { fps: 30, frames_analysed: 202, duration_s: 202 / 30 }, logical_identities: 2, court: { status: "failed" } },
    rallies: { rallies: [] }, events: { events: [] }, tracks: { tracks: [] }, shuttle: { frames },
  };
  const r = buildLiveMatch(files);
  assert.ok(r.ok);
  const peak = r.match.stats.find((s) => s.key === "peakImageMotion")!;
  assert.equal(peak.basis, "p99_step");
  assert.equal(peak.value, 19 * 30);
  assert.equal(steps.find((s) => s.frame === peak.evidence!.frame)!.px, 19);
  assert.deepEqual(peak.largest, { value: 460 * 30, evidence: { timeSec: 104 / 30, frame: 104 }, steps: 200 });
});

test("the peak copy exists in all three languages and names no physical unit", () => {
  for (const lang of ["en", "vi", "de"] as const) for (const k of ["peakBasis", "peakLargest"]) {
    assert.ok(COPY[lang][k].includes(k === "peakBasis" ? "{n}" : "{v}"));
    assert.ok(!/km\/h|m\/s/.test(COPY[lang][k]));
  }
});

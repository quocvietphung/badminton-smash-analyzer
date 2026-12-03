import test from "node:test";
import assert from "node:assert/strict";
import { extractShotFeatures, buildCourtFoot, type ShotFeatures, type ShotInput } from "../src/lib/redesign/live/shots/features.ts";
import { classifyByRules, membership, MIN_FEATURES, SHOT_CLASSES, type ShotClass } from "../src/lib/redesign/live/shots/rules.ts";
import { trainKnn, type Example } from "../src/lib/redesign/live/shots/knn.ts";
import { canTrain, evaluateLearned, evaluateRules, MIN_OVERALL, MIN_PER_CLASS } from "../src/lib/redesign/live/shots/evaluate.ts";
import { buildSuggester, examplesOfAnalysis, labelsFromCorrections } from "../src/lib/redesign/live/shots/suggest.ts";
import type { ContactRow } from "../src/lib/redesign/live/contacts.ts";
import type { OverlayBox, ShuttlePoint } from "../src/lib/redesign/live/overlay.ts";

// Synthetic contacts, boxes and shuttle paths shaped like the backend's files. No real analysis.
const FPS = 30;
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const jit = (v: number, rel = 0.1) => v * (1 + (rnd() - 0.5) * 2 * rel);

interface Shape { y: number; before: number; dx: number; dy: number; dyLate?: number; flip?: number; gap: number }
// y: shuttle height (image px) at the contact for a hitter box 100..300 (height 200, foot line y = 300).
const SHAPES: Record<ShotClass, Shape> = {
  smash: { y: 90, before: 15, dx: 40, dy: 30, gap: 15 },
  clear: { y: 100, before: 25, dx: 20, dy: -12, dyLate: 10, flip: 8, gap: 40 },
  drop: { y: 100, before: 30, dx: 8, dy: 10, gap: 24 },
  drive: { y: 180, before: 30, dx: 40, dy: 1, gap: 12 },
  net_shot: { y: 270, before: 20, dx: 6, dy: -2, gap: 18 },
  lift: { y: 260, before: 10, dx: 10, dy: -14, gap: 40 },
};

function contact(id: string, frame: number): ContactRow {
  return { id, frame, timeSec: frame / FPS, player: "P1", trackId: 1, status: "candidate", source: "heuristic", evidence: { turnDeg: 100, stepBeforePx: null, stepAfterPx: null, distanceToPlayerPx: 20, shuttleConfidence: 0.9 }, shot: null };
}

function scene(kind: ShotClass, frame = 100, jitter = 0.1, withShuttle = true): ShotInput {
  const s = SHAPES[kind];
  const pts: ShuttlePoint[] = [];
  if (withShuttle) {
    const y0 = jit(s.y, jitter / 3);
    for (let i = 8; i >= 1; i--) pts.push({ frame: frame - i, x: 400 - i * jit(s.before, jitter), y: y0 - i * 3, refined: false });
    pts.push({ frame, x: 400, y: y0, refined: false });
    let x = 400, y = y0;
    const dx = jit(s.dx, jitter);
    for (let i = 1; i <= 12; i++) {
      const dy = s.flip && i > s.flip ? s.dyLate! : s.dy;
      x += dx; y += jit(Math.abs(dy), jitter) * Math.sign(dy);
      pts.push({ frame: frame + i, x, y, refined: false });
    }
  }
  const boxes = new Map<number, OverlayBox[]>();
  for (let f = frame - 10; f <= frame + 20; f++) boxes.set(f, [{ trackId: 1, player: "P1", status: "matched", confidence: 0.9, score: 0.9, confirmed: true, x1: 350, y1: 100, x2: 450, y2: 300 }]);
  return { contacts: [contact("c1", frame), contact("c2", frame + s.gap)], overlay: { boxes, shuttle: pts, height: 1080 }, fps: FPS };
}

const featuresOf = (kind: ShotClass, jitter = 0.1) => extractShotFeatures(scene(kind, 100, jitter)).get("c1")!;

test("features are read from the shuttle path and the hitter's box, in image space", () => {
  seed = 1;
  const f = extractShotFeatures(scene("smash", 100, 0)).get("c1")!;
  assert.equal(f.boxHeightPx, 200);
  assert.ok(Math.abs(f.contactHeightRel! - 1.05) < 0.01, "shuttle 210 px above the foot line, box 200 px high");
  assert.ok(f.speedAfterPx! > 49 && f.speedAfterPx! < 51, "hypot(40, 30) = 50 px per frame");
  assert.ok(Math.abs(f.speedAfterRel! - (50 * FPS) / 200) < 0.2, "box heights per second");
  assert.ok(f.descentRel! > 1.5 && f.riseRel === 0);
  assert.equal(f.gapSec, 0.5);
  assert.ok(f.speedRatio! > 1);
  assert.equal(f.hitterDepthM, null, "no court calibration, no court zone");
  assert.equal(f.hitterFootYRel, 300 / 1080);
});

test("a missing feature stays null: no detections, no box, no next contact, rejected contact", () => {
  const none = extractShotFeatures(scene("smash", 100, 0, false)).get("c1")!;
  for (const k of ["speedBeforePx", "speedAfterPx", "speedRatio", "speedAfterRel", "descentRel", "riseRel", "verticalSpanRel", "apexFrames", "straightness", "contactHeightRel"] as const) assert.equal(none[k], null, k);
  assert.equal(none.detectionsAfter, 0);
  assert.equal(none.gapSec, 0.5, "the gap does not need the shuttle");
  const s = scene("clear", 100, 0);
  const noBox = extractShotFeatures({ ...s, overlay: { ...s.overlay, boxes: new Map() } }).get("c1")!;
  assert.equal(noBox.boxHeightPx, null);
  assert.equal(noBox.contactHeightRel, null);
  assert.equal(noBox.descentRel, null);
  assert.ok(noBox.speedAfterPx != null, "pixel speed needs no box");
  const last = extractShotFeatures(s).get("c2")!;
  assert.equal(last.gapSec, null, "the last contact has no next one");
  const rejected = extractShotFeatures({ ...s, contacts: [{ ...s.contacts[0], status: "rejected" }, s.contacts[1]] });
  assert.equal(rejected.has("c1"), false);
});

test("refined (interpolated) shuttle points are not used", () => {
  const s = scene("drive", 100, 0);
  const refinedOnly = { ...s, overlay: { ...s.overlay, shuttle: s.overlay.shuttle.map((p) => ({ ...p, refined: true })) } };
  assert.equal(extractShotFeatures(refinedOnly).get("c1")!.speedAfterPx, null);
});

test("the gap is not taken across a rally boundary", () => {
  const s = scene("clear", 100, 0);
  const a = { ...s.contacts[0], shot: { type: "unknown", source: "none" as const, estimate: null, flags: [], rallyId: "r1", hitFrame: null } };
  const b = { ...s.contacts[1], shot: { type: "unknown", source: "none" as const, estimate: null, flags: [], rallyId: "r2", hitFrame: null } };
  assert.equal(extractShotFeatures({ ...s, contacts: [a, b] }).get("c1")!.gapSec, null);
});

test("court zone only with a calibrated court: depth from the net, and the next hitter's depth", () => {
  const s = scene("smash", 100, 0);
  const tracks = { tracks: [
    { track_id: 1, observations: [{ frame: 100, time_s: 3.3, court_x_m: 3, court_y_m: 11.2 }] },
    { track_id: 2, observations: [{ frame: 115, time_s: 3.8, court_x_m: 3, court_y_m: 2.2 }] },
  ] };
  const next = { ...s.contacts[1], trackId: 2 };
  const f = extractShotFeatures({ ...s, contacts: [s.contacts[0], next], courtFoot: buildCourtFoot(tracks as never) }).get("c1")!;
  assert.ok(Math.abs(f.hitterDepthM! - 4.5) < 1e-9);
  assert.ok(Math.abs(f.nextHitterDepthM! - 4.5) < 1e-9);
  assert.equal(buildCourtFoot(null)(1, 100), null);
});

test("membership functions", () => {
  assert.equal(membership(null, { kind: "ramp", lo: 0, hi: 1 }), null);
  assert.equal(membership(0.5, { kind: "ramp", lo: 0, hi: 1 }), 0.5);
  assert.equal(membership(0.25, { kind: "ramp_down", lo: 0, hi: 1 }), 0.75);
  assert.equal(membership(2, { kind: "bump", a: 0, b: 1, c: 3, d: 4 }), 1);
  assert.equal(membership(5, { kind: "bump", a: 0, b: 1, c: 3, d: 4 }), 0);
});

test("the rule baseline names the clear cases and says which features decided them", () => {
  seed = 3;
  for (const kind of ["smash", "clear", "drive", "net_shot", "lift"] as const) {
    const a = classifyByRules(featuresOf(kind, 0.05));
    assert.equal(a.kind, "label", kind);
    if (a.kind === "label") {
      assert.equal(a.label, kind, `${kind} got ${a.label}`);
      assert.ok(a.used.length >= MIN_FEATURES);
      assert.ok(a.used.every((u) => typeof u.value === "number" && u.membership >= 0 && u.membership <= 1));
      assert.ok(a.confidence > 0 && a.confidence <= 1);
    }
  }
});

test("too few features give unknown with the reason, never a default class", () => {
  const empty: ShotFeatures = { turnDeg: null, speedBeforePx: null, speedAfterPx: null, speedRatio: null, speedAfterRel: null, descentRel: null, riseRel: null, verticalSpanRel: null, apexFrames: null, straightness: null, contactHeightRel: null, gapSec: null, hitterDepthM: null, nextHitterDepthM: null, hitterFootYRel: null, boxHeightPx: null, detectionsBefore: 0, detectionsAfter: 0 };
  const a = classifyByRules(empty);
  assert.equal(a.kind, "unknown");
  assert.equal(a.kind === "unknown" ? a.reason : "", "too_few_features");
  const b = classifyByRules({ ...empty, gapSec: 0.7, turnDeg: 90 });
  assert.equal(b.kind, "unknown");
});

function labelled(perClass: number, jitter = 0.1): Example[] {
  seed = 11;
  const out: Example[] = [];
  for (const kind of SHOT_CLASSES) for (let i = 0; i < perClass; i++) {
    out.push({ key: `j:${kind}${i}`, jobId: "j", frame: 100 + i, label: kind, features: extractShotFeatures(scene(kind, 100, jitter)).get("c1")! });
  }
  return out;
}

test("the learned model separates the person's synthetic labels and leaves the contact itself out", () => {
  const ex = labelled(8);
  const m = trainKnn(ex);
  assert.deepEqual(m.standardiser.dropped.includes("hitterDepthM"), true, "a feature no label has is left out, not filled in");
  let right = 0;
  for (const e of ex) { const a = m.predict(e.features, e.key); if (a.kind === "label" && a.label === e.label) right++; }
  assert.ok(right / ex.length > 0.8, `leave-one-out ${right}/${ex.length}`);
  const a = m.predict(ex[0].features, ex[0].key);
  assert.ok(a.kind === "label" && a.neighbours.every((n) => n.key !== ex[0].key));
  assert.equal(trainKnn([]).predict(ex[0].features).kind, "none");
});

test("evaluation reports labels, per-class accuracy, a confusion table and Not evaluated below the minimum", () => {
  const big = evaluateLearned(labelled(8));
  assert.equal(big.n, 48);
  assert.equal(big.evaluated, true);
  assert.ok(big.accuracy! > 0.8);
  assert.ok(big.perClass.every((c) => c.n === 8 && c.accuracy != null));
  const row = big.confusion.smash;
  assert.equal(Object.values(row).reduce((a, b) => a + b, 0), 8);
  const small = evaluateLearned(labelled(2));
  assert.equal(small.n, 12);
  assert.equal(small.evaluated, false);
  assert.equal(small.accuracy, null, "Not evaluated below the minimum");
  assert.ok(small.perClass.every((c) => c.accuracy === null));
  const mixed = [...labelled(MIN_PER_CLASS).filter((e) => e.label === "smash" || e.label === "clear"), ...labelled(1).filter((e) => e.label === "drop")];
  const ev = evaluateRules(mixed);
  assert.equal(ev.n, 2 * MIN_PER_CLASS + 1);
  assert.equal(ev.perClass.find((c) => c.label === "drop")!.accuracy, null);
  assert.equal(ev.perClass.find((c) => c.label === "smash")!.accuracy != null, true);
  assert.equal(ev.evaluated, ev.n >= MIN_OVERALL);
});

test("training needs enough labels over at least two classes", () => {
  assert.equal(canTrain(labelled(1)), false, "6 labels");
  assert.equal(canTrain(labelled(2)), true);
  assert.equal(canTrain(labelled(8).filter((e) => e.label === "smash")), false, "one class");
});

test("the suggester uses the rules without labels and the learned model with them, and names its source", () => {
  seed = 5;
  const none = buildSuggester([]);
  const f = featuresOf("smash");
  const a = none.suggest("c1", 100, f);
  assert.equal(a.source, "rules");
  assert.equal(a.label, "smash");
  assert.equal(a.evaluation?.n, 0);
  assert.equal(a.evaluation?.accuracy, null);
  assert.equal(a.learned, null);
  const ex = labelled(8);
  const trained = buildSuggester(ex);
  assert.equal(trained.learnedAvailable, true);
  const b = trained.suggest("c1", 100, f);
  assert.ok(b.source === "learned" || b.source === "rules");
  assert.ok(b.label != null);
  assert.equal(b.evaluation?.n, 48);
  if (trained.preferred === "learned") assert.equal(b.source, "learned");
});

test("labels come from shot_label corrections: nearest contact in the window, later wins, unknown takes it back", () => {
  const contacts = [contact("a", 100), contact("b", 160), { ...contact("r", 200), status: "rejected" as const }];
  const entries = [
    { id: "1", type: "shot_label", frame: 102, shot_type: "smash" },
    { id: "2", type: "shot_label", frame: 158, shot_type: "drop" },
    { id: "3", type: "shot_label", frame: 100, shot_type: "clear" },
    { id: "4", type: "shot_label", frame: 200, shot_type: "lift" },
    { id: "5", type: "shot_label", frame: 400, shot_type: "lift" },
    { id: "6", type: "identity", frame: 100 },
    { id: "7", type: "shot_label", frame: 160, shot_type: "unknown" },
  ];
  const m = labelsFromCorrections(entries, contacts, 3);
  assert.deepEqual([...m.entries()], [["a", "clear"]]);
});

test("examples join a person's labels with that contact's features", () => {
  seed = 2;
  const s = scene("lift");
  const ex = examplesOfAnalysis("job1", s, [{ id: "1", type: "shot_label", frame: 100, shot_type: "lift" }], 3);
  assert.equal(ex.length, 1);
  assert.equal(ex[0].key, "job1:c1");
  assert.equal(ex[0].label, "lift");
  assert.ok(ex[0].features.riseRel! > 0.5);
});

import { SHOT_COPY, shotText, percent } from "../src/lib/redesign/live/shots/copy.ts";
import { FEATURE_KEYS } from "../src/lib/redesign/live/shots/features.ts";

test("shot copy has every key in English, Vietnamese and German, with the same placeholders", () => {
  const keys = Object.keys(SHOT_COPY.en);
  for (const lang of ["vi", "de"] as const) {
    assert.deepEqual(Object.keys(SHOT_COPY[lang]).sort(), [...keys].sort(), lang);
    for (const k of keys) {
      const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
      assert.equal(ph(SHOT_COPY[lang][k]), ph(SHOT_COPY.en[k]), `${lang}.${k}`);
    }
  }
  for (const lang of ["en", "vi", "de"] as const) {
    for (const k of FEATURE_KEYS) assert.ok(SHOT_COPY[lang][`f_${k}`], `${lang} feature ${k}`);
    for (const c of [...SHOT_CLASSES, "unknown"]) assert.ok(SHOT_COPY[lang][`shotClass_${c}`], `${lang} class ${c}`);
  }
  assert.equal(percent(0.624), "62 %");
});

test("wording: unvalidated until evaluated; never validated or accurate", () => {
  assert.match(shotText("en", "shotAi"), /unvalidated/);
  assert.match(shotText("en", "shotEvaluated", { n: 24, pct: "62 %" }), /Evaluated against 24 of your labels on this computer: 62 %/);
  for (const v of Object.values(SHOT_COPY.en)) assert.doesNotMatch(v, /\baccurate\b|production-ready|(?<!un)validated/i);
});

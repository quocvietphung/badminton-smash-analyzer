import assert from "node:assert/strict";
import test from "node:test";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";
import { SHOT_LABELS, shotMix } from "../src/components/redesign/v-2026-12-01/logic.ts";
import { MOCK_MATCH } from "../src/lib/redesign/mock/match.ts";

test("shot mix counts every shot once, per player", () => {
  const { facets } = shotMix(MOCK_MATCH);
  assert.equal(facets.length, 2);
  for (const f of facets) {
    assert.equal(f.bars.reduce((a, b) => a + b.count, 0), f.total);
    assert.equal(f.total, MOCK_MATCH.shots.filter((s) => s.player === f.player).length);
    assert.deepEqual(f.bars.map((b) => b.label), [...SHOT_LABELS]);
  }
  assert.equal(facets[0].total + facets[1].total, MOCK_MATCH.shots.length);
});

test("one shared scale: the longest bar of any facet is full width and no bar exceeds it", () => {
  const { facets, max } = shotMix(MOCK_MATCH);
  const fracs = facets.flatMap((f) => f.bars.map((b) => b.frac));
  assert.equal(Math.max(...fracs), 1);
  assert.ok(fracs.every((x) => x >= 0 && x <= 1));
  assert.equal(max, Math.max(...facets.flatMap((f) => f.bars.map((b) => b.count))));
});

test("a non-empty bar links to a real first shot with a time and a frame; an empty bar has none", () => {
  for (const f of shotMix(MOCK_MATCH).facets) for (const b of f.bars) {
    if (b.count === 0) { assert.equal(b.first, null); continue; }
    const hit = MOCK_MATCH.shots.find((s) => s.player === f.player && s.label === b.label)!;
    assert.deepEqual(b.first, { timeSec: hit.evidence.timeSec, frame: hit.evidence.frame });
  }
});

test("shot mix copy exists in English, Vietnamese and German and says unvalidated", () => {
  for (const lang of ["en", "vi", "de"] as const) for (const k of ["tileShotMix", "tileShotMixNote", "shotMixTotal", "shotMixScale"]) assert.ok(COPY[lang][k]?.trim().length > 0, `${lang}.${k}`);
  assert.match(COPY.en.tileShotMixNote, /unvalidated/);
});

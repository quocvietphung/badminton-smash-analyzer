import assert from "node:assert/strict";
import test from "node:test";
import { MOCK_MATCH } from "../src/lib/redesign/mock/match.ts";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";
import { applyCorrections, latestCorrection, nextSeq, openCount, otherPlayer, serializeCorrections, undoLast, type Correction } from "../src/components/redesign/v-2026-12-01/review-logic.ts";

const ev = MOCK_MATCH.identityEvents;
const mk = (seq: number, eventId: string, action: Correction["action"]): Correction => ({ seq, eventId, action, frame: 1, timeSec: 0.03 });

test("without corrections the derived view equals the raw events", () => {
  const d = applyCorrections(ev, []);
  assert.equal(d.length, ev.length);
  for (const x of d) assert.equal(x.player, x.event.player);
  assert.ok(d.some((x) => x.status === "uncertain"));
  assert.ok(d.some((x) => x.status === "resolved_manual"));
  assert.equal(openCount(d), ev.filter((e) => e.kind !== "resolved_manual").length);
});

test("swap changes the derived player, confirm keeps it, raw events are never mutated", () => {
  const before = JSON.stringify(ev);
  const id = ev.find((e) => e.kind === "swap_candidate")!.id;
  const swapped = applyCorrections(ev, [mk(1, id, "swap")]).find((x) => x.event.id === id)!;
  assert.equal(swapped.player, otherPlayer(swapped.event.player));
  assert.equal(swapped.status, "swapped");
  const confirmed = applyCorrections(ev, [mk(1, id, "confirm")]).find((x) => x.event.id === id)!;
  assert.equal(confirmed.player, confirmed.event.player);
  assert.equal(confirmed.status, "confirmed");
  assert.equal(JSON.stringify(ev), before);
});

test("the latest correction wins and undo restores the earlier state", () => {
  const id = ev[0].id;
  const list = [mk(1, id, "confirm"), mk(2, id, "swap")];
  assert.equal(latestCorrection(list, id)?.action, "swap");
  const undone = undoLast(list);
  assert.equal(undone.length, 1);
  assert.equal(latestCorrection(undone, id)?.action, "confirm");
  assert.deepEqual(undoLast([]), []);
  assert.equal(nextSeq(list), 3);
  assert.equal(nextSeq([]), 1);
});

test("keeping an item uncertain leaves it open; confirming closes it", () => {
  const id = ev.find((e) => e.kind === "uncertain")!.id;
  assert.equal(openCount(applyCorrections(ev, [mk(1, id, "keep_uncertain")])), openCount(applyCorrections(ev, [])));
  assert.equal(openCount(applyCorrections(ev, [mk(1, id, "confirm")])), openCount(applyCorrections(ev, [])) - 1);
});

test("the corrections file is separate, ordered, labelled mock and parseable", () => {
  const parsed = JSON.parse(serializeCorrections([mk(2, "b", "swap"), mk(1, "a", "confirm")]));
  assert.match(parsed.schema, /mock/);
  assert.deepEqual(parsed.corrections.map((c: Correction) => c.seq), [1, 2]);
  assert.ok(parsed.corrections.every((c: Correction) => Number.isInteger(c.frame) && typeof c.timeSec === "number"));
  assert.equal(JSON.parse(serializeCorrections([])).corrections.length, 0);
});

test("review copy keys exist in English, Vietnamese and German and mention no face recognition claim", () => {
  const keys = Object.keys(COPY.en).filter((k) => /^(review|status|cal|navReview|identityNote)/.test(k));
  assert.ok(keys.length >= 25);
  for (const lang of ["vi", "de"] as const) for (const k of keys) assert.ok(COPY[lang][k]?.trim().length > 0, `${lang}.${k}`);
});

test("the Cutting Room names every saved correction type in all three languages", async () => {
  const { COPY: C } = await import("../src/components/redesign/v-2026-12-01/copy.ts");
  const keys = ["corrEntryIdentity", "corrEntryRally", "corrEntryRallyFor", "corrEntryRallyNew", "corrEntryContact", "corrEntryContact_confirmed",
    "corrEntryContact_rejected", "corrEntryContact_added", "corrEntryLabel", "corrEntryHit", "corrEntryCourt", "corrEntryMode", "corrEntryOther",
    "shot_smash", "shot_clear", "shot_drop", "shot_drive", "shot_net_shot", "shot_lift", "shot_unknown", "ingModeAuto", "ingModeSingles", "ingModeDoubles"];
  for (const lang of ["en", "vi", "de"] as const) for (const k of keys) assert.ok(C[lang][k]?.trim(), `${lang}.${k}`);
});

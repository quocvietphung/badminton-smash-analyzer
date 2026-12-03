import test from "node:test";
import assert from "node:assert/strict";
import {
  buildIdentityPayload, coveringCorrection, defaultInterval, identitiesFor, NOTE_LIMIT, SAVE_ERROR_KEY, sortEntries, type CorrectionEntry,
} from "../src/lib/redesign/live/corrections.ts";
import { mapEvents } from "../src/lib/redesign/live/adapter.ts";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";

// Synthetic entries shaped like the backend's corrections.json. No real analysis.
const entries: CorrectionEntry[] = [
  { id: "e2", type: "identity", created_at: 20, track_id: 3, identity: "P2", start_frame: 30, end_frame: 60 },
  { id: "e1", type: "identity", created_at: 10, track_id: 3, identity: "P1", start_frame: 40, end_frame: 50 },
  { id: "m1", type: "mode", created_at: 5, mode: "doubles" },
  { id: "e3", type: "identity", created_at: 30, track_id: 3, identity: "P1", start_frame: 55, end_frame: 70 },
];

test("defaultInterval is half a second either side and stays inside the video", () => {
  assert.deepEqual(defaultInterval(100, 30, 300), { start: 85, end: 115 });
  assert.deepEqual(defaultInterval(2, 30, 300), { start: 0, end: 17 });
  assert.deepEqual(defaultInterval(299, 30, 300), { start: 284, end: 299 });
  assert.deepEqual(defaultInterval(0, 1, 1), { start: 0, end: 0 });
});

test("buildIdentityPayload mirrors the backend's validation", () => {
  const ok = buildIdentityPayload({ trackId: 3, identity: "P2", start: 10, end: 20, note: "  shirt colour  " }, 2, 300);
  assert.deepEqual(ok, { ok: true, payload: { type: "identity", track_id: 3, identity: "P2", start_frame: 10, end_frame: 20, note: "shirt colour" } });
  const noNote = buildIdentityPayload({ trackId: 0, identity: "P1", start: 0, end: 0, note: " " }, 2, 300);
  assert.ok(noNote.ok && !("note" in noNote.payload));
  assert.deepEqual(buildIdentityPayload({ trackId: null, identity: "P1", start: 0, end: 1, note: "" }, 2, 300), { ok: false, problem: "track" });
  assert.deepEqual(buildIdentityPayload({ trackId: 1, identity: "P3", start: 0, end: 1, note: "" }, 2, 300), { ok: false, problem: "identity" });
  assert.ok(buildIdentityPayload({ trackId: 1, identity: "P3", start: 0, end: 1, note: "" }, 4, 300).ok);
  assert.deepEqual(buildIdentityPayload({ trackId: 1, identity: "P1", start: 20, end: 10, note: "" }, 2, 300), { ok: false, problem: "interval" });
  assert.deepEqual(buildIdentityPayload({ trackId: 1, identity: "P1", start: 0, end: 300, note: "" }, 2, 300), { ok: false, problem: "interval" });
  assert.deepEqual(buildIdentityPayload({ trackId: 1, identity: "P1", start: 0.5, end: 3, note: "" }, 2, 300), { ok: false, problem: "interval" });
  assert.deepEqual(buildIdentityPayload({ trackId: 1, identity: "P1", start: 0, end: 3, note: "x".repeat(NOTE_LIMIT + 1) }, 2, 300), { ok: false, problem: "note" });
});

test("identitiesFor follows the backend's identity keys", () => {
  assert.deepEqual([...identitiesFor(2)], ["P1", "P2"]);
  assert.deepEqual([...identitiesFor(4)], ["P1", "P2", "P3", "P4"]);
  assert.deepEqual([...identitiesFor(3)], ["P1", "P2"]);
});

test("coveringCorrection returns the last saved identity entry for the track that covers the frame", () => {
  assert.equal(coveringCorrection(entries, 3, 45)?.id, "e1");
  assert.equal(coveringCorrection(entries, 3, 35)?.id, "e2");
  assert.equal(coveringCorrection(entries, 3, 58)?.id, "e3");
  assert.equal(coveringCorrection(entries, 4, 45), null);
  assert.equal(coveringCorrection(entries, null, 45), null);
  assert.equal(coveringCorrection(entries, 3, 80), null);
});

test("sortEntries orders by saved time and keeps file order on ties", () => {
  assert.deepEqual(sortEntries(entries).map((e) => e.id), ["m1", "e1", "e2", "e3"]);
  assert.deepEqual(sortEntries([{ id: "a", type: "mode" }, { id: "b", type: "mode" }]).map((e) => e.id), ["a", "b"]);
});

test("the adapter keeps the event's tracker id so a correction can name it", () => {
  const { events } = mapEvents({ events: [{ frame: 5, time_s: 0.2, kind: "identity_uncertain", identity: "P1", confidence: 0.4, track_id: 7 }, { frame: 6, time_s: 0.2, kind: "identity_uncertain", identity: "P2", confidence: 0.4 }] });
  assert.equal(events[0].trackId, 7);
  assert.equal(events[1].trackId, null);
});

test("correction copy exists in all three languages", () => {
  const keys = [...Object.values(SAVE_ERROR_KEY), "corrErrTrack", "corrErrIdentity", "corrErrInterval", "corrErrNote", "corrErrFailed", "corrSaved", "corrRules", "corrConfirmAs", "corrReassignTo", "p3", "p4"];
  for (const lang of ["en", "vi", "de"] as const) for (const k of keys) assert.ok(COPY[lang][k]?.trim(), `${lang}.${k}`);
  for (const lang of ["en", "vi", "de"] as const) assert.ok(!/browser tab|tab trình duyệt|Browser-Tab/.test(COPY[lang].liveCorrectionsNote));
});

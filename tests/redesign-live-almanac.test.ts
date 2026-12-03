import test from "node:test";
import assert from "node:assert/strict";
import { lastPositions, rosterOfMatch } from "../src/lib/redesign/live/positions.ts";
import { MOCK_MATCH } from "../src/lib/redesign/mock/match.ts";
import { COPY } from "../src/components/redesign/v-2026-11-30/copy.ts";
import type { Detection } from "../src/lib/redesign/mock/types.ts";

// Synthetic detections. No real data.
const det = (player: Detection["player"], frame: number): Detection => ({ player, frame, timeSec: frame / 30, x: 0.5, y: 0.5, confidence: 0.9 });

test("lastPositions gives each roster player's last detection at or before the frame, and null before the first", () => {
  const m = { roster: ["P1", "P2", "P3", "P4"] as Detection["player"][], detections: [det("P1", 0), det("P2", 5), det("P3", 10), det("P1", 12)] };
  const at = (f: number) => Object.fromEntries(lastPositions(m, f).map(({ player, d }) => [player, d?.frame ?? null]));
  assert.deepEqual(at(0), { P1: 0, P2: null, P3: null, P4: null });
  assert.deepEqual(at(11), { P1: 0, P2: 5, P3: 10, P4: null });
  assert.deepEqual(at(99), { P1: 12, P2: 5, P3: 10, P4: null });
});

test("the mock roster is Player 1 and 2, and its positions come from its own rows", () => {
  assert.deepEqual(rosterOfMatch(MOCK_MATCH), ["P1", "P2"]);
  const pos = lastPositions(MOCK_MATCH, 60);
  assert.deepEqual(pos.map((p) => p.player), ["P1", "P2"]);
  for (const p of pos) assert.ok(p.d && p.d.frame <= 60);
});

test("the Almanac's real-data copy exists in all three languages", () => {
  const keys = ["bootProbing", "bootOffline", "bootEmpty", "bootChosen", "bootRetry", "bootOpenNewest", "liveBanner", "liveBack", "p3", "p4",
    "idInitialised", "idLost", "idRecovered", "idOther", "liveVideoLabel", "liveVideoFailed", "liveVideoNote", "liveSessionsTitle", "liveOpenFailed", "liveNoCourt", "peakBasis"];
  for (const lang of ["en", "vi", "de"] as const) for (const k of keys) assert.ok(COPY[lang][k]?.trim(), `${lang}.${k}`);
});

test("the Almanac has the ingest and coach copy of the shared real-data layer in all three languages", async () => {
  const { START_ERROR_KEY, FAIL_KEY, SUGGESTIONS } = { ...(await import("../src/lib/redesign/live/ingest.ts")), ...(await import("../src/lib/redesign/live/coach.ts")) };
  const keys = [...Object.values(START_ERROR_KEY), ...Object.values(FAIL_KEY), ...SUGGESTIONS, "ingFailed", "ingOpenEvidence", "ingProgressTitle", "coachUnavailable", "coachNumbersChecked", "coachSpeedFlag"];
  for (const lang of ["en", "vi", "de"] as const) for (const k of keys) assert.ok(COPY[lang][k]?.trim(), `${lang}.${k}`);
});

test("the Almanac Errata screen is listed and its copy exists in all three languages", async () => {
  const { SCREENS } = await import("../src/components/redesign/v-2026-11-30/store.ts");
  const { SAVE_ERROR_KEY } = await import("../src/lib/redesign/live/corrections.ts");
  const { EXPORT_GROUPS } = await import("../src/lib/redesign/live/files.ts");
  assert.ok(SCREENS.includes("errata"));
  const keys = [
    "navErrata", "evOpenLabel", "evPrevOpen", "evNextOpen", "evOpenCount", "evOpenUnknown", "errataTitle", "errataLead", "errataMock", "errataTally", "errataTallyNoList", "errataOpenH", "errataOpenNote", "errataOpenNone",
    "errataResolvedH", "errataHideResolved", "errataUncorrectableH", "errataUncorrectable", "errataConfidence", "errataCorrect", "errataNowAs", "errataSeeFrame",
    "errataSavedH", "errataSavedNote", "errataLoading", "errataListError", "errataListEmpty", "errataRetry", "errataUnknown", "erAsk", "erPrevLabel", "erPrevSteps", "erPrevStep", "ledgerSource", "ledgerSourcePipeline", "ledgerSourceMatch", "ledgerSourceNone", "ledgerByPerson", "erPrevBack", "erPrevIn", "erPrevOut", "erPrevInside", "erPrevOutside", "lensLoading", "lensMissing", "lensTrack", "lensP1", "liveVideoFailed", "erAskIdentity", "erAskContact", "erRbH", "erRbNote", "erRbUnavailable", "erRbNone", "erRbTally", "erRbPerson", "erRbAuto", "erRbUncertain", "erRbShuttle", "erRbEdit",
    "erIdentity", "erRally", "erRallyFor", "erRallyNew", "erContact", "erContact_confirmed", "erContact_rejected", "erContact_added", "erWho",
    "erLabel", "erHit", "erMode", "erCourt", "erOther", "erNoFrame",
    "corrAssign", "corrFrom", "corrTo", "corrResetInterval", "corrNote", "corrTrack", "corrConfirmAs", "corrReassignTo", "corrSaving", "corrSaved",
    "corrSavedNoReload", "corrRules", "corrErrTrack", "corrErrIdentity", "corrErrInterval", "corrErrNote", "corrErrFailed",
    ...Object.values(SAVE_ERROR_KEY),
    "filesH", "filesNote", "filesSource", "files_corrections", "files_corrections_note", "files_made", "files_made_note",
    ...EXPORT_GROUPS.flatMap((g) => [`files_${g.id}`, `files_${g.id}_note`]),
    "gtUnavailable", "gtSummary", "gtNote",
    ...["erCtH", "erCtNote", "erCtUnavailable", "erCtTally", "erCtNone", "erCtNoPlayer", "erCtDecide", "erCtTurn", "erCtSteps", "erCtDistance", "erCtConf", "erCtEvidenceNote", "erCtWho", "erCtConfirm", "erCtReject", "erCtSavedConfirm", "erCtSavedReject", "ctNoShot", "ctLabelPerson", "ctLabelEstimate", "ctLabelNone", "ctErrFrame", "ctErrPlayer", "shot_smash", "shot_clear", "shot_drop", "shot_drive", "shot_net_shot", "shot_lift", "shot_unknown"], "ingModeAuto", "ingModeSingles", "ingModeDoubles", "idUncertain", "idSwap",
  ];
  for (const lang of ["en", "vi", "de"] as const) for (const k of keys) assert.ok(COPY[lang][k]?.trim(), `${lang}.${k}`);
  // Placeholders survive translation, and no line claims a speed or a racket-contact measurement.
  for (const k of ["erAskIdentity", "erAskContact", "erCtTally", "erCtSavedConfirm", "errataTally", "errataNowAs", "erIdentity", "erHit", "gtSummary", "corrReassignTo"]) {
    const holes = (v: string) => (v.match(/\{[a-z]+\}/g) ?? []).sort().join();
    for (const lang of ["vi", "de"] as const) assert.equal(holes(COPY[lang][k]), holes(COPY.en[k]), `${lang}.${k}`);
  }
  for (const k of keys) assert.doesNotMatch(COPY.en[k], /km\/h|m\/s|racket contact measured/i, k);
});

test("the Almanac offers corrections only when the saved list is read, current and not stale", async () => {
  const { ledgerKnown, savedOf } = await import("../src/components/redesign/v-2026-11-30/store.ts");
  const live = { jobId: "a".repeat(32) } as never;
  const ready = { jobId: "a".repeat(32), rev: 0, state: "ready" as const, entries: [] };
  assert.equal(ledgerKnown({ live: null, saved: null, savedRev: 0 }), true, "the mock has nothing to read");
  assert.equal(ledgerKnown({ live, saved: null, savedRev: 0 }), false, "not read yet");
  assert.equal(ledgerKnown({ live, saved: ready, savedRev: 0 }), true);
  assert.equal(ledgerKnown({ live, saved: ready, savedRev: 1 }), false, "a reread after a save is on its way");
  assert.equal(savedOf({ live, saved: ready, savedRev: 1 }).loading, true);
  assert.equal(ledgerKnown({ live, saved: { ...ready, stale: true }, savedRev: 0 }), false, "a failed reread kept the old list");
  assert.equal(ledgerKnown({ live, saved: { ...ready, state: "error" }, savedRev: 0 }), false);
  assert.equal(ledgerKnown({ live, saved: { ...ready, jobId: "b".repeat(32) }, savedRev: 0 }), false, "another analysis's list");
});

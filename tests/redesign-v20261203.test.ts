import assert from "node:assert/strict";
import test from "node:test";
import { filterPlates, labelCounts, nextUnlabelled, personLabel, wallRows } from "../src/components/redesign/v-2026-12-03/logic.ts";
import type { ContactRow } from "../src/lib/redesign/live/contacts.ts";

const row = (id: string, frame: number, status: ContactRow["status"] = "candidate", manual: string | null = null): ContactRow => ({
  id, frame, timeSec: frame / 30, player: "P1", trackId: 1, status, source: "heuristic", evidence: null,
  shot: manual ? { type: manual, source: "manual", estimate: null, flags: [], rallyId: null, hitFrame: null } : null,
});
const rows = [row("c", 90), row("a", 10, "candidate", "smash"), row("b", 50, "rejected"), row("d", 120, "confirmed")];
const ai = (id: string) => ({ a: "smash", c: "clear", d: null, b: "drop" } as Record<string, string | null>)[id];

test("wall keeps counted contacts in time order and drops rejected ones", () => {
  assert.deepEqual(wallRows(rows).map((r) => r.id), ["a", "c", "d"]);
});
test("only a person's shot_label counts as labelled", () => {
  assert.equal(personLabel(rows[1]), "smash");
  assert.equal(personLabel(rows[0]), null);
});
test("filters by status and AI label", () => {
  const w = wallRows(rows);
  assert.deepEqual(filterPlates(w, "open", "all", ai).map((r) => r.id), ["c"]);
  assert.deepEqual(filterPlates(w, "person", "all", ai).map((r) => r.id), ["a"]);
  assert.deepEqual(filterPlates(w, "all", "none", ai).map((r) => r.id), ["d"]);
  assert.deepEqual(filterPlates(w, "all", "clear", ai).map((r) => r.id), ["c"]);
});
test("label counts include plates without a suggestion", () => {
  assert.deepEqual(labelCounts(wallRows(rows), ai), { all: 3, none: 1, smash: 1, clear: 1 });
});
test("next unlabelled wraps and ends with null", () => {
  const w = wallRows(rows);
  assert.equal(nextUnlabelled(w, "a")?.id, "c");
  assert.equal(nextUnlabelled(w, "d")?.id, "c");
  assert.equal(nextUnlabelled([row("a", 1, "candidate", "smash")], "a"), null);
});

import { COPY, tr } from "../src/components/redesign/v-2026-12-03/copy.ts";
test("copy keys and placeholders match in English, Vietnamese and German", () => {
  const keys = Object.keys(COPY.en).sort();
  for (const l of ["vi", "de"] as const) {
    assert.deepEqual(Object.keys(COPY[l]).sort(), keys, l);
    for (const k of keys) {
      const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
      assert.equal(ph(COPY[l][k]), ph(COPY.en[k]), `${l}.${k}`);
      assert.ok(COPY[l][k].trim().length > 0, `${l}.${k}`);
    }
  }
  assert.equal(tr("de", "runsOf", { n: 3 }), "Läufe: 3");
});

import { runErrorKey, RUN_ERROR_KEY } from "../src/components/redesign/v-2026-12-03/logic.ts";
test("start errors map to copy keys that exist in every language", () => {
  assert.deepEqual(runErrorKey("analysis_running"), { key: "errRunning", withCode: false });
  assert.deepEqual(runErrorKey("something_new"), { key: "errOther", withCode: true });
  assert.deepEqual(runErrorKey(null), { key: "errStart", withCode: false });
  for (const l of ["en", "vi", "de"] as const) for (const k of [...Object.values(RUN_ERROR_KEY), "errOther", "errStart"]) assert.ok(COPY[l][k], `${l}.${k}`);
  assert.match(tr("de", "errOther", { code: "x" }), /\(x\)/);
});

import { csvCell, shotCsv, CSV_COLUMNS, AI_NOTE } from "../src/components/redesign/v-2026-12-03/export.ts";
test("shot CSV: quoting, no formula cells, missing values stay empty, AI marked unvalidated", () => {
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(csvCell(null), "");
  const r = (id: string, frame: number, shot: ContactRow["shot"]) => ({ id, frame, timeSec: frame / 30, player: null, trackId: null, status: "candidate", source: "heuristic", evidence: null, shot }) as ContactRow;
  const csv = shotCsv("job1", [r("a", 30, null), r("b", 60, { type: "smash", source: "manual", estimate: null, flags: [], rallyId: null, hitFrame: null })],
    (id) => (id === "a" ? ({ contactId: "a", frame: 30, label: "clear", source: "rules", confidence: 0.5 } as never) : null));
  const lines = csv.trimEnd().split("\r\n");
  assert.equal(lines[0].split(",").length, CSV_COLUMNS.length);
  assert.equal(lines[1], `job1,a,30,1.000,,candidate,,clear,rules,0.500,"${AI_NOTE}"`);
  assert.equal(lines[2], `job1,b,60,2.000,,candidate,smash,,,,"${AI_NOTE}"`);
});

import { SUGGESTIONS } from "../src/lib/redesign/live/coach.ts";
import { STEPS } from "../src/components/redesign/v-2026-12-03/store.ts";
test("the ask step and every coach word resolve in all three languages (no raw key shown)", () => {
  assert.ok(STEPS.includes("ask"));
  const keys = ["step_ask", "askTitle", "askLead", "askUnavailable", "askModel", "askThread", "askEmpty", "askYou", "askCoach", "askLabel", "askMock", "askPrivacy",
    "runUpload", "runChoose", "runLimits", "runLocal", "runFileOk", "runUploadGo", "ingErrEmpty", "ingErrFormat", "ingErrTooLarge", "ingErrSignature", "ingErrUpload", "ingUploading",
    "coachContextLoading", "coachContextError", "coachSent", "coachSentDetail", "coachNumbersChecked", "coachNumbersUnmatched", "coachSpeedFlag", "coachTimeout", "coachError", "coachSuggestions", "coachStop", "coachSend", ...SUGGESTIONS];
  for (const lang of ["en", "vi", "de"] as const) {
    for (const k of keys) assert.notEqual(tr(lang, k), k, `${lang}:${k}`);
    if (lang !== "en") assert.notEqual(tr(lang, "askTitle"), tr("en", "askTitle"));
  }
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { chapterRallies, parseMatchRallies } from "../src/lib/redesign/live/rally-boundaries.ts";
import { rallyKindKey, rundown, rundownCsv, tickPct } from "../src/components/redesign/v-2026-12-02/feed-logic.ts";
import { useCourtside, usesMatchChapters, watchMatchOf } from "../src/components/redesign/v-2026-12-02/store.ts";
import { MOCK_MATCH } from "../src/lib/redesign/mock/match.ts";
import type { LiveSource } from "../src/lib/redesign/live/adapter.ts";

// A synthetic rally block shaped like the match document (backend/app/analytics/match.py); no real analysis data.
const raw = {
  fps: 30,
  rallies: { method: "contact_sequence", items: [
    { index: 2, start_frame: 300, end_frame: 450, status: "candidate", source: "contact_sequence", evidence: { shuttle_coverage: 0.8, contacts: 4 } },
    { index: 1, start_frame: 32, end_frame: 236, status: "confirmed", source: "manual", validated: true, contacts: 5 },
  ] },
};

test("match-document rallies become chapters in frame order, a person's marked, its unknown share never filled", () => {
  const ch = chapterRallies(parseMatchRallies(raw)!.items, 30);
  assert.deepEqual(ch.map((r) => [r.index, r.start.frame, r.end.frame, r.origin]), [[1, 32, 236, "person"], [2, 300, 450, "automatic"]]);
  assert.equal(ch[0].start.timeSec, 32 / 30);
  assert.equal(ch[0].coverageUnknown, true);
  assert.equal(ch[1].coverageUnknown, undefined);
  assert.equal(ch[1].shuttleCoverage, 0.8);
  assert.equal(ch[0].shots, 5);
  assert.equal(rallyKindKey(ch[0]), "setByPerson");
  assert.equal(rallyKindKey(ch[1]), "candidate");
  assert.equal(rallyKindKey(null), "candidate");
});

test("the rundown and its CSV say who set a rally and leave an unknown shuttle share empty", () => {
  const ch = chapterRallies(parseMatchRallies(raw)!.items, 30);
  const rows = rundown({ rallies: ch, identityEvents: [], fps: 30 });
  assert.equal(rows[0].shuttleShare, null);
  assert.equal(rows[1].shuttleShare, 0.8);
  const lines = rundownCsv(rows, "job", "match").trim().split("\r\n");
  assert.ok(lines[0].endsWith("set_by,segmentation_status,chapter_source"));
  assert.ok(lines[1].endsWith(",,0,0,person,set_by_person,match_document"), lines[1]);
  assert.ok(lines[2].endsWith(",0.800,0,0,automatic,unvalidated,match_document"), lines[2]);
});

test("Watch uses the match document's chapters only when chosen and read for the open analysis", () => {
  const live = { jobId: "a".repeat(32) } as LiveSource;
  const ch = chapterRallies(parseMatchRallies(raw)!.items, 30);
  const base = { match: MOCK_MATCH, live, chapterSource: "pipeline" as const, matchChapters: { jobId: live.jobId, rallies: ch } };
  assert.equal(watchMatchOf(base), MOCK_MATCH);
  const chosen = { ...base, chapterSource: "match" as const };
  assert.equal(usesMatchChapters(chosen), true);
  const m1 = watchMatchOf(chosen);
  assert.equal(m1.rallies, ch);
  assert.equal(watchMatchOf(chosen), m1, "the same object until the match or the chapters change");
  assert.equal(watchMatchOf({ ...chosen, matchChapters: { jobId: "b".repeat(32), rallies: ch } }), MOCK_MATCH, "another analysis's chapters are ignored");
  assert.equal(watchMatchOf({ ...chosen, live: null }), MOCK_MATCH, "the mock never takes match chapters");
  assert.equal(useCourtside.getState().chapterSource, "pipeline", "the pipeline's candidates stay the default");
});

test("contact ticks use the chapter bar's time scale and stay on the bar", () => {
  assert.equal(tickPct(300, 30, 20), 50);
  assert.equal(tickPct(300, 30, 25), 40, "a container longer than frames / fps moves the tick with the segments");
  assert.equal(tickPct(900, 30, 20), 100);
  assert.equal(tickPct(10, 0, 20), 0);
});

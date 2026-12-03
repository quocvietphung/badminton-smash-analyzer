import test from "node:test";
import assert from "node:assert/strict";
import {
  chooseStartFromSessions, defaultJobId, earlierRuns, mapSessions, newestSession, sessionOfDigest, sessionOfSample, sha256Hex,
  sortSessions, startOffer, type AnalysisRef, type SessionsBody,
} from "../src/lib/redesign/live/sessions.ts";

// Synthetic sessions shaped like GET /api/v1/sessions. No real analysis.
const id = (c: string) => c.repeat(32);
const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);
const SHA_C = "c".repeat(64);
const body: SessionsBody = {
  sessions: [
    { session_id: `video:${SHA_B}`, source: { kind: "upload", name: "club.mp4", sample_id: null }, analyses_total: 2, failed_since_success: 1,
      running: null, active: { job_id: id("b"), status: "completed", created_at: 200, finished_at: 260, counts: { labelled_by_person: 3 } } },
    { session_id: `video:${SHA_A}`, source: { kind: "sample", name: "Sample A", sample_id: "sample-a" }, analyses_total: 3, failed_since_success: 0,
      running: { job_id: id("r"), status: "running", progress: 0.4, created_at: 500 },
      active: { job_id: id("a"), status: "completed", created_at: 100, finished_at: 400 } },
    { session_id: `video:${SHA_C}`, source: { kind: "sample", name: "Sample C", sample_id: "sample-c" }, analyses_total: 1, failed_since_success: 1,
      running: null, active: null },
  ],
};

test("mapSessions keeps one row per video with active, running and the run count", () => {
  const s = mapSessions(body);
  assert.equal(s.length, 3);
  assert.equal(s[1].analysesTotal, 3);
  assert.equal(s[1].running?.progress, 0.4);
  assert.equal(s[0].labelsByPerson, 3);
  assert.equal(s[1].labelsByPerson, null);
  assert.equal(mapSessions(null).length, 0);
  assert.equal(mapSessions({ sessions: [{ session_id: 5 as unknown as string }] }).length, 0);
});

test("sessions sort by their active analysis, newest first; a session without one is last", () => {
  const sorted = sortSessions(mapSessions(body));
  assert.deepEqual(sorted.map((x) => x.name), ["Sample A", "club.mp4", "Sample C"]);
  assert.equal(newestSession(mapSessions(body))?.name, "Sample A");
});

test("real by default opens the active analysis of the newest session, never an older run or the running job", () => {
  const s = mapSessions(body);
  assert.equal(defaultJobId(s), id("a"));
  assert.deepEqual(chooseStartFromSessions(s, null), { kind: "open", jobId: id("a"), requested: false });
  assert.equal(defaultJobId([]), null);
  assert.deepEqual(chooseStartFromSessions(mapSessions({ sessions: [body.sessions![2]] }), null), { kind: "none" });
});

test("a link names an active analysis, a running job or an unknown job", () => {
  const s = mapSessions(body);
  assert.deepEqual(chooseStartFromSessions(s, id("b")), { kind: "open", jobId: id("b"), requested: true });
  assert.deepEqual(chooseStartFromSessions(s, id("r")), { kind: "requested_not_ready", jobId: id("r"), status: "running", fallback: id("a") });
  assert.deepEqual(chooseStartFromSessions(s, id("z")), { kind: "requested_unknown", jobId: id("z"), fallback: id("a") });
});

test("session lookup by sample id and by content digest", () => {
  const s = mapSessions(body);
  assert.equal(sessionOfSample(s, "sample-a")?.name, "Sample A");
  assert.equal(sessionOfSample(s, "sample-x"), null);
  assert.equal(sessionOfDigest(s, SHA_B.toUpperCase())?.name, "club.mp4");
  assert.equal(sessionOfDigest(s, "d".repeat(64)), null);
});

test("starting a video that has a session offers open or run again; a running one cannot start", () => {
  const s = mapSessions(body);
  assert.equal(startOffer(null).kind, "run");
  assert.equal(startOffer(s[0]).kind, "open_or_rerun");
  assert.equal(startOffer(s[1]).kind, "running");
  assert.equal(startOffer(s[2]).kind, "run_again");
});

const ref = (c: string, sample: string | null, created: number): AnalysisRef => ({ jobId: id(c), status: "completed", createdAt: created, finishedAt: created + 10, name: "x", sampleId: sample });

test("earlier runs are listed for a sample only when the analyses list matches the session's count", () => {
  const s = mapSessions(body);
  // Sample A: 3 runs = active a + running r + one earlier (e).
  const all = [ref("r", "sample-a", 500), ref("a", "sample-a", 100), ref("e", "sample-a", 50), ref("b", null, 200)];
  const listed = earlierRuns(s[1], all);
  assert.equal(listed.kind, "listed");
  assert.deepEqual(listed.kind === "listed" ? listed.runs.map((r) => r.jobId) : [], [id("e")]);
  // A hidden run on this computer is still in the analyses list: the counts differ, so only the count is shown.
  const extra = [...all, ref("h", "sample-a", 10)];
  assert.deepEqual(earlierRuns(s[1], extra), { kind: "count_only", count: 1 });
  assert.deepEqual(earlierRuns(s[1], null), { kind: "count_only", count: 1 });
});

test("earlier runs of an upload are never guessed from the name", () => {
  const s = mapSessions(body);
  const all = [ref("b", null, 200), ref("q", null, 150)];
  assert.deepEqual(earlierRuns(s[0], all), { kind: "count_only", count: 1 });
  assert.deepEqual(earlierRuns(mapSessions({ sessions: [{ ...body.sessions![0], analyses_total: 1 }] })[0], all), { kind: "none" });
});

test("sha256Hex matches the known digest of 'abc'", async () => {
  const bytes = new TextEncoder().encode("abc");
  assert.equal(await sha256Hex(bytes.buffer as ArrayBuffer), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

import { SESSIONS_COPY, sessText } from "../src/lib/redesign/live/sessions-copy.ts";

test("sessions copy has every key in English, Vietnamese and German, with the same placeholders", () => {
  const keys = Object.keys(SESSIONS_COPY.en);
  for (const lang of ["vi", "de"] as const) {
    assert.deepEqual(Object.keys(SESSIONS_COPY[lang]).sort(), [...keys].sort(), lang);
    for (const k of keys) {
      const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
      assert.equal(ph(SESSIONS_COPY[lang][k]), ph(SESSIONS_COPY.en[k]), `${lang}.${k}`);
      assert.ok(SESSIONS_COPY[lang][k].trim().length > 0);
    }
  }
  assert.equal(sessText("de", "sessRuns", { n: 3 }), "Läufe: 3");
});

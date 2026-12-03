import test from "node:test";
import assert from "node:assert/strict";
import { chooseStart, newestCompleted, readJobParam, withJobParam, type PickableJob } from "../src/lib/redesign/live/select.ts";
import { bootNoteText, shortJob } from "../src/components/redesign/v-2026-12-01/boot-copy.ts";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";

// Synthetic job ids shaped like the backend's uuid4().hex. No real analysis.
const A = "a".repeat(32);
const B = "b".repeat(32);
const C = "c".repeat(32);
const jobs: PickableJob[] = [
  { jobId: C, status: "running", createdAt: 300 },
  { jobId: B, status: "completed", createdAt: 200 },
  { jobId: A, status: "completed", createdAt: 100 },
];

test("readJobParam accepts a 32-hex job id and ignores anything else", () => {
  assert.equal(readJobParam(`?job=${A}`), A);
  assert.equal(readJobParam(`job=${A.toUpperCase()}`), A);
  assert.equal(readJobParam("?job=../../etc/passwd"), null);
  assert.equal(readJobParam("?job="), null);
  assert.equal(readJobParam("?other=1"), null);
  assert.equal(readJobParam(`?job=${A}x`), null);
});

test("withJobParam writes and removes the job while keeping other parameters and the hash", () => {
  assert.equal(withJobParam("http://localhost:3002/redesign/v-2026-12-01?x=1#workbench", A), `/redesign/v-2026-12-01?x=1&job=${A}#workbench`);
  assert.equal(withJobParam(`http://localhost:3002/redesign/v-2026-12-01?job=${A}#log`, null), "/redesign/v-2026-12-01#log");
});

test("newestCompleted compares created_at, not listing order, and skips unfinished jobs", () => {
  assert.equal(newestCompleted(jobs), B);
  assert.equal(newestCompleted([...jobs].reverse()), B);
  assert.equal(newestCompleted([{ jobId: C, status: "failed", createdAt: 1 }]), null);
  assert.equal(newestCompleted([{ jobId: A, status: "completed", createdAt: null }, { jobId: B, status: "completed", createdAt: 5 }]), B);
});

test("chooseStart opens the requested completed job, else the newest completed one", () => {
  assert.deepEqual(chooseStart(jobs, A), { kind: "open", jobId: A, requested: true });
  assert.deepEqual(chooseStart(jobs, null), { kind: "open", jobId: B, requested: false });
  assert.deepEqual(chooseStart(jobs, C), { kind: "requested_not_ready", jobId: C, status: "running", fallback: B });
  assert.deepEqual(chooseStart(jobs, "d".repeat(32)), { kind: "requested_unknown", jobId: "d".repeat(32), fallback: B });
  assert.deepEqual(chooseStart([], null), { kind: "none" });
  assert.deepEqual(chooseStart([{ jobId: C, status: "queued", createdAt: 1 }], null), { kind: "none" });
});

test("boot notes name the short job id and its state in all three languages", () => {
  assert.equal(shortJob(A), "aaaaaaaa");
  for (const lang of ["en", "vi", "de"] as const) {
    const t = bootNoteText(lang, { kind: "requested_not_ready", jobId: C, status: "running" });
    assert.ok(t.includes("cccccccc"), t);
    assert.ok(!t.includes("{"), t);
    assert.ok(bootNoteText(lang, { kind: "requested_unknown", jobId: C }).includes("cccccccc"));
    assert.ok(bootNoteText(lang, { kind: "load_failed", jobId: C }).includes("cccccccc"));
    for (const k of ["bootProbing", "bootOffline", "bootEmpty", "bootChosen", "bootRetry", "bootOpenNewest", "bootStartOne"]) {
      assert.ok(COPY[lang][k]?.trim(), `${lang}.${k}`);
    }
  }
});

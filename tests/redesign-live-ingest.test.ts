import test from "node:test";
import assert from "node:assert/strict";
import {
  afterPoll, checkUpload, DEFAULT_MAX_UPLOAD_BYTES, FAIL_KEY, firstAvailable, hasFtyp, mapSamples, POLL_MS, POLL_RETRY_MS,
  remainingSec, STAGES, START_ERROR_KEY, stageStates, viewJob, type JobBody,
} from "../src/lib/redesign/live/ingest.ts";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";

// Synthetic bodies shaped like the backend's /api/v1/samples and /api/v1/analyses/{id}. No real data.
const ftyp = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
const ebml = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0, 0, 0, 0]);
const job = (over: Partial<JobBody> = {}): JobBody => ({ job_id: "f".repeat(32), status: "running", stage: "analyse", progress: 0.36, created_at: 1000, finished_at: null, source: { kind: "sample", name: "Synthetic sample" }, error: null, ...over });

test("mapSamples keeps licence, attribution and an http(s) source, and nothing else from the URL field", () => {
  const list = mapSamples({ samples: [
    { id: "s1", title: "One", available: true, duration_s: 12.5, fps: 30, width: 1280, height: 720, licence: "CC BY 4.0", attribution: "Someone", source_url: "https://example.org/v" },
    { id: "s2", available: false, licence: "", attribution: null, source_url: "javascript:alert(1)" },
  ] });
  assert.equal(list[0].licence, "CC BY 4.0");
  assert.equal(list[0].attribution, "Someone");
  assert.equal(list[0].sourceUrl, "https://example.org/v");
  assert.equal(list[1].title, "s2");
  assert.equal(list[1].licence, null);
  assert.equal(list[1].sourceUrl, null);
  assert.equal(list[1].durationSec, null);
  assert.equal(firstAvailable(list), "s1");
  assert.equal(firstAvailable([list[1]]), null);
  assert.deepEqual(mapSamples(null), []);
});

test("checkUpload applies the backend's rules: MP4 or MOV, the size limit and the ftyp box", () => {
  assert.equal(hasFtyp(ftyp), true);
  assert.equal(hasFtyp(ebml), false);
  assert.deepEqual(checkUpload({ name: "rally.MP4", type: "", size: 10 }, ftyp), { ok: true });
  assert.deepEqual(checkUpload({ name: "clip", type: "video/quicktime", size: 10 }, ftyp), { ok: true });
  assert.deepEqual(checkUpload({ name: "a.mp4", type: "video/mp4", size: 0 }, ftyp), { ok: false, reason: "empty" });
  assert.deepEqual(checkUpload({ name: "a.webm", type: "video/webm", size: 10 }, ebml), { ok: false, reason: "type" });
  assert.deepEqual(checkUpload({ name: "a.mp4", type: "video/mp4", size: DEFAULT_MAX_UPLOAD_BYTES + 1 }, ftyp), { ok: false, reason: "tooLarge" });
  assert.deepEqual(checkUpload({ name: "a.mp4", type: "video/mp4", size: 600 }, ftyp, 500), { ok: false, reason: "tooLarge" });
  assert.deepEqual(checkUpload({ name: "a.mp4", type: "video/mp4", size: 10 }, ebml), { ok: false, reason: "signature" });
});

test("stage ranges cover 0..1 without gaps, in the backend's order", () => {
  assert.equal(STAGES[0].from, 0);
  assert.equal(STAGES.at(-1)!.to, 1);
  for (let i = 1; i < STAGES.length; i++) assert.equal(STAGES[i].from, STAGES[i - 1].to);
});

test("stageStates marks earlier stages done, the current one running or failed, and unknown stages waiting", () => {
  assert.deepEqual(stageStates("analyse", "running"), ["done", "done", "running", "waiting", "waiting", "waiting"]);
  assert.deepEqual(stageStates("refine", "failed"), ["done", "done", "done", "failed", "waiting", "waiting"]);
  assert.deepEqual(stageStates("completed", "completed"), STAGES.map(() => "done"));
  assert.deepEqual(stageStates("queued", "queued"), STAGES.map(() => "waiting"));
  assert.deepEqual(stageStates("something_new", "running"), STAGES.map(() => "waiting"));
});

test("viewJob clamps progress, keeps the error only for failed jobs and measures elapsed time from backend clocks", () => {
  const v = viewJob(job({ progress: 1.7 }), 1060);
  assert.equal(v.progress, 1);
  assert.equal(v.elapsedSec, 60);
  assert.equal(v.error, null);
  assert.equal(v.name, "Synthetic sample");
  const f = viewJob(job({ status: "failed", stage: "failed", finished_at: 1030, error: { code: "timeout", message: "late" } }), 5000);
  assert.deepEqual(f.error, { code: "timeout", message: "late" });
  assert.equal(f.elapsedSec, 30);
  assert.equal(viewJob(job({ created_at: null, progress: null }), 1).elapsedSec, null);
  assert.equal(viewJob(job({ created_at: null, progress: null }), 1).progress, 0);
});

test("afterPoll keeps polling running jobs, backs off after errors, stops on failure, unknown job or completion", () => {
  assert.deepEqual(afterPoll({ ok: true, job: job() }), { next: "wait", delayMs: POLL_MS });
  assert.deepEqual(afterPoll({ ok: true, job: job({ status: "queued" }) }), { next: "wait", delayMs: POLL_MS });
  assert.deepEqual(afterPoll({ ok: false, code: "backend_offline" }), { next: "wait", delayMs: POLL_RETRY_MS });
  assert.deepEqual(afterPoll({ ok: false, code: null }), { next: "wait", delayMs: POLL_RETRY_MS });
  assert.deepEqual(afterPoll({ ok: false, code: "unknown_job" }), { next: "stop_unknown" });
  assert.deepEqual(afterPoll({ ok: true, job: job({ status: "failed" }) }), { next: "stop_failed" });
  assert.deepEqual(afterPoll({ ok: true, job: job({ status: "completed" }) }), { next: "open" });
});

test("remainingSec is only shown from measured progress above 5 %", () => {
  assert.equal(remainingSec(0.5, 60), 60);
  assert.equal(remainingSec(0.04, 60), null);
  assert.equal(remainingSec(1, 60), null);
  assert.equal(remainingSec(0.5, null), null);
});

test("every ingest error and failure key has copy in all three languages", () => {
  const keys = [...Object.values(START_ERROR_KEY), ...Object.values(FAIL_KEY), "ingFailed", "ingStageProbe", "ingStageBackground", "ingStageAnalyse", "ingStageRefine", "ingStageAnalytics", "ingStageDone", "runChip", "runChipReady", "runChipFailed"];
  for (const lang of ["en", "vi", "de"] as const) for (const k of keys) assert.ok(COPY[lang][k]?.trim(), `${lang}.${k}`);
});

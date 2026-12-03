import test from "node:test";
import assert from "node:assert/strict";
import { availabilityFrom, COACH_BODY_KEYS, isNotConfigured, QUESTION_LIMIT, SUGGESTIONS, trimQuestion } from "../src/lib/redesign/live/coach.ts";
import { COPY } from "../src/components/redesign/v-2026-12-01/copy.ts";

test("availabilityFrom reads /api/ai/status and treats 503, invalid providers and missing models as unavailable", () => {
  assert.deepEqual(availabilityFrom(200, { provider: "azure", model: "gpt-x" }), { kind: "ready", provider: "azure", model: "gpt-x" });
  assert.deepEqual(availabilityFrom(200, { provider: "ollama", model: "llama" }), { kind: "ready", provider: "ollama", model: "llama" });
  assert.deepEqual(availabilityFrom(503, { provider: "invalid", model: null }), { kind: "unavailable" });
  assert.deepEqual(availabilityFrom(200, { provider: "invalid", model: "x" }), { kind: "unavailable" });
  assert.deepEqual(availabilityFrom(200, { provider: "azure", model: "" }), { kind: "unavailable" });
  assert.deepEqual(availabilityFrom(401, null), { kind: "unavailable" });
});

test("isNotConfigured recognises the chat route's not-configured message in all three languages", () => {
  assert.ok(isNotConfigured("The Azure AI Coach is not configured or is temporarily disabled."));
  assert.ok(isNotConfigured('{"message":"Azure AI Coach ist nicht konfiguriert oder vorübergehend deaktiviert."}'));
  assert.ok(isNotConfigured("Azure AI Coach chưa được cấu hình hoặc đang tạm tắt."));
  assert.ok(!isNotConfigured("Too many requests."));
  assert.ok(!isNotConfigured(null));
});

test("the request body carries derived data only, and questions follow the route's limits", () => {
  assert.deepEqual([...COACH_BODY_KEYS], ["analysis", "language", "coachDataset"]);
  for (const k of COACH_BODY_KEYS) assert.ok(!/video|frame|image|file|path/i.test(k));
  assert.equal(trimQuestion("  hi  "), "hi");
  assert.equal(trimQuestion("x".repeat(QUESTION_LIMIT + 50)).length, QUESTION_LIMIT);
});

test("coach copy and suggestions exist in all three languages and name no physical speed unit", () => {
  const keys = [...SUGGESTIONS, "coachUnavailable", "coachSent", "coachSentDetail", "coachNumbersChecked", "coachNumbersUnmatched", "coachSpeedFlag", "coachTimeout", "coachPrivacy", "coachLiveLead"];
  for (const lang of ["en", "vi", "de"] as const) {
    for (const k of keys) assert.ok(COPY[lang][k]?.trim(), `${lang}.${k}`);
    assert.ok(COPY[lang].coachSent.includes("{kb}"));
    assert.ok(COPY[lang].coachNumbersChecked.includes("{m}") && COPY[lang].coachNumbersChecked.includes("{n}"));
    for (const k of keys) assert.ok(!/km\/h|m\/s|mph/.test(COPY[lang][k]), `${lang}.${k}`);
  }
});

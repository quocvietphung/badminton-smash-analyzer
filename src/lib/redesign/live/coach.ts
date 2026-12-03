// Pure helpers for the AI Coach of a design version. No fetch, no DOM, so they run under `node --test`.
// The Coach is the studio's own route (/api/ai/chat). It receives the analysis's derived values only: the snapshot
// built from results.json and the match document, and the backend's coach dataset. Never frames, never video.

export type CoachAvailability =
  | { kind: "checking" }
  /** The server names a provider and a model. */
  | { kind: "ready"; provider: string; model: string }
  /** The server has no valid coach configuration: the screen shows Unavailable and sends nothing. */
  | { kind: "unavailable" };

/** Reads GET /api/ai/status. A 503, an "invalid" provider or a missing model means the Coach is not configured. */
export function availabilityFrom(status: number, body: { provider?: unknown; model?: unknown } | null): CoachAvailability {
  if (status < 200 || status >= 300 || !body) return { kind: "unavailable" };
  if (body.provider === "invalid" || typeof body.model !== "string" || !body.model) return { kind: "unavailable" };
  return { kind: "ready", provider: typeof body.provider === "string" ? body.provider : "unknown", model: body.model };
}

/** HTTP answers of /api/ai/chat that mean "not configured" rather than a passing failure. */
export function isNotConfigured(message: string | null | undefined): boolean {
  if (!message) return false;
  return /not configured|nicht konfiguriert|chưa được cấu hình/i.test(message);
}

/**
 * Keys of the request body the lab sends. A test asserts that no key can carry media: the analysis snapshot and the
 * coach dataset are derived JSON, the language a code.
 */
export const COACH_BODY_KEYS = ["analysis", "language", "coachDataset"] as const;

/** The route keeps the last eight messages and at most 3,000 characters per message; the lab enforces the same. */
export const QUESTION_LIMIT = 3000;
export const trimQuestion = (text: string) => text.trim().slice(0, QUESTION_LIMIT);

/** The route answers within its 30 s limit; the studio stops a request that never starts streaming after 240 s. */
export const COACH_TIMEOUT_MS = 240_000;

/** Suggested questions, as copy keys; every one is answerable from derived data. */
export const SUGGESTIONS = ["coachSuggestMovement", "coachSuggestRallies", "coachSuggestShuttle", "coachSuggestLimits"] as const;

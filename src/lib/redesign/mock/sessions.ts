import type { CoachMessage, MockSession } from "./types.ts";

export const MOCK_SESSIONS: MockSession[] = [
  { id: "s-004", name: "Mock clip D (queued)", state: "queued", progress: null, createdLabel: "mock", durationSec: null, error: null },
  { id: "s-003", name: "Mock clip C (running)", state: "running", progress: 0.42, createdLabel: "mock", durationSec: null, error: null },
  { id: "s-002", name: "Mock clip B (completed)", state: "completed", progress: 1, createdLabel: "mock", durationSec: 312, error: null },
  { id: "s-001", name: "Mock clip A (failed)", state: "failed", progress: null, createdLabel: "mock", durationSec: null, error: "Mock error: container signature not recognised" },
];
export const MOCK_SESSIONS_EMPTY: MockSession[] = [];

export const MOCK_COACH: CoachMessage[] = [
  {
    id: "c1",
    role: "user",
    text: {
      en: "Which rally was the longest, and how sure is the tracking there?",
      vi: "Pha cầu nào dài nhất, và độ chắc chắn của việc theo dõi ở đó ra sao?",
      de: "Welcher Ballwechsel war der längste, und wie sicher ist das Tracking dort?",
    },
    citations: [],
  },
  {
    id: "c2",
    role: "coach",
    text: {
      en: "The longest mock rally is shown in the rally ledger. Shuttle coverage in it is a detection rate, not a measurement of flight. Rally boundaries are unvalidated.",
      vi: "Pha cầu mô phỏng dài nhất nằm trong sổ pha cầu. Độ phủ cầu là tỷ lệ phát hiện, không phải phép đo quỹ đạo bay. Ranh giới pha cầu chưa được kiểm chứng.",
      de: "Der längste Mock-Ballwechsel steht im Wechsel-Register. Die Ballabdeckung ist eine Erkennungsrate, keine Flugmessung. Wechselgrenzen sind nicht validiert.",
    },
    citations: [{ timeSec: 118.7, frame: 3561 }],
  },
];

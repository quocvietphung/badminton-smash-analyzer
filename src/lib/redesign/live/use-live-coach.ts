"use client";
// Headless AI Coach for any design version: availability, the derived context of the open analysis, the chat on the
// studio's /api/ai/chat route, a timeout and the studio's number check per answer. Each version draws its own UI.
// Only derived values are sent (the snapshot from results.json and the match document, and the coach dataset).
import { useEffect, useMemo, useState } from "react";
import { Chat, useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { BADMINTON_KNOWLEDGE } from "@/lib/ai/badminton-knowledge";
import { checkAnswerNumbers, collectKnownNumbers, type NumberCheckResult } from "@/lib/ai/number-check";
import type { Lang } from "../format";
import { COACH_TIMEOUT_MS, isNotConfigured, trimQuestion, type CoachAvailability } from "./coach";
import { fetchAvailability, loadCoachContext, type CoachContext } from "./coach-client";

const KNOWLEDGE_TEXT = BADMINTON_KNOWLEDGE.map((k) => `${k.title}. ${k.content}`);
export const coachText = (m: UIMessage) => m.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n");

export interface LiveCoach {
  availability: CoachAvailability;
  contextState: "loading" | "error" | "ready";
  context: CoachContext | null;
  messages: UIMessage[];
  busy: boolean;
  error: Error | undefined;
  timedOut: boolean;
  unavailable: boolean;
  canAsk: boolean;
  ask: (text: string) => boolean;
  stop: () => void;
  /** The number check of a finished assistant answer, or null while it streams or for a user message. */
  checkOf: (m: UIMessage, index: number) => NumberCheckResult | null;
}

export function useLiveCoach(jobId: string, lang: Lang, idPrefix: string): LiveCoach {
  const [availability, setAvailability] = useState<CoachAvailability>({ kind: "checking" });
  const [ctx, setCtx] = useState<{ jobId: string; state: "loading" | "error" | "ready"; data: CoachContext | null }>({ jobId, state: "loading", data: null });
  const [timedOut, setTimedOut] = useState(false);
  // One conversation per analysis: opening another analysis starts a new thread.
  const chat = useMemo(() => new Chat<UIMessage>({ id: `${idPrefix}-${jobId}`, transport: new DefaultChatTransport({ api: "/api/ai/chat" }) }), [jobId, idPrefix]);
  const { messages, sendMessage, status, stop, error } = useChat({ chat, throttle: 40 });
  const busy = status === "submitted" || status === "streaming";

  useEffect(() => {
    const ctrl = new AbortController();
    fetchAvailability(ctrl.signal).then((a) => { if (!ctrl.signal.aborted) setAvailability(a); });
    loadCoachContext(jobId, ctrl.signal).then(
      (data) => setCtx({ jobId, state: data ? "ready" : "error", data }),
      () => { if (!ctrl.signal.aborted) setCtx({ jobId, state: "error", data: null }); },
    );
    return () => ctrl.abort();
  }, [jobId]);

  useEffect(() => {
    if (status !== "submitted") return;
    const id = setTimeout(() => { setTimedOut(true); void stop(); }, COACH_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [status, stop]);

  const contextState = ctx.jobId === jobId ? ctx.state : "loading";
  const context = ctx.jobId === jobId ? ctx.data : null;
  const userTexts = useMemo(() => messages.filter((m) => m.role === "user").map(coachText), [messages]);
  const known = useMemo(() => collectKnownNumbers({ analysis: [context?.coachDataset ?? null, context?.analysis ?? null], question: userTexts, knowledge: KNOWLEDGE_TEXT }), [context, userTexts]);
  const unavailable = availability.kind === "unavailable" || isNotConfigured(error?.message);
  const canAsk = !unavailable && availability.kind === "ready" && context != null && !busy;

  const ask = (text: string) => {
    const q = trimQuestion(text);
    if (!q || !canAsk || !context) return false;
    setTimedOut(false);
    void sendMessage({ text: q }, { headers: { "X-SmashLab-Language": lang }, body: { analysis: context.analysis, language: lang, coachDataset: context.coachDataset } });
    return true;
  };
  const checkOf = (m: UIMessage, index: number) => {
    if (m.role !== "assistant" || (busy && index === messages.length - 1)) return null;
    const text = coachText(m);
    return text ? checkAnswerNumbers(text, known) : null;
  };
  return { availability, contextState, context, messages, busy, error, timedOut, unavailable, canAsk, ask, stop: () => void stop(), checkOf };
}

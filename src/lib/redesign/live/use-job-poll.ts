"use client";
// Follows one backend job for any design version: polls its status through the proxy (1.5 s, 3 s after a failed
// poll), reports each answer, and loads the evidence files when it completes. The rules are in ingest.ts (afterPoll).
import { useEffect, useRef } from "react";
import { afterPoll, viewJob, type JobView } from "./ingest";
import { pollJob } from "./ingest-client";
import { loadLiveAnalysis, type LiveLoad } from "./load";

export interface JobPollHandlers {
  onView: (view: JobView) => void;
  onPollError: () => void;
  onFailed: () => void;
  /** The backend no longer knows the job. */
  onUnknown: () => void;
  /** Completed: the loaded analysis, or null when its files could not be read. */
  onDone: (loaded: Extract<LiveLoad, { ok: true }> | null) => void;
}

export function useJobPoll(jobId: string | null, handlers: JobPollHandlers): void {
  const h = useRef(handlers);
  useEffect(() => { h.current = handlers; });
  useEffect(() => {
    if (!jobId) return;
    const ctrl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      const answer = await pollJob(jobId, ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (answer.ok) h.current.onView(viewJob(answer.job, Date.now() / 1000));
      else h.current.onPollError();
      const step = afterPoll(answer.ok ? answer : { ok: false, code: answer.code });
      if (step.next === "wait") { timer = setTimeout(tick, step.delayMs); return; }
      if (step.next === "stop_unknown") { h.current.onUnknown(); return; }
      if (step.next === "stop_failed") { h.current.onFailed(); return; }
      const name = answer.ok ? (answer.job.source?.name || jobId) : jobId;
      const loaded = await loadLiveAnalysis(jobId, name).catch(() => null);
      if (ctrl.signal.aborted) return;
      h.current.onDone(loaded && loaded.ok ? loaded : null);
    };
    void tick();
    return () => { ctrl.abort(); if (timer) clearTimeout(timer); };
  }, [jobId]);
}

"use client";
// Shot suggestions for the contacts of the open analysis, for any design version. It reads the sessions, the person's
// labels of the analyses on this computer, and the evidence of the open analysis, then builds the suggester. Unavailable
// (never a guess) when the match document or the shuttle evidence cannot be read.
import { useEffect, useMemo, useState } from "react";
import { listLiveSessions } from "../load";
import { parseMatchContacts, type MatchContacts } from "../contacts";
import { loadShotCorpus, loadShotInput, type Corpus } from "./corpus";
import { extractShotFeatures, type ShotFeatures, type ShotInput } from "./features";
import { buildSuggester, type Suggestion, type Suggester } from "./suggest";

export type SuggestionsState =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "ready"; suggester: Suggester; corpus: Corpus; contacts: MatchContacts; features: Map<string, ShotFeatures>; /** The evidence the features came from (shuttle detections, boxes). */ input: ShotInput; jobId: string; suggestionFor: (id: string) => Suggestion | null };

/**
 * `raw` is the match document the version already holds (read again after each save); `rev` changes when it does, so
 * the person's new label joins the training set. Without a document nothing is shown.
 */
export function useShotSuggestions(jobId: string | null, raw: unknown, rev: number | string): SuggestionsState {
  const [corpus, setCorpus] = useState<{ key: string; value: Corpus | "error" } | null>(null);
  const [input, setInput] = useState<{ key: string; value: Awaited<ReturnType<typeof loadShotInput>> | "error" } | null>(null);
  const key = jobId ? `${jobId}:${rev}` : "";
  const hasDoc = raw != null;

  useEffect(() => {
    if (!jobId || !hasDoc) return;
    const ctrl = new AbortController();
    const k = `${jobId}:${rev}`;
    loadShotInput(jobId, ctrl.signal, raw).then((v) => { if (!ctrl.signal.aborted) setInput({ key: k, value: v ?? "error" }); }, () => { if (!ctrl.signal.aborted) setInput({ key: k, value: "error" }); });
    listLiveSessions(ctrl.signal).then((s) => loadShotCorpus(s, ctrl.signal)).then(
      (v) => { if (!ctrl.signal.aborted) setCorpus({ key: k, value: v }); },
      () => { if (!ctrl.signal.aborted) setCorpus({ key: k, value: "error" }); },
    );
    return () => ctrl.abort();
    // `raw` is the document of `rev`; reading again on its identity would repeat the reads without a new save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, rev, hasDoc]);

  return useMemo<SuggestionsState>(() => {
    if (!jobId || !hasDoc) return { kind: "loading" };
    const inp = input?.key === key ? input.value : null;
    const cor = corpus?.key === key ? corpus.value : null;
    if (inp === "error") return { kind: "unavailable" };
    if (!inp || !cor) return { kind: "loading" };
    // Without a corpus (sessions unreadable) the rules still answer; the learned model needs the person's labels.
    const c: Corpus = cor === "error" ? { examples: [], labelledJobs: 0, unreadable: 0 } : cor;
    const contacts = parseMatchContacts(raw);
    if (!contacts) return { kind: "unavailable" };
    const features = extractShotFeatures(inp.input);
    const suggester = buildSuggester(c.examples);
    const rowById = new Map(contacts.rows.map((r) => [r.id, r]));
    const suggestionFor = (id: string): Suggestion | null => {
      const f = features.get(id), r = rowById.get(id);
      return f && r ? suggester.suggest(id, r.frame, f, `${jobId}:${id}`) : null;
    };
    return { kind: "ready", suggester, corpus: c, contacts, features, input: inp.input, jobId, suggestionFor };
  }, [jobId, hasDoc, raw, input, corpus, key]);
}

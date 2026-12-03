"use client";

import { useEffect, useState } from "react";
import { loadMatchDocument } from "../../../lib/redesign/live/corrections-client";
import type { LiveSource } from "../../../lib/redesign/live/adapter";

export type DocRead = { key: string; raw: unknown; ok: boolean };

/** The match document of the open analysis (for ground-truth.json), read again with each corrections reread. */
export function useMatchDoc(live: LiveSource | null, rev: number): DocRead | null {
  const key = live ? `${live.jobId}:${rev}` : "";
  const [doc, setDoc] = useState<DocRead | null>(null);
  useEffect(() => {
    if (!live) return;
    const ctrl = new AbortController();
    loadMatchDocument(live.jobId, ctrl.signal)
      .then((raw) => setDoc({ key, raw, ok: true }))
      .catch(() => { if (!ctrl.signal.aborted) setDoc({ key, raw: null, ok: false }); });
    return () => ctrl.abort();
  }, [live, key]);
  return doc && doc.key === key ? doc : null;
}

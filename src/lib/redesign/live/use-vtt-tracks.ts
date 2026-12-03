"use client";
// Attaches WebVTT text (from vtt.ts) to a <video> as <track> elements and reports a metadata track's active cues, for
// any design version. The text becomes a local Blob URL (no network); the browser's TextTrack API then tells the page
// which cue is active while the video plays or seeks, the way Vidstack and media-chrome drive chapters and captions.
import { useEffect, useState, type RefObject } from "react";
import { parseEventCue, type EventCuePayload } from "./vtt";

/** Object URLs for WebVTT texts; revoked when the text changes or the component unmounts. Null on the server. */
export function useVttUrl(text: string | null): string | null {
  const [made, setMade] = useState<{ text: string; url: string } | null>(null);
  useEffect(() => {
    if (!text || typeof URL.createObjectURL !== "function") return;
    const u = URL.createObjectURL(new Blob([text], { type: "text/vtt" }));
    let live = true;
    void Promise.resolve().then(() => { if (live) setMade({ text, url: u }); });
    return () => { live = false; URL.revokeObjectURL(u); };
  }, [text]);
  return text && made?.text === text ? made.url : null;
}

/**
 * Sets the metadata track with this label to "hidden" (so it fires cuechange without drawing captions) and calls
 * back with the payloads of its active cues. `src` re-runs the effect when the video source changes.
 */
export function useEventCues(ref: RefObject<HTMLVideoElement | null>, label: string, src: string | null, trackUrl: string | null): EventCuePayload[] {
  const key = `${src ?? ""}|${trackUrl ?? ""}`;
  const [state, setState] = useState<{ key: string; list: EventCuePayload[] }>({ key: "", list: [] });
  useEffect(() => {
    const v = ref.current;
    if (!v || !src || !trackUrl) return;
    const setActive = (list: EventCuePayload[]) => setState({ key, list });
    let track: TextTrack | null = null;
    const onChange = () => {
      const list: EventCuePayload[] = [];
      const cues = track?.activeCues;
      if (cues) for (let i = 0; i < cues.length; i++) {
        const c = cues[i] as VTTCue;
        const p = parseEventCue(c.text);
        if (p) list.push(p);
      }
      setActive(list);
    };
    const attach = () => {
      for (let i = 0; i < v.textTracks.length; i++) {
        const t = v.textTracks[i];
        if (t.label === label) { track = t; break; }
      }
      if (!track) return false;
      track.mode = "hidden";
      track.addEventListener("cuechange", onChange);
      return true;
    };
    // The <track> element may be added after the video; try now and again when tracks are added.
    const onAdd = () => { if (!track && attach()) v.textTracks.removeEventListener("addtrack", onAdd); };
    if (!attach()) v.textTracks.addEventListener("addtrack", onAdd);
    return () => {
      v.textTracks.removeEventListener("addtrack", onAdd);
      track?.removeEventListener("cuechange", onChange);
    };
  }, [ref, label, src, trackUrl, key]);
  return state.key === key ? state.list : [];
}

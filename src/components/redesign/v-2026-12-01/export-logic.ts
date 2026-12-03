// Offline evidence export. Idea from VIA (BSD-2-Clause, https://gitlab.com/vgg/via): annotations leave the page as plain
// files made in the browser, with no server round trip. Here the raw output and the manual corrections are separate files.
import type { MockMatch } from "../../../lib/redesign/mock/types.ts";
import { applyCorrections, serializeCorrections, type Correction } from "./review-logic.ts";

export interface ExportFile { id: "raw" | "corrections" | "shots" | "derived"; name: string; mime: string; text: string; rows: number }

const NOTICE = "Mock data: design study, not an analysis result";

/** RFC 4180 style quoting: wrap when a field holds a comma, quote or line break. */
export function csvCell(v: string | number | null): string {
  const s = v == null ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: (string | number | null)[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Raw model output as the product stores it: never edited by a correction. */
export function rawJson(match: MockMatch): string {
  return JSON.stringify({
    schema: "smashlab.raw.mock/1", mock: true, notice: NOTICE, immutable: true,
    video: { fps: match.fps, frameCount: match.frameCount, durationSec: match.durationSec },
    validation: { rallySegmentation: "unvalidated", shotClassification: "unvalidated" },
    rallies: match.rallies, shots: match.shots, identityEvents: match.identityEvents,
  }, null, 2);
}

/** One row per shot. Missing image motion is written as "Unavailable", never as 0. Positions are court-plane estimates. */
export function shotsCsv(match: MockMatch): string {
  return toCsv(
    ["rally", "shot_in_rally", "player", "time_sec", "frame", "label", "label_status", "image_motion_px_per_s", "court_x_estimate", "court_y_estimate"],
    match.shots.map((s) => [s.rally, s.indexInRally, s.player, s.evidence.timeSec.toFixed(2), s.evidence.frame, s.label, "unvalidated",
      s.imageMotionPxPerSec == null ? "Unavailable" : Math.round(s.imageMotionPxPerSec), s.at.x.toFixed(3), s.at.y.toFixed(3)]),
  );
}

/** Identity after corrections: derived, written to its own file so it can be dropped and rebuilt from raw + corrections. */
export function derivedJson(match: MockMatch, corrections: Correction[]): string {
  const derived = applyCorrections(match.identityEvents, corrections);
  return JSON.stringify({
    schema: "smashlab.derived.mock/1", mock: true, notice: NOTICE,
    basedOn: ["raw.json", "corrections.json"],
    identity: derived.map((d) => ({ eventId: d.event.id, frame: d.event.evidence.frame, timeSec: d.event.evidence.timeSec, rawPlayer: d.event.player, player: d.player, status: d.status, correctionSeq: d.correction?.seq ?? null })),
  }, null, 2);
}

export function buildExportFiles(match: MockMatch, corrections: Correction[]): ExportFile[] {
  return [
    { id: "raw", name: "smashlab-mock-raw.json", mime: "application/json", text: rawJson(match), rows: match.rallies.length + match.shots.length + match.identityEvents.length },
    { id: "corrections", name: "smashlab-mock-corrections.json", mime: "application/json", text: serializeCorrections(corrections), rows: corrections.length },
    { id: "derived", name: "smashlab-mock-derived.json", mime: "application/json", text: derivedJson(match, corrections), rows: match.identityEvents.length },
    { id: "shots", name: "smashlab-mock-shots.csv", mime: "text/csv", text: shotsCsv(match), rows: match.shots.length },
  ];
}

export const byteLength = (text: string): number => new TextEncoder().encode(text).length;

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  return `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
}

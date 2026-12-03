// The backend's files of one analysis, grouped by role, as every version lists them: the annotated video, the raw
// output (never edited), and the derived results (rebuilt from raw + corrections). Served read-only through the
// studio's proxy (artifactUrl). Plain-file export as in VIA (BSD-2-Clause, idea only).
export const EXPORT_GROUPS = [
  { id: "video", files: ["annotated.mp4"] },
  { id: "raw", files: ["shuttle_trajectory.json"] },
  { id: "derived", files: ["analysis.json", "results.json", "rallies.json", "identity_events.json", "player_tracks.json", "shots.json", "metrics.json", "court_coordinates.json"] },
] as const;

/** Saves text made in the browser as a file in the reader's downloads; no request is made. */
export function saveText(name: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

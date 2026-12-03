# v-2026-12-02 — "Courtside"

A broadcast theatre. The studio is organised like a sports broadcast: a black channel bar at the top (Watch, Library,
New run, Review, Ask, numbered 1 to 5 and switchable with those keys), the video as the centre of the page with a
scorebug in its corner (rally n of N, time, frame, players with a box in this frame) and lower thirds for identity
events at the playhead, a chapter scrubber of rally candidates under it, and an evidence rail beside it that scrolls
with the playhead like a transcript. The visual language is a graphics package: condensed uppercase labels, a black
slab with one signal yellow, flat surfaces without borders or shadows, jersey-number badges for Player 1 to 4 (the
number, not the colour, carries the identity). Light by default, dark with the system or the switch.

It opens real data from its first commit: the newest completed local analysis, or the one named by `?job=<id>`, plays
`annotated.mp4` (or the source video with the lab's own lens) frame by frame on the shared playhead. The offline
example appears only when the backend does not answer, has nothing completed, or the reader chose it.

## How it differs from earlier versions

**v-2026-11-30 "Almanac"** is a light paper ledger read top to bottom, with serif headings, a margin of evidence and a
floating bottom dock. **v-2026-12-01 "Cutting Room"** is a dark editing suite with a left icon rail, bordered panels,
resizable panes and a multitrack canvas timeline. Courtside has neither a dock nor a rail: navigation is a top channel
bar; there are no panes to resize and no boxed panels; the timeline is a single chapter bar (one block per rally
candidate, Vidstack-style) with data-density strips (Rerun-style) instead of event lanes; evidence is a following rail,
not a table or a margin; and the video carries its own broadcast graphics (scorebug, lower third, lens).

## Technology integrated today

| Technology | Where it is visible | Source studied |
|---|---|---|
| WebVTT chapters and metadata tracks through the TextTrack API (platform; own builder in `src/lib/redesign/live/vtt.ts`) | Watch: the video carries a `chapters` track of rally candidates and a hidden `metadata` track of identity events; the lower third shows the active cues from `cuechange` | Vidstack Player (MIT) chapter slider and text tracks; media-chrome and Video.js chapter support (ideas) |
| Chapter segments with gap filling and per-chapter fill (adapted from Vidstack, MIT) | Watch: the chapter scrubber under the video | Vidstack `slider-chapters.ts` (`#fillGaps`, `#calcPercent`) |
| Image-space lens: player boxes with filled label headers, dashed when uncertain, shuttle trail (own code, `live/overlay.ts`) | Watch with "Source + lens": drawn on a canvas over the source video from `player_tracks.json` and `shuttle_trajectory.json` | FiftyOne looker overlays (Apache-2.0, idea only) |
| Data-density strips per stream (own code, `densityStrips`) | Watch: one strip per player and one for the shuttle, under the chapter bar | Rerun time panel data-density graph (MIT/Apache-2.0, idea only) |
| Following evidence rail (own code) | Watch: the rail follows the playhead until the reader scrolls it | Rerun's follow mode and transcript panels (ideas only) |
| Media keys (own code) | Space or K, arrows, Shift + arrows, [ and ], 1 to 5 | Plyr and Video.js hotkeys (ideas only) |
| Frame snapshot with an evidence stamp (platform canvas, own code) | Watch: "Save frame" makes a PNG of the frame on screen with the lens and its time and frame, in the browser | FiftyOne's looker export and CVAT's frame export (ideas only) |
| Native `<dialog>` keyboard sheet (platform) | `?` or the Keys button | Plyr and Video.js documented shortcuts (ideas only) |
| Rundown with stop and loop at a rally's end (own code) | Watch: running order of rally candidates; the transport's "At the rally's end" mode | Broadcast running orders; Vidstack and media-chrome chapter navigation (ideas only) |
| Review preview with a focused track (own code on the shared overlay index) | Review: the event's frames with the corrected track emphasised and tracker ids shown | CVAT and Label Studio review views (ideas only); FiftyOne label focus (idea only) |
| Plain-file export by role, CSV made in the browser (own code) | Library → Files: raw, derived, corrections, rundown.csv | VIA (BSD-2-Clause, idea only: offline plain-file export) |
| Identity status strips from `segments` with pattern-coded states (own code, `live/segments.ts`) | Watch: "Identity status" strips per player and the next-problem jump | Grafana state timeline (AGPL-3.0, idea only); Rerun time panel (idea only) |
| Rally boundary editor: `rally_boundary` corrections, rally list read back from the match document, supersede preview (own code, `live/rally-boundaries.ts`) | Review: "Rally boundaries" table and editor | SmashLab backend contract; CVAT and Label Studio segment review (ideas only) |
| Region strip with slider handles and a draggable band (`live/region.ts` adapted from wavesurfer.js regions, BSD-3-Clause; own component `boundary-strip.tsx`) | Review: the strip under the rally preview; I and O keys | wavesurfer.js regions plugin |
| Contact review queue with decision, player, shot label and auto-advance (own code, `live/contacts.ts`) | Review: "Contact candidates" | SmashLab studio match dashboard (same corrections); CVAT and Label Studio review queues (ideas only) |

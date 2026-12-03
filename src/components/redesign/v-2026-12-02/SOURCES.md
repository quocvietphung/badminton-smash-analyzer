# Sources for v-2026-12-02

No npm package was added. The version uses packages already installed: zustand 5.1.0 (MIT), lucide-react (ISC),
and the shared real-data layer in `src/lib/redesign/live/`.

| Source | Licence (checked) | What was read | How it is used |
|---|---|---|---|
| Vidstack Player, https://github.com/vidstack/player | MIT (LICENSE read) | `packages/vidstack/src/components/ui/sliders/time-slider/slider-chapters.ts`, text-track core, package.json (1.15.7, deprecated in favour of Video.js 10) | `chapterSegments` and `segmentFill` in `src/lib/redesign/live/vtt.ts` are adapted from `#fillGaps` and `#calcPercent`, with a header naming source, licence and URL; entry in THIRD_PARTY_NOTICES.md. No package installed. |
| FiftyOne, https://github.com/voxel51/fiftyone | Apache-2.0 (LICENSE read) | `app/packages/looker/src/overlays/detection.ts` (box stroke, dashed outline, filled label header) | Idea only: the lens draws boxes with a filled header and a dashed outline for uncertain identities; own code in `theater.tsx` and `live/overlay.ts`. |
| Rerun, https://github.com/rerun-io/rerun | MIT OR Apache-2.0 (LICENSE-MIT read) | `crates/panels/re_time_panel/src/data_density_graph.rs`, time panel structure | Idea only: data-density strips per stream; own code `densityStrips`. |
| floodlight, https://github.com/floodlight-sports/floodlight | MIT (LICENSE read) | README: pitch plotting, positions and overlays as separate layers | Idea only: the court plane as its own layer with positions at the playhead. |
| Plyr, https://github.com/sampotts/plyr | MIT (LICENSE read) | Licence and documented keyboard shortcuts | Idea only: media keys (K, arrows). |

## Later in the same run

No package was added. Ideas only: CVAT (MIT, review view with the selected track emphasised), Grafana (AGPL-3.0, state
timeline) and Rerun (per-entity time panel) for the identity status strips, VIA (BSD-2-Clause, plain-file export) for
Library → Files, FiftyOne (Apache-2.0, frame export with labels) for Save frame. The ARIA radio-group keys follow the
WAI-ARIA Authoring Practices radio pattern (W3C document, no code).

## Second run (2 Dec 2026, 05:00 Berlin)

No package was added.

| Source | Licence (checked) | What was read | How it is used |
|---|---|---|---|
| wavesurfer.js, https://github.com/katspaugh/wavesurfer.js | BSD-3-Clause (LICENSE read) | `src/plugins/regions.ts` (`SingleRegion`, `_onUpdate`, resize handles) | `moveRegion` in `src/lib/redesign/live/region.ts` is adapted (header, THIRD_PARTY_NOTICES entry); `boundary-strip.tsx` is our own component: slider handles with arrow, Shift, Page, Home and End keys, a draggable band, the window frozen during a drag. |
| Editing-suite in and out points (common convention of video editors) | — | — | I and O take the preview frame as a rally's first and last frame in the rally editor. |


## Third run (2 Dec 2026, 10:00 Berlin)

No package was added.

| Source | Licence (checked) | What was read | How it is used |
|---|---|---|---|
| Label Studio, https://github.com/HumanSignal/label-studio | Apache-2.0 (LICENSE read) | `web/libs/editor/src/core/settings/keymap.json` | Idea only: a documented keymap per task, scoped to the tool. `review-keys.ts` maps the contact panel's keys; the keyboard sheet lists them. |
| SmashLab studio, `src/lib/match/analytics.ts` | this repository | `buildGroundTruth`, `parseMatchDocument` | Called as is by `src/lib/redesign/live/ground-truth.ts` (same file as the studio's dashboard export). |

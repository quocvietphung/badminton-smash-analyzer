# Reference review: licences and reuse decisions

Reviewed on 15 Nov 2026 with `gh api` (licence field and the LICENSE file). Code was read to understand the approach. No code was copied.

| Repository | Licence (verified) | What was read | Decision |
| --- | --- | --- | --- |
| `HAO-xianmi/badminton_analysis-system` | MIT | README and `src/` layout (`tracker.py`, `analyzer.py`, `calibrate.py`). Approach: YOLOv8 with ByteTrack through Ultralytics, homography calibration, rally distance. | Approach only. The Ultralytics runtime is AGPL-3.0, so it is not used. No code copied. |
| `m11ahmed/Badminton-Tracker` | MIT (LICENSE file) | Module list of `src/badminton_tracker/` (`court.py`, `court_detection.py`, `court_tracking.py`, `players.py`, `player_cache.py`) and `tests/test_court.py`. A TrackNetV3 copy is vendored in `vendor/tracknetv3`. | Approach only. No code copied. The vendored TrackNetV3 licence was not checked, so it is not reused. |
| `amramer/Badminton-VisionAI` | "All rights reserved" (LICENSE.txt: exclusive property, restrictions) | Licence only. | Not used. No code, weights or assets copied. |
| `hironaka-iori/BadmintonPoseAI` | MPL-2.0 (LICENSE). Built on YOLOv8 (Ultralytics, AGPL-3.0). | Licence only. | Not used. |

## What the studio uses

| Component | Source and licence | Use |
| --- | --- | --- |
| Player detection | YOLOX-s ONNX from opencv_zoo, Apache-2.0 | Person boxes (COCO class 0). This is a YOLO-family detector, not an Ultralytics package. |
| Shuttle tracking | TrackNetV3 checkpoints, MIT (qaz812345/TrackNetV3), exported to ONNX | Shuttle heatmaps and InpaintNet refinement. |
| Multi-object tracking | Own implementation of a ByteTrack-style two-stage association with constant-velocity Kalman prediction, described in the ByteTrack paper (Zhang et al., 2022). No ByteTrack code copied. | Temporary track IDs before identity logic. |
| Court geometry | Own implementation of the classical method in `court.py` and a manual four-corner fallback | Homography to the doubles template. |
| Offline pose | MediaPipe Tasks Vision, Apache-2.0 (studio modules kept) | Existing pose modules are kept. Backend pose is not yet implemented. |
| Match analytics | Own implementation in `backend/app/analytics/match.py`: contact candidates from shuttle turns near tracked players, rally boundaries, a speed gate and manual labels. No external code. | The match dashboard. Every output is marked as a candidate or unvalidated. |
| Shot classification | No trained model. The build has only own, narrow court-path rules and manual labels. | A short path ending near the net may be suggested as `net_shot`; long paths remain unknown. Every suggestion is `heuristic_unvalidated`. |

## Reviewed for speed and shot-type methods (15 Nov 2026)

Read from the repositories or papers listed. Code was read to understand the method. No code was copied.

| Source | Licence (verified) | What was read | Decision |
| --- | --- | --- | --- |
| `Va6lue/BST-Badminton-Stroke-type-Transformer` (BST, stroke classification) — **removed from SmashLab** | MIT (LICENSE opened and verified: Copyright 2025 Jing-Yuan Chang) | README: inputs are the shuttle trajectory, player skeleton and court position; output is stroke classes (18 to 35 depending on the dataset). Trained weights and training scripts are linked. | Approach only. Not used: the software licence is clear, but its trained weights depend on labelled datasets with separate terms and the classes have not been validated on SmashLab footage. No code or weights copied. | Decision: not used. Its checkpoint is not in the product, the Docker image, or the studio. The stroke labels come from the trajectory-rules/v1 estimate instead.
| `wywyWang/CoachAI-Projects` (ShuttleSet data, ShuttleNet forecasting) | MIT for the repository (LICENSE file read). The ShuttleSet data has no separate licence; the README asks for a citation (arXiv 2306.04948). | 18 shot classes; forecasting baseline. | Not used now. Confirm the data terms with the authors before any published training on it. |
| Huang, "A Real-Time, Vision-Based System for Badminton Smash Speed Estimation" (arXiv 2509.05334) | Paper CC BY 4.0. No code released. | Speed is pixel displacement times a metres-per-pixel scale, which the user sets from a line at the impact depth. Assumes a flight plane perpendicular to the camera. Reports MAE 66.4 km/h against a radar gun on 20 smashes. | Not used. The method is a 2D estimate from one camera and a manual scale; it is not valid for general shots. The build shows no speed. |

## Reviewed for the contact, shot-type and speed modules (16 Nov 2026)

| Source | Licence (verified) | What was read | Decision |
| --- | --- | --- | --- |
| `Harsh-184/Badminton-shot-tracking` | No licence found (no LICENSE file, no sidebar licence). | `src/main.py` and `src/utils/shuttle_tracker.py`: a contact is flagged when the shuttle candidate is within 25 px of a pose line, its speed is above 2 px per frame over a 5-frame window, and a 0.25 s cooldown has passed. Shuttle tracking uses MOG2 background subtraction. Its speed is pixel displacement, not physical speed. No tests, no evaluation numbers. | Idea only: a proximity gate, a motion gate and a cooldown as temporal filters. No code copied, nothing reused, because the licence is missing. SmashLab's detector is its own and reports image motion only as px/s. |
| `MaxLinCode/BaddieVision` | MIT (Copyright 2026 Max Lin). The README says the TrackNet component keeps its own licence and detector or pose assets keep upstream terms. | Directory and file names, `docs/independent-rally-segmenter.md` and LICENSE (individual source files were not read). The README reports rally segmentation with macro frame F1 0.718 and ROC AUC 0.890 on 126 rallies from a small private dataset, and states these are not a public benchmark. The shot classifier has no reported metrics. | Approach documentation only. No code, weights or metrics are reused. Their numbers are not evidence for SmashLab. Their TrackNet and asset licences must be checked separately before any reuse. |
| Huang et al., "Monocular Badminton Speed Estimation with Air Drag and Court Geometry" (arXiv 2611.00031) | Paper CC BY 4.0. No code released ("will be made publicly available"). No dataset licence; data only on request. | Equations and validation design: pinhole projection, gravity plus quadratic drag, RK4, robust nonlinear least squares, free-ray and net-plane parameterisations, multiple starts and sensitivity checks. 51 selected shots from two private 240 FPS sessions; 8.6% is against a drag-based stereo reference, not radar. | Scientific method only. SmashLab's implementation in `backend/app/physics/` is original and independently tested. No paper code, weights or data are used. The UI says not radar validated and rejects Sample A rather than quoting its exploratory candidate. |
| `jhwang7628/monotrack` (CVPR 2022) | Adobe Research License: noncommercial research restriction. | Monocular trajectory fitting methodology and camera/trajectory ambiguity. | Methodology only. No code, model or asset copied. Not a runtime dependency. |
| `samkang10/badminton-shuttlecock-simulator` | MIT. | README and numerical-verification approach: RK4/Euler checks, zero-drag/free-fall cases, terminal velocity and synthetic trajectories. | Validation ideas only; SmashLab uses its own RK4 and synthetic generator. No source file copied. |
| `Alexanderyk6/FreeTrack` | Commercial-use terms not verified. | Six-point calibration and geometric back-projection approach described by the project. | Methodology only. No code or weights copied. |
| Own: contact detector v2 (`backend/app/analytics/match.py`, `detect_contacts`) | Own implementation. | Turn angle over ±3 detected frames, step thresholds, proximity to tracked player boxes, de-duplication by score, and a rejection reason for every rejected turn. The score is a heuristic blend and is labelled uncalibrated. | Automatic candidates are shown with their evidence and rejection reasons, and marked unvalidated. They are never treated as confirmed contacts. |
| Own: heuristic shot types (`backend/app/analytics/shots.py`, model `heuristic-court-rules-v1`) | Own rules. Not a trained model; no weights. | Court-plane travel of the shuttle over 0.6 s after a contact. A short path ending near the net can be suggested as a net shot. Long travel is left unknown because one camera cannot safely separate clear from smash. | Labelled `heuristic_unvalidated`. Not a classifier, not a model, not measured accuracy. A person's label always overrides it. |
| Own: image-motion HUD (`backend/app/analytics/match.py`) | Own implementation. | Average path length of detected, non-interpolated shuttle points around a contact divided by elapsed time. | Reported only as px/s with frame/time evidence. Automatic candidates may show a value on the timeline; only confirmed contacts enter headline and per-player maxima. Never presented as km/h. |

## Decisions recorded 26 Nov 2026

| Reference | Licence (checked) | Decision |
|---|---|---|
| CourtKeyNet (`Cracked-ANJ/CourtKeyNet` on Hugging Face; code `adithyanraj03/CourtKeyNet`) | MIT: the model-card tag and the repository LICENSE file | Not downloaded. The weights `pretrained/courtkeynet_base.safetensors` (4.98 MB) need PyTorch on the host to export ONNX. Waiting for the owner's approval. |
| MediaPipe Pose Landmarker (`pose_landmarker_lite.task`, 5.8 MB from Google storage) and the `mediapipe` 1.2.3 package | Apache-2.0 for the package (PyPI metadata). The model file's licence is to be confirmed from its model card before any download. | Not downloaded. The package requires `opencv-contrib-python`, which conflicts with the pinned `opencv-python-headless`. Waiting for the owner's approval. |
| Ultralytics YOLO models, used by some reviewed repositories | AGPL-3.0 | Not used. |
| FreeTrack, shuttlesense, PenguinPush/goodminton | No licence file on GitHub | Not used. No code, weights or text copied. |
| BADGE | MIT (per the earlier review) | Not used. The Coach data report is written without a language model (`src/lib/ai/coach-report.ts`). |
| TrackNetV3 and YOLOX-s INT8 copies | Derived locally from the MIT TrackNetV3 and the Apache-2.0 YOLOX-s (opencv_zoo) models already on disk | Written by `backend/tools/quantize_int8.py`; nothing downloaded. FP32 stays the default. INT8 is opt-in and must agree with FP32 (`backend/tools/compare_precision.py`). |

## Reviewed for studio UI (28 Nov 2026, nightly)

| Source | Licence (checked) | What was read | Decision |
|---|---|---|---|
| `yo-WASSUP/Good-Badminton` | Apache-2.0 (README states code and ball weights; RTMPose/YOLOX weights keep upstream Apache-2.0) | README only (page fetch; the repository was not attached to this session). Gradio UI with court correction, overlays, rally numbers, `detections.jsonl`. No timeline view and no tests mentioned. | Approach only. No code copied. Its YOLO weights are not used. |
| `hobtech-0310/bad-match-annotator` | No LICENSE file found | README only. Frame stepping (1 and 5 frames), variable speed, shot list with jump and loop, JSON save/load. | Idea only (keyboard frame stepping). Nothing copied. SmashLab's `transportKeyAction` is its own code. |
| `alvinjiang1/tennis-annotation-tool` | MIT (README licence section; LICENSE file contents not opened) | README only. Seek bar plus frame back/forward buttons and keyboard shortcuts. No event list or jump-to-annotation described. | Confirms frame buttons beside a seek bar. No code copied. |
| `iroblesrazzaq/RallyClip` | AGPL-3.0 | README only. Reviews detected points and saves boundary edits. | Not used. AGPL. No code or text copied. |
| `hobtech-0310/bad-match-annotator` (second look) | No LICENSE file found | Its shot list lets the user jump to an entry. | Idea only: previous/next event buttons and the `[` / `]` keys in the evidence viewer (`adjacentEvent`, own code). Jumps go to identity events only; nothing is inferred about shots. |

## Reviewed for studio UI (29 Nov 2026, nightly)

| Source | Licence (checked) | What was read | Decision |
|---|---|---|---|
| `hobtech-0310/bad-match-annotator` (third look) | No LICENSE file found | README: a recorded-shot list table that jumps to an entry and loops. It does not mention highlighting the current entry. | Idea only: keep the event list tied to the playhead. SmashLab marks the latest identity event at or before the current frame (`activeEventIndex`, own code, the highlight is our own addition) and shows the frame index beside each time. Nothing copied. |

## Reviewed for studio UI (29 Nov 2026, nightly, second change)

| Source | Licence (checked) | What was read | Decision |
|---|---|---|---|
| `katspaugh/wavesurfer.js` (Timeline plugin) | BSD-3-Clause (LICENSE file) | `src/plugins/timeline.ts`: tick spacing is chosen from pixels per second, so labels get sparser as the view gets longer. | Idea only: a time ruler above the evidence timeline with an adaptive "round" step (`rulerTicks`, own code and own step table). Each tick sits on a whole frame index and shows the frame on hover. Nothing copied. |
| `ticahere/VIRD-demo` | No LICENSE file found | README: rally menu and synchronized video panel (Unity VR prototype). | Not used. No licence; no code or text copied. |

## Reviewed for studio UI (29 Nov 2026, nightly, third change)

| Source | Licence (checked) | What was read | Decision |
|---|---|---|---|
| `muxinc/media-chrome` | MIT (repository page; LICENSE file not opened) | README only: a media time range control with a time display. The hover behaviour was not described on the page and was not verified. | Idea only: a position readout that follows the pointer over the seek bar. SmashLab shows "seconds · frame index" for the frame under the pointer on the evidence timeline (`frameAtFraction`, own code; click-to-seek uses the same function, so the shown frame is the frame reached). Nothing copied. |
| `arthur900530/automated-hit-frame-detection-for-badminton-match-analysis` | MIT (repository page) | README only. Command-line pipeline, no UI, no tests visible. | Not used. Hit-frame detection needs trained weights; no code or text copied. |

## Reviewed for studio UI (30 Nov 2026, nightly)

| Source | Licence (checked) | What was read | Decision |
|---|---|---|---|
| `hobtech-0310/bad-match-annotator` (fourth look) | No LICENSE file found | README (earlier review): variable playback speed next to frame stepping. | Idea only: a slow-motion selector (0.25×, 0.5×, 1×) in the evidence transport bar (`normalisePlaybackRate`, own code). No speed above real time is offered; frame index and time stay exact. Nothing copied. |
| `videojs/video.js` | Apache-2.0 (LICENSE file read: "Copyright 2025-present Video.js contributors") | Licence only. The options page (`playbackRates`) could not be fetched in this session (host blocked), so its behaviour was not read. | Idea only, from the option name: a fixed list of playback-rate steps. No code, text or docs copied. |

## Reviewed for the UI design lab (30 Nov 2026, nightly, branch ui-redesign)

Read `package.json` files and, for wavesurfer.js, `src/renderer.ts` with `curl` from raw.githubusercontent.com. No code was run or copied.

| Source | Licence (checked) | What was read | Decision |
|---|---|---|---|
| `umami-software/umami` | MIT (package.json `license`) | package.json: zustand 5, motion 14, chart.js 4, Playwright, Vitest. | Used: zustand (npm package, MIT). Idea: client state in one small store. |
| `metabase/metabase` | package.json says private; the project is AGPL-3.0 with commercial terms | package.json: TanStack Table and Virtual, visx, d3, echarts, Redux Toolkit, Storybook a11y addon. | Ideas only: virtualised tables and visx/d3 charts. The TanStack and d3 packages themselves are MIT or ISC and are used directly. |
| `HumanSignal/label-studio` (web) | MIT | package.json: cmdk, Radix primitives, TanStack Table, d3 5, react-virtualized-auto-sizer, Cypress, Storybook. | Used: cmdk for the command palette (already a dependency). Idea: Radix-style focus handling. |
| `cvat-ai/cvat` | MIT | root package.json only (workspace). | Idea only: annotation work centres on a frame-indexed timeline. |
| `muxinc/media-chrome` | MIT (package.json) | package.json 4.19.5 (web components, web-test-runner with Playwright). | Idea only: the time range as its own control. |
| `katspaugh/wavesurfer.js` | BSD-3-Clause (package.json) | package.json 8.1.1 and `src/renderer.ts`: the waveform is drawn on canvases scaled by `devicePixelRatio`, in chunks. | Technique reimplemented in our own code: min/max peaks per column on one canvas at device pixel ratio (`toPeaks`). No code copied. |
| `tremorlabs/tremor` | package.json has no licence field; Tremor is Apache-2.0 per its repository | package.json: Radix primitives, Recharts 2, React Aria datepicker. | Idea only: KPI figures with a small delta line. Nothing copied. |
| `airbnb/visx` | MIT | package.json (monorepo, Vitest). | Idea only: low-level SVG primitives instead of a chart library. We draw SVG ourselves. |
| `d3/d3-contour` | ISC | package.json 4.0.3. | Used: density contours for the position map. |
| `TanStack/virtual` | MIT | package.json 3.14.31. | Used: `@tanstack/react-virtual` for the detection log. |
| `pmndrs/zustand` | MIT | package.json 5.1.0. | Used. |


## Reviewed for the UI design lab (1 Dec 2026, nightly, branch ui-redesign, "Cutting Room")

Read `package.json` files, licence files and the uPlot README with `curl` from raw.githubusercontent.com. No code was run or copied.

| Source | Licence (checked) | What was read | Decision |
|---|---|---|---|
| `leeoniya/uPlot` | MIT (LICENSE file read) | package.json 1.6.32 (no dependencies); README: Canvas 2D, about 50 KB, cursor sync for several charts, no animations. | Used: `uplot` npm package for the linked lateral-position chart; its cursor hook drives the shared playhead. |
| `bvaughn/react-resizable-panels` | MIT (LICENSE.md read) | package.json 4.27.0 (peers: React only). | Used: resizable workbench panes with keyboard separators. |
| `TanStack/table` | MIT (LICENSE file read) | package.json (monorepo); npm metadata for `@tanstack/react-table` 8.21.3 (one dependency: table-core). Metabase uses ^8.21.3. | Used: v8.21.3 for the sortable Sessions table. v9 was not chosen: it adds a store dependency and is unfamiliar. |
| `grafana/grafana` | AGPL-3.0-only (LICENSE file read) | package.json: d3, visx, react-aria, react-window, react-resizable, TanStack Virtual. | Ideas only: state-timeline lanes and a shared crosshair. No code copied, no package added. |
| `apache/superset` (superset-frontend) | Apache-2.0 (LICENSE file read) | package.json: visx, echarts 6, d3-scale, dnd-kit, re-resizable. | Idea only: resizable dashboard regions. Nothing copied. |
| `motiondivision/motion` | MIT (package.json) | package.json only. | Not used today: CSS transitions are enough, and reduced motion is simpler to honour with them. |
| `metabase/metabase` | AGPL-3.0 with commercial terms | package.json: @tanstack/react-table ^8.21.3, react-grid-layout. | Idea only (second look): table with sort state. |

## Reviewed for the UI design lab (1 Dec 2026, second run, branch ui-redesign, "Cutting Room")

Read `package.json` files, licence heads and a few source files with `curl` from raw.githubusercontent.com. No code was run or copied.

| Source | Licence (checked) | What was read | Decision |
|---|---|---|---|
| `TanStack/virtual` | MIT (LICENSE read) | package.json; virtual-core source: overscan, lanes, `measureElement`. | Used: `@tanstack/react-virtual` (already installed) for the Log screen. |
| `cvat-ai/cvat` | MIT (LICENSE read) | cvat-ui package.json: antd, react-grid-layout, react-intersection-observer, react-redux. | Ideas only: review queue, shortcuts dialog, file checks. |
| `videojs/video.js` | Apache-2.0 (LICENSE read) | package.json; seek-bar source (keyboard steps, `aria-valuetext`). | Ideas only: documented hotkeys and slider semantics. |
| `HumanSignal/label-studio` | Apache-2.0 (LICENSE read) | web package.json: TanStack Table, react-window, mobx. | Ideas only: prediction versus annotation, import validation. |
| `grafana/grafana` | AGPL-3.0 | package.json: `@tanstack/react-virtual`, `uplot`, `eslint-plugin-jsx-a11y`, `@axe-core/playwright`. | Ideas only: virtualised tables, shared-scale panels. `@axe-core/playwright` is MPL-2.0 and was not added. |
| `motiondivision/motion` | MIT | package.json only (second look). | Not used: CSS transitions remain enough. |

## Reviewed for the UI design lab (1 Dec 2026, third run, branch ui-redesign, "Cutting Room")

Read `package.json` files, README heads and licence heads with `curl` from raw.githubusercontent.com and gitlab.com. No code was run or copied.

| Source | Licence (checked) | What was read | Decision |
|---|---|---|---|
| `radix-ui/primitives` | MIT (LICENSE read; `npm view radix-ui license` = MIT) | README; the `radix-ui` package already installed. | Used: ToggleGroup in Settings, Tabs on the Overview density panel. |
| `apache/superset` | Apache-2.0 | superset-frontend package.json: `@visx/*`, `@deck.gl/*`, `ag-grid`. | Ideas only: faceted chart panels. |
| `vgg/via` (gitlab) | BSD-2-Clause (README) | README: single offline HTML page, annotations exported as plain files. | Idea only: the Export screen saves files without a request. |
| `observablehq/plot` | ISC | package.json. | Idea only: facets with a shared scale (shot mix). |
| `plausible/analytics` | AGPL-3.0 | assets/package.json: d3, Headless UI. | Nothing used. |
| `d3/d3-contour` | ISC | Already installed (4.0.3). | Used for the smoothed contour view. |

## Reviewed for the UI design lab (2 Dec 2026, nightly, branch ui-redesign, "Courtside")

Read licence files, package.json and key source files with `curl` and sparse `git clone --depth 1` into `/tmp`. No
code was run. One small piece was adapted (MIT); everything else is an idea only.

| Source | Licence (checked) | What was read | Decision |
|---|---|---|---|
| `vidstack/player` | MIT (LICENSE read) | `slider-chapters.ts` (chapter widths, gap filling, fill percent), text-track core; package.json says the package is deprecated in favour of Video.js 10 | Adapted `#fillGaps` and `#calcPercent` into `src/lib/redesign/live/vtt.ts` with a header and a THIRD_PARTY_NOTICES entry. No package installed (deprecated). |
| `voxel51/fiftyone` | Apache-2.0 (LICENSE read) | `app/packages/looker/src/overlays/detection.ts` | Idea only: boxes with a filled label header, dashed outline for a state. |
| `rerun-io/rerun` | MIT OR Apache-2.0 | `re_time_panel/src/data_density_graph.rs`, `time_control_ui.rs` | Idea only: data-density strips per stream and a following playhead. |
| `floodlight-sports/floodlight` | MIT (LICENSE read) | README | Idea only: court plane as a separate layer. |
| `sampotts/plyr` | MIT (LICENSE.md read) | Licence, keyboard shortcuts | Idea only: media keys. |

Later on 2 Dec 2026 (same run, "Courtside" deepened), ideas only, no code copied: CVAT (MIT) review views with the
selected track emphasised (Review preview); Grafana (AGPL-3.0) state timeline and Rerun's per-entity time panel
(identity status strips); VIA (BSD-2-Clause) plain-file export (Library → Files, rundown.csv); FiftyOne (Apache-2.0)
frame export with labels (Save frame). No package was added.

## Reviewed for the UI design lab (2 Dec 2026, second run, branch ui-redesign, "Courtside")

| Project | Licence | What was read | Decision |
|---|---|---|---|
| wavesurfer.js, https://github.com/katspaugh/wavesurfer.js | BSD-3-Clause (LICENSE read) | `src/plugins/regions.ts`: region handles, `_onUpdate` drag and resize rules, min/max length | Adapted the region move rule into `src/lib/redesign/live/region.ts` (header, THIRD_PARTY_NOTICES entry). The Courtside rally editor's boundary strip (two slider handles, a draggable band, a frozen window while dragging) is our own React code built on it. No package installed. |
| SmashLab backend (this repository) | — | `backend/app/services/corrections.py` (`rally_boundary`), `backend/app/analytics/rallies.py` (`merge_with_human_boundaries`, more-than-half rule), `GET /api/v1/analyses/{id}/match` | The lab saves `rally_boundary` corrections and reads the rally list back from the match document; the supersede preview mirrors the backend's rule. |


## Reviewed for the UI design lab (2 Dec 2026, third run, branch ui-redesign, "Courtside")

| Project | Licence | What was read | Decision |
|---|---|---|---|
| Label Studio, https://github.com/HumanSignal/label-studio | Apache-2.0 (LICENSE read) | `web/libs/editor/src/core/settings/keymap.json`: one documented keymap per task, each key with a description, region and video keys scoped to the tool in use | Idea only: Courtside's contact panel has its own keys (C, X, N, H, comma and period, 1 to 4), scoped to the panel, listed in `review-keys.ts` and shown in the keyboard sheet. Own code, no package. |
| SmashLab studio (this repository) | — | `src/lib/match/analytics.ts` (`buildGroundTruth`, `parseMatchDocument`), `src/components/match-dashboard.tsx` (`hit_frame` correction) | The lab calls the studio's own ground-truth builder and saves `hit_frame` exactly as the dashboard does. |

## Reviewed for the UI design lab (2 Dec 2026, fourth run, branch ui-redesign, Almanac and Courtside)

| Project | Licence | What was read | Decision |
|---|---|---|---|
| CVAT, https://github.com/cvat-ai/cvat | MIT (LICENSE read) | `cvat-ui/src/components/annotation-page/standard-workspace/objects-side-bar/issues-list.tsx`: issues per frame, previous / next frame with an issue, hide all, hide resolved | Idea only: the Almanac's new Errata screen splits identity events into open and resolved by a saved correction, numbers them like a ledger, and can hide the resolved ones. Own code in `src/lib/redesign/live/errata.ts` (tested) and `v-2026-11-30/errata-screen.tsx`. No package. |

## Reviewed for the UI design lab (2 Dec 2026, fifth run, branch ui-redesign, one analysis per video and AI shot suggestions)

| Project | Licence | What was read | Decision |
|---|---|---|---|
| BST, Badminton Stroke-type Transformer, https://github.com/Va6lue/BST-Badminton-Stroke-type-Transformer | MIT (LICENSE read, code only) | `README.md`: skeleton-based stroke classification from two players' poses plus shuttle positions, inputs normalised to [0, 1] and cut to a window between two hits; weights trained on ShuttleSet, BadmintonDB and TenniSet, each with its own terms | **Approach only.** SmashLab takes three ideas: normalise sizes to the player (hitter-box heights, not pixels), look at the window between two hits (the window ends at the next contact candidate), report per-class results instead of one number. The weights and datasets are not used and nothing is downloaded: their terms are separate from the MIT code, and SmashLab trains only on the person's own labels. No code copied, no package added. |
| CoachAI-Projects, https://github.com/wywyWang/CoachAI-Projects | MIT (LICENSE read, code only) | `README.md`: ShuttleSet (stroke-level singles data, KDD 2023), stroke forecasting, movement forecasting, ShuttleNet | **Ideas only.** Stroke types as a closed class list with a separate "unknown", and rally context (the next stroke) as a feature, which the gap-to-next-candidate feature follows. The ShuttleSet data has no separate licence statement in the repository, so it is not used. No code copied, no package added. |
| SmashLab backend (this repository) | — | `backend/app/analytics/trajectory_rules.py` (trajectory-rules/v2: six classes, ramp and bump memberships, evidence tiers, missing features listed), `backend/app/services/shot_dataset.py` (per-shot records, `relative_to_net` zones 2 m and 4 m, net at 6.70 m) | The lab's rule baseline (`smashlab-shot-rules/v1`) is own code in the same spirit but uses other evidence: shuttle height at the contact against the hitter's box, the gap to the next candidate, the hitter's foot line and, when calibrated, the hitter's distance from the net with the backend's net position. The shuttle is never mapped to court metres (the backend does not do it either), so the "landing zone" feature is replaced by where the next hitter stands (calibrated analyses only), which is a player position, not a shuttle landing. |

Decisions: the learned model is k nearest neighbours in own TypeScript (no package, nothing to licence); it is trained
only on the shot_label corrections of the analyses on this computer, read through the corrections endpoint, and is
evaluated by leave-one-out against the same labels. A class with fewer than five labels, and an overall figure below
twenty labels, show "Not evaluated". Every suggestion reads "AI suggestion, unvalidated" until it is evaluated, and then
"evaluated against n of your labels on this computer: x %".

## 2026-12-03 run: research for the Shot Atlas (v-2026-12-03)

Only READMEs and LICENSE files were read (curl on raw.githubusercontent.com); nothing was cloned, run, downloaded or copied, and no package was added.

| Project | Licence (LICENSE read) | What was read | Decision |
|---|---|---|---|
| roboflow/sports, https://github.com/roboflow/sports | MIT | `README.md`: keypoint-based court and pitch detection, radar (top-down) views as a separate layer | Idea only: a court-plane view stays a separate layer and only for a calibrated court. The atlas uses image space and says so. Their datasets and weights are not used. |
| TrackNetV3, https://github.com/qaz812345/TrackNetV3 | MIT | `README.md`: shuttle trajectory prediction and rectification by inpainting of occluded points | Idea only: interpolated points are not evidence. Plates draw detections only and never use refined points (as the feature code already does). Their dataset and weights are not used. |
| tslearn, https://github.com/tslearn-team/tslearn | BSD-2-Clause | `README.md`: time-series distances (DTW) and k-NN on series | Idea only, backlog: a shape distance between plates as an extra learned-model feature. Not added. |
| PhotoSwipe, https://github.com/dimsemenov/PhotoSwipe | MIT | `README.md`: gallery grid with a lightbox, arrow keys between items | Idea only: the wall of plates with Study as the lightbox, left and right arrows between plates, Escape back. Own code. |
| Excalidraw, https://github.com/excalidraw/excalidraw | MIT | licence and README | Idea only: a tactics board with a few tools; not used in this version. |
| MMAction2, https://github.com/open-mmlab/mmaction2 | Apache-2.0 | `README.md`: action-recognition benchmarks with per-class top-1 accuracy | Idea only: per-class agreement and a confusion table, which the shared evaluation already shows. Their models and datasets are not used. |

Decision for the atlas: a plate is the shuttle detections from 8 frames before to 15 after a contact candidate, relative to the detection at the contact, on one scale shared by all plates of the analysis (the 95th percentile of the extents, as small multiples share an axis). A contact without a detection within 2 frames has no plate and says so.

## Pose evidence for Shot Atlas

| Reference | Use in SmashLab |
|---|---|
| [RTMPose-S body7 ONNX export](https://huggingface.co/Tau-J/RTMPose/blob/main/rtmposev1/onnx_sdk/rtmpose-s_simcc-body7_pt-body7_420e-256x192-acd4a1ef_20230504.zip) | Apache-2.0 model card. The local model is the archive's `end2end.onnx` member. The publisher's archive SHA-256 is `7673922e531014906ca4f0f239b7e233b740146a10b632deaa2a28d45470d802` and the model SHA-256 is `9aeb635b83f86aea45cf45d85798f7eba1a162de8e0d721c44e54fe5eebaf47d`. The weights are stored under the ignored `models/` directory and mounted read-only. |
| [BST paper](https://arxiv.org/abs/2502.21085) and [TemPose](https://github.com/MagnusPetersenIbh/TemPose-BadmintonActionRecognition) | Reference for aligning pose, shuttle and player position at the stroke. The classification rules and ONNX adapter in SmashLab are implemented locally. |
| [ShuttleSet annotation definitions](https://github.com/wywyWang/CoachAI-Projects/tree/main/ShuttleSet) and [BadmintonAI validation](https://github.com/jayclim/BadmintonAI#accuracy) | Reference for mapping shot names and reporting correctly identified contacts separately from classification. The evaluation CLI takes a user-supplied CSV for an aligned held-out clip. |

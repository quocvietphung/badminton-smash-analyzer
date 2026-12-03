# Sources for v-2026-12-01

| Name | Version | Licence | Use | Why |
|---|---|---|---|---|
| uplot | 1.6.32 | MIT | `chart.tsx` | Fast canvas line chart with a cursor hook; used by Grafana-style dashboards for time series |
| react-resizable-panels | 4.27.0 | MIT | `workbench-screen.tsx` | Accessible resizable panes with keyboard separators |
| @tanstack/react-table | 8.21.3 (with @tanstack/table-core 8.21.3) | MIT | `sessions-screen.tsx` | Headless sortable table; Metabase uses TanStack Table |
| zustand | 5.1.0 | MIT | `store.ts` | Already in the project |
| cmdk | 1.1.1 | MIT | `palette.tsx` | Already in the project |

Studied for ideas only (nothing copied): Grafana (AGPL-3.0, state-timeline lanes, shared crosshair), Apache Superset
(Apache-2.0, resizable dashboard layout), CVAT and VIA (frame-indexed annotation tracks), Metabase (AGPL-3.0, table).

## Added in the second run

No new npm package was added. `@tanstack/react-virtual` 3.14.31 (MIT) was already installed and is now also used by `log-screen.tsx`.
No code was adapted from another project. `contrast.ts` implements the public WCAG relative-luminance formula.

Studied for ideas only: CVAT (MIT, review queue, shortcuts dialog, file checks), Video.js (Apache-2.0, hotkeys, seek-bar semantics),
Label Studio (Apache-2.0, prediction versus annotation, import validation), Tremor (Apache-2.0, spark chart tiles), Motion (MIT, package.json only).

## Added in the third run

No new npm package. `radix-ui` 1.8.1 (MIT) and `d3-contour` 4.0.3 (ISC) were already installed; Cutting Room now uses them in
`settings-screen.tsx`, `density-tabs.tsx` and `contour-logic.ts`. No code was adapted from another project.

Studied: Radix Primitives (MIT, package structure and ToggleGroup/Tabs behaviour), Apache Superset (Apache-2.0, package.json:
visx, deck.gl, ag-grid; ideas only), VIA (BSD-2-Clause, README: single offline page, plain-file export; ideas only), Observable Plot
(ISC, package.json and facet idea only), Plausible (AGPL-3.0, package.json only: d3, Headless UI; nothing used).

## Added in the evening run (real-data mode)

No new npm package and no adapted code. The lab now also uses packages the studio already ships: `@ai-sdk/react` and
`ai` (Apache-2.0, Vercel AI SDK) for the Coach, through the studio's own `/api/ai/chat` route, and the studio's own
helpers (`buildVideoAnalysisSnapshot`, `checkAnswerNumbers`, `sendVideo`, `correctionsUrl`).

Studied for the feature at hand: media-chrome (MIT, muxinc/media-chrome, `src/js/media-store/state-mediator.ts`). It
follows the media time through `timeupdate`, which fires a few times per second; the lab keeps its frame-accurate
`requestVideoFrameCallback` approach (WICG video-rvfc) in the shared hook `src/lib/redesign/live/use-frame-video.ts`.
Ideas only, nothing copied.

## 2 Dec 2026 (second run)

No package was added. The Workbench's "Original + lens" view uses the shared lens drawing
(`src/lib/redesign/live/lens-draw.ts`, own code; idea from FiftyOne's looker overlays, Apache-2.0, idea only) and the
shared overlay index (`live/overlay.ts`).

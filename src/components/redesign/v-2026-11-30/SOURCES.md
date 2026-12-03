# Sources for v-2026-11-30

| Name | Version | Licence | Use | Why |
|---|---|---|---|---|
| zustand | 5.1.0 | MIT | `store.ts` | Small shared store; Umami uses it for client state |
| @tanstack/react-virtual | 3.14.31 | MIT | `detection-log.tsx` | Virtualised rows; Metabase and Label Studio use TanStack |
| d3-contour | 4.0.3 | ISC | `heatmap.tsx` | Density contours for the position map |
| d3-scale | 4.0.3 | ISC | `heatmap.tsx` | Sequential scale for contour bands |
| d3-array | 3.2.5 | ISC | dependency of the above | Peer of d3-contour |
| cmdk | 1.1.1 | MIT | `palette.tsx` | Command palette; Label Studio uses it |
| wavesurfer.js technique | 8.1.1 studied | BSD-3-Clause | `waveform.tsx` (own code) | Canvas drawn at device pixel ratio from min/max peaks per column; no code copied |

No code from other projects is copied. The dev-only type packages `@types/d3-contour`, `@types/d3-scale` and
`@types/d3-array` are MIT.

## 2 Dec 2026 (second run)

No package was added. Evidence's "Original + lens" view uses the shared lens (`src/lib/redesign/live/lens-canvas.tsx`
and `lens-draw.ts`, own code; idea from FiftyOne's looker overlays, Apache-2.0, idea only).


## 2 Dec 2026 (fourth run)

No package was added. The new Errata screen (`errata-screen.tsx`) reads the shared ledger
(`src/lib/redesign/live/errata.ts`, own code) and saves identity corrections through the backend's corrections
endpoint exactly as the studio does. Its "Hide resolved" toggle and the open / resolved split follow CVAT's issue list
(`cvat-ui/.../objects-side-bar/issues-list.tsx`, MIT, idea only; no code copied).

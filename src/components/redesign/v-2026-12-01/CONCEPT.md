# v-2026-12-01 — "Cutting Room"

A dark-first editing suite. The studio is organised like a video editor's workspace: a slim top bar with a search
button, a labelled icon rail on the left, and, on the Workbench, resizable panes (stage and inspector above, a
multitrack timeline below). Evidence is shown as tracks, one lane per kind of event, all sharing one playhead. Cards
are "panels" with a small-caps header strip and a right-aligned status chip. Charts are filled and stepped (a linked
line chart, state lanes, a stepped density legend). Player 1 is amber with a diamond and Player 2 is cyan with a
circle, so colour is never the only signal. The accent is a lime used for the playhead, the primary action and the
current screen.

## How it differs from earlier versions

**v-2026-11-30 "Almanac".** Almanac is a light paper-and-ink ledger: serif headings, hairline rules instead of boxes,
a margin column of evidence references, a floating bottom dock and unfilled hairline charts. Cutting Room is dark by
default, sans-serif with tabular numerals, built from bordered panels with header strips, navigated by a left rail
(a scrolling tab strip on phones) and not a bottom dock, and its main interaction model is a resizable workbench with
a multitrack timeline rather than a single-column reading flow. Its charts are filled and linked by one shared
cursor, where Almanac's are hairline and unlinked. The Overview is a bento grid of tiles of unequal size, where
Almanac's Report is a sequence of ruled sections.

## Technology integrated today

| Technology | Where it is visible | Source studied |
|---|---|---|
| uPlot 1.6.32 (MIT) | Lateral-position line chart on the Overview and the linked chart under the timeline in the Workbench; its cursor follows and sets the shared playhead | uPlot README: canvas 2D, cursor sync across charts; Grafana (AGPL, idea only): shared crosshair |
| react-resizable-panels 4.27.0 (MIT) | Resizable stage / inspector / timeline panes in the Workbench, with keyboard-resizable separators | react-resizable-panels README; Superset and Grafana use resizable layouts (ideas only) |
| @tanstack/react-table 8.21.3 (MIT) | Sortable Sessions table with a visible sort state | Metabase package.json (TanStack Table, ideas); Grafana's table panel |
| Multitrack lanes drawn on canvas (own code) | Workbench timeline: rallies, shots by player, identity, low tracking confidence, zoomable window | Grafana state-timeline panel (AGPL, idea only); CVAT and VIA (frame-indexed tracks, ideas only) |
| zustand 5.1.0 (MIT, already installed) | One store for screen, language, theme, playhead, zoom window and rate | Umami |
| cmdk (MIT, already installed) | Command palette on the search button and Ctrl or ⌘ + K | Label Studio |

## Deepened in the second run of the day (10:00 Berlin)

The same concept gained five parts, none of which changes the earlier concept: a **Log** screen (a virtualised table of
the derived records, so the evidence is browsable as rows as well as lanes), a **Review** screen (raw output next to the
result with manual corrections applied, with the corrections written to their own list), **rally small multiples** on the
Overview (one sparkline per rally on a shared scale), a **design-token panel** in Settings with live WCAG contrast and a
test over the real stylesheet, a **keyboard shortcut sheet**, and a **local clip pre-check** on Ingest. The rail now has
seven entries (Ingest, Overview, Workbench, Log, Review, Sessions, Coach) plus Settings.

## Additional technology integrated in the second run

| Technology | Where it is visible | Source studied |
|---|---|---|
| @tanstack/react-virtual 3.14.31 (MIT, already installed) | Log screen: 3,120 detection rows with measured heights, `aria-rowindex`, `aria-activedescendant`, keyboard and playhead following | TanStack Virtual source (overscan, lanes, measureElement); Grafana's package.json lists it (AGPL, idea only) |
| Small multiples with a shared scale (own SVG code) | Overview: one sparkline per rally | Tremor spark charts (Apache-2.0) and Grafana panels (AGPL), ideas only |
| WCAG 2.x contrast helpers (own code, from the WCAG formula) | Settings token table and a unit test over `cutting-room.module.css` | Video.js and Grafana accessibility work, ideas only |
| Native `<dialog>` (platform) | Keyboard shortcut sheet | Video.js and CVAT document their hotkeys; ideas only |
| File header check with `Blob.slice` (platform) | Ingest pre-check of the container signature | Label Studio and CVAT import validation, ideas only |

## Deepened in the third run of the day (15:00 Berlin)

The concept is unchanged. This run added an **Export** screen (rail entry; four files made in the browser: raw output,
manual corrections, derived identity, shots CSV), a **contour view** of position density beside the binned view
(Radix Tabs), a **shot mix** panel (faceted bars on one shared scale) and Radix **ToggleGroup** controls in Settings with
a live reduced-motion readout.

| Technology | Where it is visible | Source studied |
|---|---|---|
| radix-ui 1.8.1 (MIT, already installed): ToggleGroup, Tabs | Settings language and theme; Overview density views | Radix Primitives README and source (roving focus, `data-state`) |
| d3-contour 4.0.3 (ISC, already installed) | Overview density: nested smoothed contours, levels as fractions of the peak | d3-contour README |
| Blob download (platform) | Export screen | VIA (BSD-2-Clause): annotations leave as plain files, offline |
| Facets with a shared scale (own SVG/CSS code) | Overview shot mix | Observable Plot (ISC), Apache Superset (Apache-2.0): ideas only |

# v-2026-11-30 — "Almanac"

An editorial ledger. The studio becomes a printed sports almanac: warm paper and ink, a serif display face for
headings, monospaced figures, hairline rules instead of boxed cards, and a margin column ("marginalia") that holds
the video time and frame index of every figure. Navigation is a floating bottom dock plus a command palette (Ctrl or
⌘ + K). There is no sidebar and no top tab bar. Charts are hairline, unfilled where possible, and use direct labels.
Player 1 is vermilion and Player 2 is ultramarine, and each also carries a shape or a letter, so colour is never the
only signal.

## How it differs from earlier versions

This is the first version in the lab, so there is nothing earlier to compare against. The concept is set against the
existing studio instead: the studio uses dark panels with a sidebar-style shell and filled cards; Almanac uses a light
paper default, no sidebar, rule-based sections and a margin of evidence references. Later versions must differ from
this one in layout, navigation and visual language.

## Technology integrated today

| Technology | Where it is visible | Source studied |
|---|---|---|
| zustand 5.1.0 (MIT) | Single store for screen, language, theme, playhead and analysis progress; the playhead is shared by Evidence and the Report's detection log | Umami (zustand, MIT) |
| @tanstack/react-virtual 3.14.31 (MIT) | The Detection log in the Report renders only the visible rows of 3,120 | Metabase (TanStack Table and Virtual, AGPL-3.0 + commercial, ideas only) |
| d3-contour 4.0.3, d3-scale 4.0.3, d3-array 3.2.5 (ISC) | Position density bands on the court (Report) | d3-contour; Metabase (d3, visx) |
| cmdk 1.1.1 (MIT, already a dependency) | Command palette with go-to and actions | Label Studio (cmdk, MIT) |
| Canvas min/max peaks at device pixel ratio (own code, technique from wavesurfer.js, BSD-3-Clause) | Shuttle image-motion strip on the Evidence timeline | wavesurfer.js |

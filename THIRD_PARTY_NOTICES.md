# Third-party notices

SmashLab is released under the MIT License (see [LICENSE](LICENSE)). It uses the components below. Each keeps its own
licence. Model files and sample videos are **not** stored in this repository. The download script fetches them from their
public sources and checks their SHA-256 before use.

## Code that was ported

`backend/app/ai/shuttle_tracking/tracknet.py` and `backend/app/ai/shuttle_tracking/inpaint.py` re-implement the
inference path of TrackNetV3 and use constants and steps from its reference code.

> MIT License, Copyright (c) 2024 qaz812345, https://github.com/qaz812345/TrackNetV3
>
> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
> documentation files (the "Software"), to deal in the Software without restriction ... THE SOFTWARE IS PROVIDED "AS IS",
> WITHOUT WARRANTY OF ANY KIND ... (full text: https://raw.githubusercontent.com/qaz812345/TrackNetV3/master/LICENSE)

## Models (downloaded, not included)

| Model | Source | Licence | Used for |
|---|---|---|---|
| TrackNetV3 TrackNet and InpaintNet checkpoints, exported to ONNX | https://github.com/qaz812345/TrackNetV3 | MIT | Shuttle detection and refinement |
| YOLOX-s (`object_detection_yolox_2022nov.onnx`) | https://github.com/opencv/opencv_zoo | Apache-2.0 | Person detection |

Models and checkpoints are not redistributed by this project. Check the upstream licence before any commercial use.

## Libraries (runtime)

| Library | Licence |
|---|---|
| Next.js, React, React DOM | MIT |
| AI SDK (`ai`, `@ai-sdk/react`, `@ai-sdk/azure`) | Apache-2.0 |
| MediaPipe Tasks Vision (`@mediapipe/tasks-vision`) | Apache-2.0 |
| FastAPI, Uvicorn | MIT |
| ONNX Runtime | MIT |
| OpenCV (headless) | Apache-2.0 |
| NumPy | BSD-3-Clause |
| Pillow | MIT-CMU (HPND) |
| imageio-ffmpeg | BSD-2-Clause, but the bundled ffmpeg is built with libx264 (GPL-2.0). See note below. |

The full list of direct dependencies is in `package.json`, `package-lock.json` and `backend/requirements*.txt`.

## Note on the video encoder

The backend container writes the annotated MP4 with the static ffmpeg binary from `imageio-ffmpeg`, which includes the
libx264 encoder (GPL-2.0). This repository does not ship that binary, and the Dockerfile fetches it at build time. Anyone
who redistributes a built container image must comply with the GPL for that binary.

## Sample videos (downloaded, not included)

The four test clips are downloaded from Wikimedia Commons by `scripts/download-test-data.sh`. They are trimmed for
testing and are not redistributed here.

| Sample | Licence | Required attribution |
|---|---|---|
| A · Singles rally, clear broadcast view | CC BY 3.0 | Wikimedia Commons: "Wang Zhiyi triumph in all-Chinese China Open finals I China Open 2025" |
| B · Rally with fast shuttle exchanges | CC BY 3.0 | Wikimedia Commons: same source as A |
| C · Hard case: multi-court hall | CC BY-SA 4.0 | Wikimedia Commons: "Badmington Competition EuroGames 2 2023 in Wankdork, Bern". Any redistributed derivative must also be CC BY-SA 4.0. |
| D · Archive demonstration | Public domain | Polygoon Hollands Nieuws archive footage, public domain per Commons |

The records are in `data/manifest.json` after the download script runs.

## Replay workspaces

Packages used by the replay workspaces under `src/app/redesign/`:

| Package | Version | Licence |
|---|---|---|
| zustand | 5.1.0 | MIT |
| @tanstack/react-virtual (and virtual-core) | 3.14.31 | MIT |
| d3-contour, d3-scale, d3-array (and their d3 and internmap dependencies) | 4.0.3, 4.0.3, 3.2.5 | ISC |
| @types/d3-contour, @types/d3-scale, @types/d3-array (dev) | 3.0.6, 4.0.9, 3.2.2 | MIT |
| uplot | 1.6.32 | MIT |
| react-resizable-panels | 4.27.0 | MIT |
| @tanstack/react-table (and @tanstack/table-core) | 8.21.3 | MIT |

No source code from other projects was adapted. The 1 Dec 2026 second run added no package; `@tanstack/react-virtual` is also used by the Cutting Room Log screen. The wavesurfer.js (BSD-3-Clause) canvas technique was reimplemented.


### Adapted code (2 Dec 2026, "Courtside")

`src/lib/redesign/live/vtt.ts` (`chapterSegments`, `segmentFill`) is adapted from Vidstack Player,
`packages/vidstack/src/components/ui/sliders/time-slider/slider-chapters.ts` (`#fillGaps`, `#calcPercent`),
https://github.com/vidstack/player, MIT License, Copyright (c) 2023 Rahim Alwer. The permission notice applies to that
part: "Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and
this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS
PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED." No package was added.

### Adapted code (2 Dec 2026, "Courtside", second run)

`src/lib/redesign/live/region.ts` (`moveRegion`) is adapted from wavesurfer.js, regions plugin,
`src/plugins/regions.ts` (`SingleRegion._onUpdate`: a plain drag clamps the delta so the region keeps its length; a
resize is applied only when the result stays valid), https://github.com/katspaugh/wavesurfer.js, BSD 3-Clause License,
Copyright (c) 2012-2023, katspaugh and contributors. The licence conditions apply to that part: "Redistribution and use
in source and binary forms, with or without modification, are permitted provided that the following conditions are
met: 1. Redistributions of source code must retain the above copyright notice, this list of conditions and the
following disclaimer. 2. Redistributions in binary form must reproduce the above copyright notice, this list of
conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.
3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote
products derived from this software without specific prior written permission. THIS SOFTWARE IS PROVIDED BY THE
COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE
IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED." No package was added.

## Research references

The approaches in `docs/REFERENCE_REVIEW.md` were read for ideas only. No code from those repositories is included.

The 1 Dec 2026 third run added no package. Cutting Room now also uses `radix-ui` (MIT, ToggleGroup and Tabs) and `d3-contour` (ISC), both already installed. No source code from other projects was adapted.

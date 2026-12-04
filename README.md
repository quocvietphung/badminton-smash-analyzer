# SmashLab

SmashLab analyses badminton clips on your computer. Its local backend tracks the shuttle and players, then produces an annotated replay, a shot timeline and frame-level evidence. The optional AI Coach uses derived analysis data to answer questions about the selected session.

[![Play the SmashLab demo. The preview shows the annotated Cutting Room replay and its frame-level event timeline.](docs/media/smashlab-demo-cover.png)](docs/media/smashlab-demo.mp4?raw=true)

[**Watch the full demo · MP4 · 2:26**](docs/media/smashlab-demo.mp4?raw=true). Recorded in Chrome with Playwright, using the native FastAPI backend and a local Ollama model.

| Time | Demo chapter |
|---|---|
| 0:00 | Select a sample and start a local MP4 upload and analysis |
| 0:12 | Annotated and original replay, trajectory views and JSONL export |
| 0:36 | Calibrated court map and motion metrics |
| 0:45 | Shot Atlas study, manual label and JSON/CSV exports |
| 1:04 | RTMPose measurements and classification scores |
| 1:13 | Courtside rally replay, Cutting Room timeline and Almanac report |
| 1:46 | AI Coach answers with Ollama and opens the data report |
| 2:03 | Saved sessions, EN/VI/DE and appearance |
| 2:16 | Mobile Studio and Shot Atlas at 375 px |

The main footage is the trimmed 1932 badminton demonstration by Polygoon Hollands Nieuws, held by the Netherlands Institute for Sound and Vision. The [Wikimedia Commons source](https://commons.wikimedia.org/wiki/File:Demonstratie_badminton.webm) identifies it as public domain. The sample library thumbnails for A and B use Badminton Sphere footage listed as [CC BY 3.0 on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Wang_Zhiyi_triumph_in_all-Chinese_China_Open_finals_I_China_Open_2025.webm). Sample C is listed as [CC BY-SA 4.0 on Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Badmington_Competition_EuroGames_2_2023_in_Wankdork,_Bern.webm).

## Studio

- **Video analysis** accepts MP4 or MOV clips up to 200 MB and 120 seconds and offers four prepared samples. Results include an Annotated/Original replay toggle, player summaries, court occupancy, contact positions, distance covered and the **Shot speed monitor**.
- **Shot trajectory** follows the selected contact. **Actual 2D** plots shuttle positions over a video frame and identifies TrackNet detections, InpaintNet fills and rejected points. **Side view** illustrates a class template for the selected shot.
- **Details** contains the **Shot timeline**, evidence, corrections, models and statistics. Each timeline row has a timestamp, source frame, player, contact status, evidence quality and a rule-based estimate from six classes: smash, clear, drop, drive, net shot and lift. **Export shot trajectory dataset** saves one JSONL record per row. Manual labels and contact corrections are stored separately from raw inference.
- **Saved sessions** reopens completed analyses and shows run history, tracking coverage and measured processing metrics. **AI Coach** answers from the selected analysis and relevant references. **Settings** includes English, Vietnamese and German.

## Reading the results

The [local replay workspaces](http://localhost:3000/redesign) open the same saved analyses in four views.
**Shot Atlas** compares shuttle paths at the same scale, opens the video at a contact frame, and exports shot
evidence as JSON or CSV. It can combine trajectory with local RTMPose observations around the contact.
**Courtside** replays rally chapters, **Cutting Room** aligns evidence tracks on one timeline, and **Almanac**
provides a match report and correction queue. [Shot Atlas evidence and model setup](docs/SHOT_TRAJECTORY_RULES.md#shot-atlas-evidence-with-pose)

SmashLab is a research prototype. Shot labels are **trajectory estimates · unverified**. Contact and rally candidates are heuristic, and the sample evaluation has no ground-truth accuracy scores.

- **Shuttle motion** uses image-space `px/s` from valid TrackNet detection steps. Confirmed contacts and candidate speeds appear separately in the summary.
- **Player movement** uses floor-plane metres where court calibration is valid and image pixels otherwise. Player IDs track motion and body appearance. Court calibration includes a manual four-corner fallback.
- **3D speed** has stricter input requirements. Monocular fitting is experimental and reports physical trajectory availability per shot. Stereo triangulation requires two calibrated and synchronised views. The bundled single-camera samples show the observed 2D track, with physical trajectory unavailable and stereo marked **NOT RUN**. [Calculation details](docs/SHOT_DASHBOARD_CALCULATIONS.md) · [3D experiments](docs/EXPERIMENTAL_3D_SPEED.md)

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>Next.js studio] -->|/api/backend proxy<br/>adds API token| S[Studio server<br/>Next.js 16 · Node 22]
  S -->|HTTP| A[FastAPI backend<br/>this Mac · scripts/run-backend.sh]
  A --> Q[(SQLite job store<br/>queue + worker)]
  A --> P[Pipeline<br/>TrackNetV3 + InpaintNet<br/>YOLOX-s · court calibration]
  P --> O[(outputs/&lt;job&gt;/<br/>raw/ · results · derived/)]
  A --> D[Derivation<br/>filtered 2D tracks · match analytics<br/>trajectory rules v2 · corrections]
  D --> O
  S -->|coach-dataset JSON<br/>+ question| C[AI Coach route]
  C -->|optional| Z[Ollama on this computer<br/>or Azure OpenAI]
```

| Layer | Technology |
|---|---|
| Studio | Next.js 16, React 19, TypeScript (strict), CSS modules, Vercel AI SDK for the chat stream |
| Backend | Python 3.12, FastAPI, Uvicorn, SQLite job store, a background worker |
| Inference | ONNX Runtime (CPU), TrackNetV3 and InpaintNet (MIT), YOLOX-s (Apache-2.0) |
| Vision | OpenCV, NumPy, MediaPipe Tasks Vision (offline pose modules) |
| Video output | ffmpeg (bundled through `imageio-ffmpeg`), H.264 MP4 |
| AI Coach | Local Ollama or Azure OpenAI through `@ai-sdk/azure` |
| Local runtime | FastAPI on loopback port 8000 (`npm run backend`) and Next.js on port 3000 (`npm run dev`) |

Where things live:

- `backend/app/`: pipeline, analytics, API and services. `backend/tests/` holds the Python tests.
- `src/app/`: Next.js routes, including the server proxy `api/backend` and the chat route `api/ai/chat`.
- `src/components/`: the studio UI. `match-dashboard.tsx` is the timeline and the drawer. `local-ai-lab.tsx` is the video analysis page.
- `src/lib/`: client helpers, the match document types, the AI Coach instructions, and the copy for all three languages.
- `scripts/`: data and model download with checksums, the Azure token helper, and the end-to-end test.
- `docs/`: the trajectory rule set, the reference review, the local test report and the Azure deployment plan.

## Run it on your computer

These steps assume macOS or Linux. Expect about 3 GB of free memory for the backend and a few GB of disk for the models and samples.

### 1. Prepare the local files

Install Python 3.12, ffmpeg (for example `brew install ffmpeg`), Node.js 22 or newer, and npm. The Python environment prepares the sample clips and ONNX exports, and the backend runs in it.

```bash
git clone https://github.com/quocvietphung/badminton-smash-analyzer.git
cd badminton-smash-analyzer
scripts/download-test-data.sh
```

The script fetches and trims the Wikimedia Commons clips and downloads the model checkpoints. On a fresh setup, export the TrackNet and InpaintNet ONNX models if they are missing.

```bash
python3.12 -m venv backend/.venv-dev
backend/.venv-dev/bin/python -m pip install -r backend/requirements-export.txt
scripts/download-test-data.sh --export
scripts/download-test-data.sh --verify-only
```

For an existing installation, `--verify-only` checks the assets on disk without downloading anything.
Add `--pose` to prepare the optional RTMPose-S model for Shot Atlas.

### 2. Start the backend and the studio

Use two terminals in the repository folder. If you have not prepared the Python environment in the previous step, create it first.

```bash
python3.12 -m venv backend/.venv-dev
backend/.venv-dev/bin/python -m pip install -r backend/requirements-dev.txt
```

Terminal 1, the analysis backend (port 8000):

```bash
npm run backend
```

Terminal 2, the studio (port 3000):

```bash
npm ci
npm run dev -- --hostname 127.0.0.1
```

Open the studio at [http://localhost:3000](http://localhost:3000). **Backend ready** indicates that the API is responding and the video tools and models are available.

### 3. Analyse a sample

1. In **Video analysis**, select **A · Singles rally, clear broadcast view** and click **Run AI Analysis**. For an existing result, use **Open saved result (cached)** and then **Open result** in **Saved sessions**.
2. In **Results**, find a contact in the **Shot speed monitor** and select its time. Examine the track in **Actual 2D** or switch to **Side view** for the class illustration.
3. Expand **Details** and select a **Shot timeline** row to inspect its source frame, court context and review status. Use **Export shot trajectory dataset** to save the analysis records.
4. Select **Ask the coach** to open the optional AI Coach with this analysis.

### 4. Stop or restart later

Stop each terminal with Ctrl+C, then start them again with `npm run backend` and `npm run dev`. The job database and analysis outputs stay in `outputs/`, so earlier analyses remain.

## AI Coach (optional)

For a fully local Coach, start [Ollama](https://ollama.com/) bound to `127.0.0.1:11434`, prepare the model with the context size in the [Coach setup guide](docs/AI_COACH.md#model-name-and-context-window), and add these settings to `.env.local`.

```env
AI_ASSISTANT_ENABLED=true
SMASHLAB_COACH_PROVIDER=ollama
OLLAMA_BASE_URL=http://127.0.0.1:11434
OLLAMA_MODEL=qwen2.5-7b-8k
```

For Azure OpenAI, set `SMASHLAB_COACH_PROVIDER=azure`, `AZURE_RESOURCE_NAME`, `AZURE_OPENAI_DEPLOYMENT` and the optional `AZURE_OPENAI_MODEL_LABEL` in `.env.local`, then sign in with `az login`. Restart the studio after changing the settings. The Coach receives only the derived analysis metrics.

The analysis, replay and data report work independently of the chat model.

## Verify

```bash
npm run lint
npm run test:vision
npm run test:rag
npm run test:local-ai
npm run build

cd backend
python3.12 -m venv .venv-dev && .venv-dev/bin/python -m pip install -r requirements-dev.txt
.venv-dev/bin/python -m pytest

cd ..
scripts/run-local-test.sh    # uses port 8002 and a temporary job store
```

The end-to-end test leaves its log and validation exports under `outputs/test-runs/`. Set `SMASHLAB_E2E_PORT` if port 8002 is busy.

## Branches

- `master`: the stable line. Releases are tagged here.
- `develop`: integration. Feature work is merged here first, then into `master` when it is ready.

## Documentation

- [docs/SHOT_TRAJECTORY_RULES.md](docs/SHOT_TRAJECTORY_RULES.md): the six-class rule set, its evidence tiers and review status.
- [docs/SHOT_DASHBOARD_CALCULATIONS.md](docs/SHOT_DASHBOARD_CALCULATIONS.md): the dashboard, image-space speed and shared trajectory calculations.
- [docs/EXPERIMENTAL_3D_SPEED.md](docs/EXPERIMENTAL_3D_SPEED.md): monocular and stereo quality gates and experimental results.
- [docs/REFERENCE_REVIEW.md](docs/REFERENCE_REVIEW.md): the licence and reuse decision for every source that was read.
- [docs/LOCAL_AI_TEST_REPORT.md](docs/LOCAL_AI_TEST_REPORT.md): measured runtimes, the test log, and the known limitations.
- [docs/SECURE_REMOTE_ACCESS.md](docs/SECURE_REMOTE_ACCESS.md): remote access and the site password.
- [docs/AZURE_DEPLOYMENT_PLAN.md](docs/AZURE_DEPLOYMENT_PLAN.md): an Azure deployment plan. It is not deployed.

## Licence

MIT. See [LICENSE](LICENSE). Third-party components, models and sample footage keep their own licences; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

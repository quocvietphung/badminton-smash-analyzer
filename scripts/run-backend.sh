#!/usr/bin/env bash
# Runs the SmashLab AI backend (FastAPI) directly on this Mac. No Docker is needed.
#
# Setup once:   python3.12 -m venv backend/.venv-dev && backend/.venv-dev/bin/pip install -r backend/requirements-dev.txt
# Start:        scripts/run-backend.sh          (or: npm run backend)
# Port:         SMASHLAB_API_PORT (default 8000). The studio reads SMASHLAB_API_URL from .env.local.
#
# Settings come from .env. Paths default to the repository folders data/, models/, and outputs/.
# The default database is outputs/db/jobs.sqlite.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

VENV_UVICORN="$REPO_ROOT/backend/.venv-dev/bin/uvicorn"
if [[ ! -x "$VENV_UVICORN" ]]; then
  echo "The backend environment is missing. Create it once with:" >&2
  echo "  python3.12 -m venv backend/.venv-dev && backend/.venv-dev/bin/pip install -r backend/requirements-dev.txt" >&2
  exit 1
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "ffmpeg is not on PATH. Install it (for example: brew install ffmpeg) before starting the backend." >&2
  exit 1
fi

if [[ "${SMASHLAB_ENV_ALREADY_LOADED:-0}" != 1 && -f "$REPO_ROOT/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  . "$REPO_ROOT/.env"
  set +a
fi

# The studio runs on port 3000 (npm run dev) or 3002 (npm run start); both may call the backend.
export SMASHLAB_CORS_ORIGINS="${SMASHLAB_CORS_ORIGINS:-http://localhost:3000,http://127.0.0.1:3000,http://localhost:3002,http://127.0.0.1:3002}"
mkdir -p "$REPO_ROOT/outputs"

cd "$REPO_ROOT/backend"
echo "SmashLab backend on http://127.0.0.1:${SMASHLAB_API_PORT:-8000} (Ctrl+C to stop)"
exec "$VENV_UVICORN" app.main:app --host 127.0.0.1 --port "${SMASHLAB_API_PORT:-8000}" --workers 1 --no-access-log

#!/usr/bin/env bash
# Start the SkillCurrent API and the Vite dev server (Git Bash / macOS / Linux).
set -euo pipefail
cd "$(dirname "$0")"

if [ -x ".venv/Scripts/python.exe" ]; then
  PY=".venv/Scripts/python.exe"
else
  PY=".venv/bin/python"
fi

(cd backend && PYTHONPATH=. "../$PY" -m uvicorn app.main:app --host 127.0.0.1 --port 8000) &
API_PID=$!

(cd frontend && npm run dev) &
WEB_PID=$!

trap 'kill $API_PID $WEB_PID 2>/dev/null || true' EXIT

echo "API: http://127.0.0.1:8000/docs"
echo "App: http://127.0.0.1:5173"
wait

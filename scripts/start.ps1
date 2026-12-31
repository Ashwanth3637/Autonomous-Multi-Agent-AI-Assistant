$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot

Write-Host "Starting Autonomous Multi-Agent AI Assistant (FastAPI + HTML5/CSS3/JS) on http://127.0.0.1:8000 ..."
& "$Root\venv\Scripts\python.exe" -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

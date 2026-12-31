$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "Installing Python dependencies..."
& "$Root\venv\Scripts\pip.exe" install -r "$Root\requirements.txt"

Write-Host "Setup complete. Ensure Redis and Ollama (qwen2.5:3b) are running, then run .\scripts\start.ps1"

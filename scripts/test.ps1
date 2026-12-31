$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
& "$Root\venv\Scripts\python.exe" -m unittest discover -s backend/tests -v

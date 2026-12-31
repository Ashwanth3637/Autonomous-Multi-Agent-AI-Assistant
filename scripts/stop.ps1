Write-Host "Stopping uvicorn and node processes for Autonomous AI Assistant..."
Get-Process -Name "uvicorn" -ErrorAction SilentlyContinue | Stop-Process -Force
Get-Process -Name "node" -ErrorAction SilentlyContinue | Stop-Process -Force
Write-Host "Stopped."

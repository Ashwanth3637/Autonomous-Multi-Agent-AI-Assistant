# Autonomous Multi-Agent AI Assistant

A full-stack Autonomous Multi-Agent AI Assistant built with **Python, LangGraph, Ollama, FastAPI, Redis, MCP, HTML5, CSS3, and Vanilla JavaScript**.

## Prerequisites
1. **Python 3.11+** (existing `venv` in project root)
2. **Ollama** (`ollama pull qwen2.5:3b` and `ollama pull nomic-embed-text`)
3. **Redis** (e.g., via WSL2: `wsl -d Ubuntu -e redis-server --appendonly yes`)

## Startup (Single Server)
```powershell
cd C:\autonomous_ai_assistant\autonomous-ai-assistant
.\venv\Scripts\Activate.ps1
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```
- **Application UI**: `http://localhost:8000`
- **Swagger API Docs**: `http://localhost:8000/docs`

## Testing
```powershell
.\scripts\test.ps1
```

# DoDo AI — Autonomous Multi-Agent AI Assistant

**Tagline:** *One request. Seven minds. Real results.*

## 1. Overview
**DoDo AI** is a local-first, full-stack Autonomous Multi-Agent AI Assistant built with **Python, LangGraph, Ollama, FastAPI, Redis, Model Context Protocol (MCP), HTML5, CSS3, Vanilla JavaScript, and the Web Speech API**.

## 2. Technology Stack
- **Backend & Orchestration**: Python 3.14, FastAPI, Uvicorn, LangGraph (`StateGraph`)
- **Local & Cloud LLM**: Ollama (`qwen2.5:3b`, `qwen2.5:1.5b` optional) + optional Cloud LLM endpoint
- **Database & Memory**: Redis (short-term TTL, long-term semantic/keyword memory, tasks, schedules, auth sessions, audit logs)
- **Tools**: Official Python MCP SDK (`mcp 2.4.1`, `MCPServer` over stdio)
- **Frontend**: HTML5, CSS3, Vanilla JavaScript (zero React/npm/CDN dependencies), Browser Web Speech API

## 3. Seven Specialized AI Agents
1. **Supervisor Agent** (`backend/agents/supervisor.py`) — Classifies intent and coordinates execution.
2. **Planner Agent** (`backend/agents/planner.py`) — Decomposes complex goals into subtasks with dependencies.
3. **Research Agent** (`backend/agents/research.py`) — Retrieves relevant context from Redis memory.
4. **Execution Agent** (`backend/agents/executor.py`) — Synthesizes responses with DoDo AI's companion personality.
5. **Memory Agent** (`backend/agents/memory_agent.py`) — Manages `MEMORY_SAVE`, `MEMORY_RETRIEVE`, `MEMORY_UPDATE`, and `MEMORY_DELETE`.
6. **Tool Agent** (`backend/agents/tool_agent.py`) — Discovers and invokes workspace-sandboxed MCP tools.
7. **Verification Agent** (`backend/agents/verifier.py`) — Validates numeric results, file existence, and task completion.

## 4. Nine Integrated MCP Tools
- `calculate` (safe AST math evaluator)
- `get_current_datetime` (live system date, time, weekday, week, `Asia/Kolkata`)
- `read_file`, `write_file`, `search_files`, `generate_report` (workspace-sandboxed)
- `create_task`, `list_tasks`, `retrieve_memory` (Redis-backed)

## 5. Application Routes & UI Modules
- `/` — Landing Page (`frontend/landing.html`)
- `/login` & `/register` — Split-screen Authentication (`frontend/login.html`, `frontend/register.html`)
- `/app` — Protected 7-Module Workspace (`frontend/index.html`):
  1. **Dashboard**
  2. **AI Assistant** (streaming, Markdown, voice STT/TTS, file preview/download)
  3. **Tasks** (`My Tasks` list + Kanban Board, `Create & Run`, `Approve/Reject`)
  4. **Agent Workflow** (SVG diagram, Agent Team, Execution History)
  5. **Memory** (`My Memory` search, add, edit, delete)
  6. **MCP Tools** (9 tools with **Run Tool** modal)
  7. **Settings** (Light/Dark theme, LLM routing, Cloud config, External integrations)
- `/docs` — Swagger API Documentation

## 6. Startup Commands
```powershell
# 1. Start Redis (WSL2)
wsl -d Ubuntu -e redis-server --appendonly yes

# 2. Ensure Ollama is running
ollama serve

# 3. Start FastAPI
cd C:\autonomous_ai_assistant\autonomous-ai-assistant
.\venv\Scripts\Activate.ps1
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

## 7. Testing
```powershell
.\scripts\test.ps1
```
All core unit tests (`backend/tests/test_core.py`) and `TestClient` route/MCP checks pass.

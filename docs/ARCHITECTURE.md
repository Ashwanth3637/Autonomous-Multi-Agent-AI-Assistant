# Architecture

## Core Stack
- **Backend**: Python 3.14, FastAPI, Uvicorn, Pydantic
- **Orchestration**: LangGraph (`StateGraph`, conditional routing, bounded retries)
- **LLM & Embeddings**: Ollama (`qwen2.5:3b`, `nomic-embed-text`) + optional Cloud HTTP endpoint
- **Database & Memory**: Redis (short-term TTL, long-term semantic memory, tasks, approvals, audit logs)
- **Tools**: Official Python MCP SDK (`mcp`) with local stdio MCP server & client
- **Frontend**: React, Vite, plain CSS, Browser Web Speech API, SVG workflow visualization

## Multi-Agent Workflow
`START -> Intent Classification -> Memory Retrieval -> Supervisor -> Planner -> Research -> Executor -> Tool Execution -> Verifier -> (Retry Planner OR Memory Update) -> Final Response -> END`

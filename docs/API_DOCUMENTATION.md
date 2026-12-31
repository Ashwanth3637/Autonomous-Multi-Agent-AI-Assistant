# API Documentation

Interactive Swagger UI is available at `http://localhost:8000/docs`.

## Key Endpoints
- `GET /health` — Ollama & Redis health check
- `POST /chat` & `POST /chat/stream` — Multi-agent chat & NDJSON streaming
- `GET /agents` — List all 7 specialized agents
- `GET /tasks`, `POST /tasks`, `POST /tasks/{id}/start`, `POST /tasks/{id}/cancel`, `POST /tasks/{id}/retry`
- `GET /approvals`, `POST /approvals/{id}`
- `GET /memory`, `POST /memory`, `PUT /memory/{id}`, `DELETE /memory/{id}`
- `GET /tools`, `POST /tools/{name}/test`
- `GET /files/{filename}/view`, `GET /files/{filename}`
- `GET /settings`, `PUT /settings`, `GET /models`, `GET /logs`
- `WS /ws` — Real-time WebSocket updates

# DoDo AI — Advanced Features

1. **Scheduled Task Automation** (`backend/services/scheduler_service.py`):
   - Persistent Redis-backed schedules (`Asia/Kolkata` timezone) supporting `once`, `daily`, `weekly`, and `monthly` frequencies, plus pause/resume/cancel via `/schedules`.
2. **Document Intelligence** (`backend/services/document_service.py`):
   - Local document upload, validation, text extraction, and chunking via `/documents/upload`, `/documents`, and `/documents/{id}`.
3. **Agent Execution Replay** (`frontend/js/workflow.js`):
   - Chronological execution timeline with local timestamps and Load More pagination.
4. **Self-Healing & Smart Routing** (`backend/workflows/graph.py`):
   - Bounded retries, deterministic fast-paths for math/file/memory/greetings, and human-in-the-loop approval gates.

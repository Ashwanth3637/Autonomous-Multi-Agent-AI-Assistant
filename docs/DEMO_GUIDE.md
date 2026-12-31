# Live Demonstration Guide

1. **Start Redis (WSL2)**: `wsl -d Ubuntu -e redis-server --appendonly yes`
2. **Ensure Ollama is running** with `qwen2.5:3b` pulled.
3. **Start FastAPI**:
   ```powershell
   cd C:\autonomous_ai_assistant\autonomous-ai-assistant
   .\venv\Scripts\Activate.ps1
   python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
   ```
4. **Open**: `http://localhost:8000`
5. **Demo Scenarios**:
   - **Dashboard**: Verify Ollama, Redis, and MCP Server show **Connected**, and Agents show **7 / 0**.
   - **AI Assistant**:
     - `Calculate 50 * 5 and save it as calculation.txt`
     - `Remember that my preferred programming language is Python.`
     - `What is my preferred programming language?`
     - `Explain machine learning in simple words.`
   - **Tasks**: Create a task and click **Create & Run**; test **Approve / Reject** on `Delete calculation.txt`.
   - **Agent Workflow & Memory & MCP Tools & Settings**: Inspect live SVG workflow, Redis memories, MCP tools, and Light/Dark theme + CPU Performance Mode.

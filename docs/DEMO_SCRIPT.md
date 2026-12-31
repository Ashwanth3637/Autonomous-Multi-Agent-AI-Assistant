# DoDo AI — Live Demo Script

**Tagline**: *One request. Seven minds. Real results.*

1. **Dashboard**: Show Ollama, Redis, and MCP Server all **Connected**, and `7 / 0` Agents.
2. **MCP Tools**: Click **Test Tool** on `calculate` and `write_file` to show direct MCP execution.
3. **AI Assistant**:
   - `Calculate 250 * 40` → `10000.0`
   - `Create a file named demo.txt containing Hello DoDo AI` → **View File** & **Download File**
   - `Remember that my preferred programming language is Python.` → `What is my preferred programming language?`
4. **Tasks**:
   - Submit `Read a file named missing.txt from the workspace.` → moves to **Failed** (`FILE_NOT_FOUND`).
   - Submit `Delete demo.txt` → moves to **Awaiting Approval** → click **Reject** to preserve the file.

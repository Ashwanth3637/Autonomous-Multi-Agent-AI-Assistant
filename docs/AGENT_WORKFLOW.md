# Agent Workflow

## 7 Specialized Agents
1. **Supervisor Agent**: Classifies intent and coordinates execution.
2. **Planner Agent**: Decomposes complex goals into subtasks with dependencies.
3. **Research Agent**: Gathers relevant context from Redis long-term memory.
4. **Execution Agent**: Generates structured outputs for planned tasks.
5. **Memory Agent**: Manages `MEMORY_SAVE`, `MEMORY_RETRIEVE`, `MEMORY_UPDATE`, and `MEMORY_DELETE` in Redis.
6. **Tool Agent**: Discovers and invokes MCP tools (`calculate`, `read_file`, `write_file`, `search_files`, `get_current_datetime`, `generate_report`, `create_task`, `list_tasks`, `retrieve_memory`).
7. **Verification Agent**: Validates tool outputs, file existence, and triggers bounded retries.

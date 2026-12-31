# Known Limitations

1. **CPU-Only Ollama Inference**: On CPU-only machines, multi-agent LLM calls (`qwen2.5:3b`) take longer than GPU inference; lightweight routing and `qwen2.5:1.5b` Fast Mode mitigate this for simple queries.
2. **Cloud LLM Mode**: Requires user-supplied `CLOUD_LLM_ENDPOINT`, `CLOUD_LLM_API_KEY`, and `CLOUD_LLM_MODEL`. Live cloud verification is blocked when credentials are not configured.
3. **External MCP Integrations**: Email, Calendar, GitHub, and Web Search MCP servers are marked as optional and unconfigured until authorized.
4. **Browser Web Speech API**: Speech recognition depends on browser support (Chrome/Edge) and may use a browser-managed online service.

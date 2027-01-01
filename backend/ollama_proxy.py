"""Authenticated reverse proxy for local Ollama (port 11435 -> 11434)."""
import os
import time
from collections import defaultdict
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import StreamingResponse
import httpx

UPSTREAM_URL = os.getenv("OLLAMA_UPSTREAM_URL", "http://127.0.0.1:11434").rstrip("/")
PROXY_TOKEN = os.getenv("OLLAMA_PROXY_TOKEN") or os.getenv("OLLAMA_API_KEY") or ""
ALLOWED_PATHS = {"/api/tags", "/api/chat", "/api/embeddings"}
ALLOWED_MODELS = {"qwen2.5:1.5b", "qwen2.5:3b"}
MAX_BODY_BYTES = 262144
RATE_LIMIT_PER_MIN = int(os.getenv("OLLAMA_PROXY_RATE_LIMIT", "60"))

_hits: dict[str, list[float]] = defaultdict(list)

proxy_app = FastAPI(title="DoDo Ollama Authenticated Proxy", docs_url=None, redoc_url=None)


def _check_auth(request: Request) -> None:
    if not PROXY_TOKEN:
        raise HTTPException(status_code=503, detail="Proxy token not configured")
    auth = request.headers.get("authorization", "")
    if not auth.startswith("Bearer ") or auth[7:].strip() != PROXY_TOKEN:
        raise HTTPException(status_code=401, detail="Unauthorized")


def _check_rate_limit(request: Request) -> None:
    ip = request.client.host if request.client else "unknown"
    now = time.time()
    recent = [t for t in _hits[ip] if now - t < 60.0]
    if len(recent) >= RATE_LIMIT_PER_MIN:
        raise HTTPException(status_code=429, detail="Rate limit exceeded")
    recent.append(now)
    _hits[ip] = recent


@proxy_app.api_route("/{full_path:path}", methods=["GET", "POST"])
async def forward(full_path: str, request: Request):
    path = "/" + full_path.lstrip("/")
    if path not in ALLOWED_PATHS:
        raise HTTPException(status_code=403, detail="Endpoint not permitted")
    _check_auth(request)
    _check_rate_limit(request)

    body = await request.body()
    if len(body) > MAX_BODY_BYTES:
        raise HTTPException(status_code=413, detail="Request payload too large")
    if path in {"/api/chat", "/api/embeddings"} and body:
        import json as _json
        try:
            model = _json.loads(body).get("model", "")
            if model and model not in ALLOWED_MODELS:
                raise HTTPException(status_code=403, detail=f"Model '{model}' not permitted")
        except HTTPException:
            raise
        except Exception:
            pass
    target = f"{UPSTREAM_URL}{path}"
    if path == "/api/chat" and b'"stream": true' in body.replace(b" ", b"").lower():
        async def _stream():
            async with httpx.AsyncClient(timeout=120.0) as client:
                async with client.stream("POST", target, content=body, headers={"content-type": "application/json"}) as resp:
                    async for chunk in resp.aiter_bytes():
                        yield chunk
        return StreamingResponse(_stream(), media_type="application/x-ndjson")

    async with httpx.AsyncClient(timeout=120.0) as client:
        resp = await client.request(
            request.method,
            target,
            content=body,
            headers={"content-type": request.headers.get("content-type", "application/json")},
        )
        return Response(content=resp.content, status_code=resp.status_code, media_type=resp.headers.get("content-type"))

"""FastAPI application entrypoint."""
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import Cookie, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from backend.config import settings
from backend.memory.redis_client import redis_manager
from backend.models.llm_router import llm_router
from backend.services.auth_service import auth_service
from backend.api import auth, chat, agents, tasks, memory, tools, settings as settings_api, websocket


@asynccontextmanager
async def lifespan(app: FastAPI):
    import asyncio
    from backend.services.scheduler_service import scheduler_service

    async def _scheduler_loop():
        while True:
            await scheduler_service.run_due_schedules()
            await asyncio.sleep(30)

    sched_task = asyncio.create_task(_scheduler_loop())
    yield
    sched_task.cancel()
    await redis_manager.close()


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="Autonomous Multi-Agent AI Assistant powered by LangGraph, Ollama, Redis, MCP, FastAPI, and React.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, tags=["Auth"])
app.include_router(chat.router, tags=["Chat & Workflows"])
app.include_router(agents.router, tags=["Agents"])
app.include_router(tasks.router, tags=["Tasks & Approvals"])
app.include_router(memory.router, tags=["Memory"])
app.include_router(tools.router, tags=["Tools & Logs"])
app.include_router(settings_api.router, tags=["Models & Settings"])
app.include_router(websocket.router, tags=["WebSocket"])

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


@app.get("/", include_in_schema=False)
async def serve_landing():
    return FileResponse(str(FRONTEND_DIR / "landing.html"))


@app.get("/login", include_in_schema=False)
async def serve_login(dodo_session: str | None = Cookie(default=None)):
    if await auth_service.get_session(dodo_session):
        return RedirectResponse(url="/app")
    return FileResponse(str(FRONTEND_DIR / "login.html"))


@app.get("/register", include_in_schema=False)
async def serve_register(dodo_session: str | None = Cookie(default=None)):
    if await auth_service.get_session(dodo_session):
        return RedirectResponse(url="/app")
    return FileResponse(str(FRONTEND_DIR / "register.html"))


@app.get("/app", include_in_schema=False)
async def serve_app(dodo_session: str | None = Cookie(default=None)):
    session = await auth_service.get_session(dodo_session)
    if not session:
        return RedirectResponse(url="/login")
    return FileResponse(str(FRONTEND_DIR / "index.html"))


@app.get("/health", tags=["Health"])
async def health_check():
    redis_status = await redis_manager.check_health()
    ollama_status = await llm_router.ollama.check_health()
    return {
        "status": "ok",
        "redis": redis_status,
        "ollama": ollama_status,
        "routing_mode": llm_router.mode,
    }

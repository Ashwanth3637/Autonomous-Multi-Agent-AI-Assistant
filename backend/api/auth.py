"""Authentication REST API endpoints."""
from fastapi import APIRouter, Cookie, HTTPException, Response
from pydantic import BaseModel, Field
from backend.services.auth_service import auth_service, SESSION_TTL_SECONDS

router = APIRouter()
SESSION_COOKIE_NAME = "dodo_session"


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., min_length=5, max_length=150)
    password: str = Field(..., min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=150)
    password: str = Field(..., min_length=1, max_length=128)


@router.post("/auth/register")
async def register(req: RegisterRequest, response: Response):
    if "@" not in req.email:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    try:
        user = await auth_service.register(req.full_name, req.email, req.password)
        login_res = await auth_service.login(req.email, req.password)
        response.set_cookie(
            key=SESSION_COOKIE_NAME,
            value=login_res["token"],
            httponly=True,
            samesite="lax",
            max_age=SESSION_TTL_SECONDS,
        )
        return {"user": user}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Registration failed: {exc}")


@router.post("/auth/login")
async def login(req: LoginRequest, response: Response):
    try:
        res = await auth_service.login(req.email, req.password)
        response.set_cookie(
            key=SESSION_COOKIE_NAME,
            value=res["token"],
            httponly=True,
            samesite="lax",
            max_age=SESSION_TTL_SECONDS,
        )
        return {"user": res["user"]}
    except PermissionError as exc:
        raise HTTPException(status_code=429, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Login failed: {exc}")


@router.post("/auth/logout")
async def logout(response: Response, dodo_session: str | None = Cookie(default=None)):
    await auth_service.logout(dodo_session)
    response.delete_cookie(SESSION_COOKIE_NAME)
    return {"logged_out": True}


@router.get("/auth/me")
async def me(dodo_session: str | None = Cookie(default=None)):
    session = await auth_service.get_session(dodo_session)
    if not session:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return {"user": session}

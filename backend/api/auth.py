"""Authentication REST API endpoints."""
import re
from fastapi import APIRouter, Cookie, HTTPException, Response
from pydantic import BaseModel, Field
from backend.services.auth_service import auth_service, SESSION_TTL_SECONDS

router = APIRouter()
SESSION_COOKIE_NAME = "dodo_session"


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100)
    email: str = Field(..., min_length=5, max_length=150)
    password: str = Field(..., min_length=12, max_length=128)


_COMMON_PASSWORDS = {"password", "password123", "123456789012", "qwerty123456", "admin1234567", "welcome12345"}


def _validate_password_strength(pw: str) -> None:
    if len(pw) < 12:
        raise HTTPException(status_code=400, detail="Password must be at least 12 characters.")
    if not re.search(r"[A-Z]", pw):
        raise HTTPException(status_code=400, detail="Password must include at least one uppercase letter.")
    if not re.search(r"[a-z]", pw):
        raise HTTPException(status_code=400, detail="Password must include at least one lowercase letter.")
    if not re.search(r"\d", pw):
        raise HTTPException(status_code=400, detail="Password must include at least one number.")
    if not re.search(r"[^A-Za-z0-9]", pw):
        raise HTTPException(status_code=400, detail="Password must include at least one special character.")
    if pw.lower() in _COMMON_PASSWORDS:
        raise HTTPException(status_code=400, detail="Password is too common. Please choose a stronger password.")


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=150)
    password: str = Field(..., min_length=1, max_length=128)


@router.post("/auth/register")
async def register(req: RegisterRequest):
    if "@" not in req.email:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    _validate_password_strength(req.password)
    try:
        user = await auth_service.register(req.full_name, req.email, req.password)
        return {"message": "Account created successfully. Please sign in.", "user": user}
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

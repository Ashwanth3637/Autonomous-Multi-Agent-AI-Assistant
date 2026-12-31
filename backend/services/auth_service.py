"""Redis-backed authentication service with salted scrypt password hashing and session management."""
import hashlib
import hmac
import json
import os
import secrets
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, Optional
from backend.memory.redis_client import redis_manager

SESSION_TTL_SECONDS = 86400  # 24 hours


def _hash_password(password: str, salt: Optional[bytes] = None) -> str:
    s = salt or os.urandom(16)
    dk = hashlib.scrypt(password.encode("utf-8"), salt=s, n=16384, r=8, p=1)
    return f"{s.hex()}:{dk.hex()}"


def _verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, dk_hex = stored.split(":", 1)
        s = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(dk_hex)
        actual = hashlib.scrypt(password.encode("utf-8"), salt=s, n=16384, r=8, p=1)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


class AuthService:
    def _user_email_key(self, email: str) -> str:
        return f"auth:email:{email.strip().lower()}"

    def _session_key(self, token: str) -> str:
        return f"auth:session:{token}"

    def _rate_key(self, email: str) -> str:
        return f"auth:rate:{email.strip().lower()}"

    async def register(self, full_name: str, email: str, password: str) -> Dict[str, Any]:
        client = redis_manager.get_client()
        norm_email = email.strip().lower()
        if await client.get(self._user_email_key(norm_email)):
            raise ValueError("An account with this email already exists.")

        user_id = str(uuid.uuid4())
        record = {
            "id": user_id,
            "full_name": full_name.strip(),
            "email": norm_email,
            "password_hash": _hash_password(password),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await client.set(self._user_email_key(norm_email), json.dumps(record))
        return {"id": user_id, "full_name": record["full_name"], "email": norm_email}

    async def login(self, email: str, password: str) -> Dict[str, Any]:
        client = redis_manager.get_client()
        norm_email = email.strip().lower()

        attempts = await client.get(self._rate_key(norm_email))
        if attempts and int(attempts) >= 5:
            raise PermissionError("Too many failed login attempts. Please wait 60 seconds.")

        raw = await client.get(self._user_email_key(norm_email))
        if not raw:
            await client.incr(self._rate_key(norm_email))
            await client.expire(self._rate_key(norm_email), 60)
            raise ValueError("Invalid email or password.")

        user = json.loads(raw)
        if not _verify_password(password, user["password_hash"]):
            await client.incr(self._rate_key(norm_email))
            await client.expire(self._rate_key(norm_email), 60)
            raise ValueError("Invalid email or password.")

        await client.delete(self._rate_key(norm_email))
        token = secrets.token_urlsafe(32)
        session_data = {
            "user_id": user["id"],
            "full_name": user["full_name"],
            "email": user["email"],
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await client.set(self._session_key(token), json.dumps(session_data), ex=SESSION_TTL_SECONDS)
        return {"token": token, "user": {"id": user["id"], "full_name": user["full_name"], "email": user["email"]}}

    async def get_session(self, token: Optional[str]) -> Optional[Dict[str, Any]]:
        if not token:
            return None
        try:
            client = redis_manager.get_client()
            raw = await client.get(self._session_key(token))
            return json.loads(raw) if raw else None
        except Exception:
            return None

    async def logout(self, token: Optional[str]) -> None:
        if not token:
            return
        try:
            client = redis_manager.get_client()
            await client.delete(self._session_key(token))
        except Exception:
            pass


auth_service = AuthService()

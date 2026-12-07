from collections import defaultdict, deque
import hmac
from threading import Lock
import time

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from services.auth import TOKEN_TTL_SECONDS, issue_access_token

router = APIRouter(tags=["auth"])
_attempts: dict[str, deque[float]] = defaultdict(deque)
_attempts_lock = Lock()
_WINDOW_SECONDS = 15 * 60
_MAX_ATTEMPTS = 8


class LoginRequest(BaseModel):
    password: str = Field(min_length=1, max_length=256)


@router.post("/login")
def login(payload: LoginRequest, request: Request) -> dict[str, str | int]:
    settings = request.app.state.settings
    access_password = settings.app_access_password
    session_secret = settings.app_session_secret
    if access_password is None or session_secret is None:
        raise HTTPException(503, "El acceso remoto no está configurado.")

    client_ip = request.headers.get("cf-connecting-ip") or (
        request.client.host if request.client else "unknown"
    )
    now = time.time()
    with _attempts_lock:
        attempts = _attempts[client_ip]
        while attempts and now - attempts[0] > _WINDOW_SECONDS:
            attempts.popleft()
        if len(attempts) >= _MAX_ATTEMPTS:
            raise HTTPException(429, "Demasiados intentos. Vuelve a probar más tarde.")

    if not hmac.compare_digest(
        payload.password, access_password.get_secret_value()
    ):
        with _attempts_lock:
            _attempts[client_ip].append(now)
        raise HTTPException(401, "La contraseña no es correcta.")

    with _attempts_lock:
        _attempts.pop(client_ip, None)
    return {
        "access_token": issue_access_token(session_secret.get_secret_value()),
        "token_type": "bearer",
        "expires_in": TOKEN_TTL_SECONDS,
    }

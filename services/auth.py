import hashlib
import hmac
import time


TOKEN_TTL_SECONDS = 12 * 60 * 60


def issue_access_token(secret: str, *, now: int | None = None) -> str:
    expires_at = (int(time.time()) if now is None else now) + TOKEN_TTL_SECONDS
    payload = str(expires_at)
    signature = hmac.new(secret.encode(), payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{signature}"


def verify_access_token(token: str, secret: str, *, now: int | None = None) -> bool:
    try:
        expires_at, supplied_signature = token.split(".", 1)
        expires = int(expires_at)
    except (ValueError, TypeError):
        return False
    current_time = int(time.time()) if now is None else now
    if expires <= current_time or expires > current_time + TOKEN_TTL_SECONDS + 60:
        return False
    expected = hmac.new(secret.encode(), expires_at.encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(supplied_signature, expected)

"""Cookie de sesión firmada (HMAC-SHA256), sin estado en el servidor.

Funciona igual en varias instancias serverless. Para cerrar todas las sesiones de golpe,
basta con cambiar SESSION_SECRET.
"""

import base64
import hashlib
import hmac
import json
import time

COOKIE_NAME = "em_session"


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


def _sign(secret: str, payload: str) -> str:
    return _b64(hmac.new(secret.encode(), payload.encode(), hashlib.sha256).digest())


def issue(secret: str, username: str, ttl_seconds: int, now: float | None = None) -> str:
    now = time.time() if now is None else now
    payload = _b64(json.dumps({"u": username, "exp": int(now + ttl_seconds)}).encode())
    return f"{payload}.{_sign(secret, payload)}"


def verify(secret: str, token: str | None, now: float | None = None) -> str | None:
    """Devuelve el usuario si la cookie es válida y no venció; si no, None."""
    if not token or not secret or token.count(".") != 1:
        return None
    payload, signature = token.split(".")
    if not hmac.compare_digest(signature, _sign(secret, payload)):
        return None
    try:
        data = json.loads(_unb64(payload))
    except (ValueError, json.JSONDecodeError):
        return None
    now = time.time() if now is None else now
    if not isinstance(data, dict) or data.get("exp", 0) < now or not data.get("u"):
        return None
    return str(data["u"])

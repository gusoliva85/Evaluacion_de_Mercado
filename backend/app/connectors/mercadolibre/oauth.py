"""OAuth 2.0 Authorization Code (+ PKCE) contra Mercado Libre. Sin estado: sólo arma URLs y
hace los intercambios; la persistencia de tokens vive en services/auth_service.py."""

import base64
import hashlib
import secrets
from dataclasses import dataclass
from urllib.parse import urlencode

import httpx

from app.core.config import Settings
from app.core.errors import OAuthError


@dataclass(frozen=True)
class TokenResponse:
    access_token: str
    refresh_token: str | None
    expires_in: int
    user_id: str | None
    scope: str | None


def new_state() -> str:
    return secrets.token_urlsafe(32)


def new_code_verifier() -> str:
    return secrets.token_urlsafe(64)[:96]


def code_challenge(verifier: str) -> str:
    digest = hashlib.sha256(verifier.encode()).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode()


def build_authorization_url(settings: Settings, state: str, verifier: str | None) -> str:
    params = {
        "response_type": "code",
        "client_id": settings.ml_client_id,
        "redirect_uri": settings.ml_redirect_uri,
        "state": state,
    }
    if verifier:
        params["code_challenge"] = code_challenge(verifier)
        params["code_challenge_method"] = "S256"
    return f"{settings.ml_auth_base_url}/authorization?{urlencode(params)}"


def _post_token(settings: Settings, http: httpx.Client, data: dict[str, str]) -> TokenResponse:
    try:
        resp = http.post(
            f"{settings.ml_api_base_url}/oauth/token",
            data=data,
            headers={"accept": "application/json"},
            timeout=settings.ml_http_timeout_seconds,
        )
    except httpx.HTTPError as exc:
        raise OAuthError(f"No se pudo contactar a Mercado Libre: {exc.__class__.__name__}") from exc

    payload = resp.json() if resp.content else {}
    if resp.status_code != 200:
        raise OAuthError(
            "Mercado Libre rechazó la solicitud de token.",
            {
                "status": resp.status_code,
                "error": payload.get("error"),
                "message": payload.get("message"),
            },
        )
    return TokenResponse(
        access_token=payload["access_token"],
        refresh_token=payload.get("refresh_token"),
        expires_in=int(payload.get("expires_in", 0)),
        user_id=str(payload["user_id"]) if payload.get("user_id") is not None else None,
        scope=payload.get("scope"),
    )


def exchange_code(
    settings: Settings, http: httpx.Client, code: str, verifier: str | None
) -> TokenResponse:
    data = {
        "grant_type": "authorization_code",
        "client_id": settings.ml_client_id,
        "client_secret": settings.ml_client_secret,
        "code": code,
        "redirect_uri": settings.ml_redirect_uri,
    }
    if verifier:
        data["code_verifier"] = verifier
    return _post_token(settings, http, data)


def refresh(settings: Settings, http: httpx.Client, refresh_token: str) -> TokenResponse:
    return _post_token(
        settings,
        http,
        {
            "grant_type": "refresh_token",
            "client_id": settings.ml_client_id,
            "client_secret": settings.ml_client_secret,
            "refresh_token": refresh_token,
        },
    )

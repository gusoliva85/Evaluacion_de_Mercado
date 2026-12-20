"""Ciclo de vida de los tokens OAuth de Mercado Libre.

Reglas clave (ver guía §2.4):
- El refresh token es ROTATIVO y de un solo uso: tras renovar, se persiste el nuevo de inmediato.
- La duración se toma de `expires_in`, nunca de un valor fijo.
- Los tokens se guardan cifrados y nunca salen del backend.
"""

import threading
from datetime import timedelta
from urllib.parse import parse_qs, urlparse

import httpx
from sqlalchemy.orm import Session

from app.connectors.mercadolibre import oauth
from app.core.config import Settings
from app.core.errors import ConfigurationError, NotAuthenticatedError, OAuthError
from app.core.security import TokenCipher
from app.db.base import as_utc, utcnow
from app.repositories.auth_repo import AuthRepository
from app.schemas.auth import AuthorizeOut, AuthStatusOut, ManualCodeIn

PROVIDER = "mercadolibre"
PENDING_MAX_AGE = timedelta(minutes=15)
# Prefijo del `state` que le indica a la página puente (GitHub Pages) que devuelva la conexión
# a la plataforma publicada en vez de a localhost. Ver DOCUMENTACION §3.3.
PRODUCTION_STATE_PREFIX = "p."

# Un solo refresh a la vez en el proceso: dos refresh simultáneos con el mismo refresh token
# harían que el segundo falle (token de un solo uso).
_refresh_lock = threading.Lock()


class MercadoLibreAuthService:
    """Implementa además el protocolo TokenProvider que usa el cliente HTTP."""

    def __init__(self, db: Session, settings: Settings, http: httpx.Client) -> None:
        self.db = db
        self.settings = settings
        self.http = http
        self.repo = AuthRepository(db)
        self._cipher: TokenCipher | None = None

    @property
    def cipher(self) -> TokenCipher:
        if self._cipher is None:
            self._cipher = TokenCipher(self.settings.token_encryption_key)
        return self._cipher

    def _require_config(self) -> None:
        if not self.settings.ml_configured:
            raise ConfigurationError(
                "Faltan ML_CLIENT_ID / ML_CLIENT_SECRET / ML_REDIRECT_URI en backend/.env."
            )

    # ---------- Estado ----------
    def status(self) -> AuthStatusOut:
        token = self.repo.get_token(PROVIDER)
        return AuthStatusOut(
            provider=PROVIDER,
            configured=self.settings.ml_configured,
            connected=token is not None,
            external_user_id=token.external_user_id if token else None,
            expires_at=token.expires_at if token else None,
            scope=token.scope if token else None,
        )

    # ---------- Autorización ----------
    def start_authorization(self) -> AuthorizeOut:
        self._require_config()
        _ = self.cipher  # falla temprano si falta la clave de cifrado
        state = oauth.new_state()
        if self.settings.is_production:
            state = PRODUCTION_STATE_PREFIX + state
        verifier = oauth.new_code_verifier() if self.settings.ml_use_pkce else ""
        self.repo.add_pending(PROVIDER, state, verifier)
        self.db.commit()
        url = oauth.build_authorization_url(self.settings, state, verifier or None)
        return AuthorizeOut(authorization_url=url, state=state)

    def complete_authorization(self, code: str, state: str) -> AuthStatusOut:
        self._require_config()
        pending = self.repo.pop_pending(state, PENDING_MAX_AGE)
        if pending is None:
            raise OAuthError("`state` inválido o vencido. Volvé a iniciar la conexión.")
        resp = oauth.exchange_code(self.settings, self.http, code, pending.code_verifier or None)
        self._persist(resp)
        self.db.commit()
        return self.status()

    def complete_manual(self, data: ManualCodeIn) -> AuthStatusOut:
        code, state = data.code, data.state
        if data.redirected_url:
            qs = parse_qs(urlparse(data.redirected_url.strip()).query)
            code = code or (qs.get("code") or [None])[0]
            state = state or (qs.get("state") or [None])[0]
        if not code or not state:
            raise OAuthError("La URL pegada no contiene `code` y `state`.")
        return self.complete_authorization(code, state)

    def disconnect(self) -> None:
        self.repo.delete_token(PROVIDER)
        self.db.commit()

    # ---------- TokenProvider ----------
    def get_access_token(self) -> str:
        token = self.repo.get_token(PROVIDER)
        if token is None:
            raise NotAuthenticatedError(
                "No hay una cuenta de Mercado Libre conectada. Conectala desde la pantalla "
                "'Conexión'."
            )
        margin = timedelta(seconds=self.settings.ml_token_refresh_margin_seconds)
        if as_utc(token.expires_at) - margin <= utcnow():
            return self.force_refresh()
        return self.cipher.decrypt(token.access_token_enc)

    def force_refresh(self) -> str:
        self._require_config()
        with _refresh_lock:
            self.db.expire_all()  # releer: otro request pudo haber renovado ya
            # En Postgres bloquea la fila hasta el commit: dos instancias (Vercel) no pueden
            # renovar a la vez con el mismo refresh token (de un solo uso).
            token = self.repo.get_token(PROVIDER, lock=True)
            if token is None or not token.refresh_token_enc:
                raise NotAuthenticatedError("No hay refresh token. Volvé a conectar la cuenta.")
            margin = timedelta(seconds=self.settings.ml_token_refresh_margin_seconds)
            recently = token.updated_at and utcnow() - as_utc(token.updated_at) < timedelta(
                seconds=10
            )
            if recently and as_utc(token.expires_at) - margin > utcnow():
                return self.cipher.decrypt(token.access_token_enc)
            try:
                resp = oauth.refresh(
                    self.settings, self.http, self.cipher.decrypt(token.refresh_token_enc)
                )
            except OAuthError as exc:
                raise NotAuthenticatedError(
                    "No se pudo renovar el token de Mercado Libre. Volvé a conectar la cuenta.",
                    exc.details,
                ) from exc
            self._persist(resp)
            self.db.commit()  # el refresh token viejo ya no sirve: persistir YA
            return resp.access_token

    def _persist(self, resp: oauth.TokenResponse) -> None:
        self.repo.save_token(
            PROVIDER,
            access_token_enc=self.cipher.encrypt(resp.access_token),
            refresh_token_enc=self.cipher.encrypt(resp.refresh_token)
            if resp.refresh_token
            else None,
            expires_at=utcnow() + timedelta(seconds=resp.expires_in),
            scope=resp.scope,
            external_user_id=resp.user_id,
        )

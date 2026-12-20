"""Inicio de sesión de los usuarios de la plataforma (no de Mercado Libre)."""

from datetime import timedelta

from sqlalchemy.orm import Session

from app.core import sessions
from app.core.config import Settings
from app.core.errors import ConfigurationError, InvalidCredentialsError, LoginBlockedError
from app.core.passwords import DUMMY_HASH, verify_password
from app.repositories.access_repo import LoginAttemptRepository

# Fallos por IP (cualquier usuario) antes de bloquear esa IP durante la ventana.
MAX_FAILURES_PER_IP = 20


class SessionService:
    def __init__(self, db: Session, settings: Settings) -> None:
        self.settings = settings
        self.attempts = LoginAttemptRepository(db)

    def _require_config(self) -> None:
        if not self.settings.users or len(self.settings.session_secret) < 32:
            raise ConfigurationError(
                "El acceso no está configurado (AUTH_USERS / SESSION_SECRET). "
                "Ver documentacion/DOCUMENTACION.md §10."
            )

    def login(self, username: str, password: str, ip: str | None) -> tuple[str, int]:
        """Devuelve (cookie firmada, duración en segundos)."""
        self._require_config()
        user = username.strip().lower()
        window = timedelta(minutes=self.settings.login_window_minutes)
        if self.attempts.recent_failures(
            username=user, window=window
        ) >= self.settings.login_max_failures or (
            ip and self.attempts.recent_failures(ip=ip, window=window) >= MAX_FAILURES_PER_IP
        ):
            raise LoginBlockedError(
                f"Demasiados intentos fallidos. Probá de nuevo en "
                f"{self.settings.login_window_minutes} minutos."
            )
        stored = self.settings.users.get(user)
        ok = verify_password(password, stored or DUMMY_HASH) and stored is not None
        self.attempts.add(user, ip, ok)
        if not ok:
            raise InvalidCredentialsError("Usuario o contraseña incorrectos.")
        ttl = self.settings.session_hours * 3600
        return sessions.issue(self.settings.session_secret, user, ttl), ttl

    def current_user(self, cookie: str | None) -> str | None:
        user = sessions.verify(self.settings.session_secret, cookie)
        # Si se quitó al usuario de AUTH_USERS, su cookie deja de servir.
        return user if user and user in self.settings.users else None

"""Configuración central. Todo valor sensible o dependiente del entorno sale de variables
de entorno (o del archivo .env en desarrollo). Ningún otro módulo lee os.environ directamente."""

import os
from functools import lru_cache
from pathlib import Path

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
# Vercel define VERCEL=1 en sus servidores: ahí se arranca en modo producción aunque falte
# APP_ENV, para que un olvido de configuración nunca deje la plataforma abierta.
ON_VERCEL = bool(os.environ.get("VERCEL"))


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    # --- Aplicación ---
    app_name: str = "Evaluación de Mercado API"
    app_env: str = Field(
        default="production" if ON_VERCEL else "development",
        description="development | production | test",
    )
    log_level: str = "INFO"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    frontend_url: str = "http://localhost:5173"

    # --- Base de datos ---
    # La integración de Neon en Vercel define DATABASE_URL (y POSTGRES_URL según la versión).
    database_url: str = Field(
        default=f"sqlite:///{BACKEND_DIR / 'data' / 'app.db'}",
        validation_alias=AliasChoices("DATABASE_URL", "POSTGRES_URL", "database_url"),
    )

    # En producción (Vercel) se aplican las migraciones pendientes al arrancar.
    db_auto_migrate: bool = ON_VERCEL

    # --- Seguridad ---
    # Clave Fernet para cifrar tokens en reposo (cómo generarla: ver .env.example).
    token_encryption_key: str = ""

    # --- Acceso a la plataforma (login de los 2 usuarios) ---
    # Formato: "usuario:hash;usuario2:hash". El hash se genera con
    #   uv run python -m scripts.hash_password
    auth_users: str = ""
    # Clave para firmar la cookie de sesión (≥ 32 caracteres al azar).
    session_secret: str = ""
    session_hours: int = 72
    # Bloqueo de login: intentos fallidos permitidos por usuario en la ventana.
    login_max_failures: int = 5
    login_window_minutes: int = 15

    # --- Mercado Libre ---
    ml_client_id: str = ""
    ml_client_secret: str = ""
    ml_redirect_uri: str = ""
    ml_site_id: str = "MLA"
    ml_api_base_url: str = "https://api.mercadolibre.com"
    ml_auth_base_url: str = "https://auth.mercadolibre.com.ar"
    # PKCE: dejar en true si la app en DevCenter tiene PKCE habilitado (recomendado).
    ml_use_pkce: bool = True
    ml_http_timeout_seconds: float = 20.0
    ml_max_retries: int = 3
    # Margen antes del vencimiento del access token para renovarlo de forma preventiva.
    ml_token_refresh_margin_seconds: int = 300
    # Cada cuánto se considera "vieja" la copia local del árbol de categorías.
    ml_categories_ttl_hours: int = 24
    # Reutilizar la última captura en vez de volver a llamar a ML (ahorro de cuota).
    # El botón "Actualizar" del frontend fuerza una consulta nueva.
    ml_bestsellers_cache_hours: int = 6
    ml_trends_cache_hours: int = 24  # ML actualiza tendencias semanalmente
    # Tope de llamadas REALES a ML por día (UTC), compartido por toda la plataforma.
    # Lo servido desde la caché no cuenta. 0 = sin tope.
    ml_daily_call_budget: int = 200

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def users(self) -> dict[str, str]:
        """usuario → hash de contraseña."""
        out: dict[str, str] = {}
        for chunk in self.auth_users.split(";"):
            name, _, pw_hash = chunk.strip().partition(":")
            if name and pw_hash:
                out[name.strip().lower()] = pw_hash.strip()
        return out

    @property
    def auth_required(self) -> bool:
        # En producción el login es obligatorio siempre (si falta configurarlo, se cierra todo).
        return self.is_production or bool(self.users)

    def production_problems(self) -> list[str]:
        """Qué falta para operar en producción de forma segura (vacío = todo bien)."""
        problems = []
        if not self.users:
            problems.append("AUTH_USERS")
        if len(self.session_secret) < 32:
            problems.append("SESSION_SECRET (mínimo 32 caracteres)")
        if not self.token_encryption_key:
            problems.append("TOKEN_ENCRYPTION_KEY")
        if self.database_url.startswith("sqlite"):
            problems.append("DATABASE_URL (Postgres; SQLite no persiste en Vercel)")
        return problems

    @property
    def ml_configured(self) -> bool:
        return bool(self.ml_client_id and self.ml_client_secret and self.ml_redirect_uri)


@lru_cache
def get_settings() -> Settings:
    return Settings()

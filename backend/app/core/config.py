"""Configuración central. Todo valor sensible o dependiente del entorno sale de variables
de entorno (o del archivo .env en desarrollo). Ningún otro módulo lee os.environ directamente."""

from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    # --- Aplicación ---
    app_name: str = "Evaluación de Mercado API"
    app_env: str = Field(default="development", description="development | production | test")
    log_level: str = "INFO"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    frontend_url: str = "http://localhost:5173"

    # --- Base de datos ---
    database_url: str = f"sqlite:///{BACKEND_DIR / 'data' / 'app.db'}"

    # --- Seguridad ---
    # Clave Fernet para cifrar tokens en reposo (cómo generarla: ver .env.example).
    token_encryption_key: str = ""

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

    @property
    def ml_configured(self) -> bool:
        return bool(self.ml_client_id and self.ml_client_secret and self.ml_redirect_uri)


@lru_cache
def get_settings() -> Settings:
    return Settings()

"""Protección de la API: sesión obligatoria (cuando el acceso está activado) + cabecera propia
del frontend en cada pedido (bloquea pedidos disparados desde otros sitios, CSRF)."""

from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.core import sessions
from app.core.config import Settings, get_settings
from app.core.errors import ConfigurationError, ForbiddenRequestError, SessionRequiredError
from app.db.session import get_db
from app.services.session_service import SessionService

CSRF_HEADER = "x-requested-with"
CSRF_VALUE = "fetch"


def check_csrf_header(request: Request) -> None:
    if request.headers.get(CSRF_HEADER) != CSRF_VALUE:
        raise ForbiddenRequestError("Pedido rechazado: falta la cabecera de la aplicación.")


def client_ip(request: Request, settings: Settings) -> str | None:
    # En Vercel la IP real viene en x-forwarded-for (Vercel la reescribe: no es falsificable).
    if settings.is_production:
        forwarded = request.headers.get("x-real-ip") or request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


def ensure_configured(settings: Settings) -> None:
    """Cerrado por defecto: en producción, sin configuración completa no se expone nada."""
    if settings.is_production and (problems := settings.production_problems()):
        raise ConfigurationError(
            "Falta configurar el servidor (variables de entorno en Vercel): "
            + ", ".join(problems)
            + ".",
            {"missing": problems},
        )


def require_session(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> str | None:
    """Devuelve el usuario logueado (o None si el acceso no está activado, en desarrollo)."""
    if not settings.auth_required:
        return None
    ensure_configured(settings)
    check_csrf_header(request)
    user = SessionService(db, settings).current_user(request.cookies.get(sessions.COOKIE_NAME))
    if user is None:
        raise SessionRequiredError("Iniciá sesión para usar la plataforma.")
    request.state.user = user
    return user

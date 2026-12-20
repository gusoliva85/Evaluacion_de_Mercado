"""Errores de dominio. Las capas internas lanzan estas excepciones; la capa HTTP las traduce
a respuestas JSON uniformes ({"error": {"code", "message", "details"}})."""

from typing import Any


class AppError(Exception):
    status_code = 500
    code = "internal_error"

    def __init__(self, message: str, details: dict[str, Any] | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details or {}


class ConfigurationError(AppError):
    status_code = 500
    code = "configuration_error"


class NotAuthenticatedError(AppError):
    """No hay cuenta de Mercado Libre conectada o el token ya no sirve."""

    status_code = 401
    code = "not_authenticated"


class OAuthError(AppError):
    status_code = 400
    code = "oauth_error"


class UpstreamPermissionError(AppError):
    """El marketplace rechazó la consulta por permisos/políticas (401/403)."""

    status_code = 403
    code = "upstream_forbidden"


class UpstreamNotFoundError(AppError):
    status_code = 404
    code = "upstream_not_found"


class UpstreamRateLimitError(AppError):
    status_code = 429
    code = "upstream_rate_limited"


class NotCachedError(AppError):
    """Se pidió un dato sólo desde la caché local y todavía no fue descargado."""

    status_code = 409
    code = "not_cached"


class UpstreamError(AppError):
    status_code = 502
    code = "upstream_error"


class SessionRequiredError(AppError):
    """Falta iniciar sesión en la plataforma (no confundir con la cuenta de ML)."""

    status_code = 401
    code = "session_required"


class InvalidCredentialsError(AppError):
    status_code = 401
    code = "invalid_credentials"


class LoginBlockedError(AppError):
    status_code = 429
    code = "login_blocked"


class ForbiddenRequestError(AppError):
    """Pedido sin la cabecera propia del frontend (protección CSRF)."""

    status_code = 403
    code = "forbidden_request"


class CallBudgetExceededError(AppError):
    """Se alcanzó el tope diario de llamadas reales a un marketplace."""

    status_code = 429
    code = "call_budget_exceeded"


class ResourceNotFoundError(AppError):
    """Un recurso propio (p. ej. un candidato) no existe."""

    status_code = 404
    code = "not_found"

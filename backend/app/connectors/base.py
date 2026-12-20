"""Contratos comunes a todos los conectores de marketplaces."""

from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol


@dataclass(frozen=True)
class CachedResponse:
    status_code: int
    body: Any
    fetched_at: datetime


class ResponseCache(Protocol):
    """Almacén de respuestas crudas. Lo implementa un repositorio; el conector no conoce la BD."""

    def get(self, source: str, key: str) -> CachedResponse | None: ...

    def put(
        self, source: str, key: str, path: str, params: dict, status_code: int, body: Any
    ) -> None: ...


class CallBudget(Protocol):
    """Tope de llamadas reales. `consume` lanza CallBudgetExceededError si no queda cupo."""

    def consume(self, source: str) -> None: ...


class TokenProvider(Protocol):
    def get_access_token(self) -> str:
        """Devuelve un access token vigente (renovándolo si hace falta)."""
        ...

    def force_refresh(self) -> str:
        """Renueva el token aunque no haya vencido (p.ej. tras un 401)."""
        ...

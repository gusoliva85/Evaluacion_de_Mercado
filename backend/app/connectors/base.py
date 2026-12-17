"""Contratos comunes a todos los conectores de marketplaces."""

from typing import Protocol


class TokenProvider(Protocol):
    def get_access_token(self) -> str:
        """Devuelve un access token vigente (renovándolo si hace falta)."""
        ...

    def force_refresh(self) -> str:
        """Renueva el token aunque no haya vencido (p.ej. tras un 401)."""
        ...

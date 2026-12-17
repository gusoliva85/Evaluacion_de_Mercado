from datetime import datetime

from pydantic import BaseModel


class AuthStatusOut(BaseModel):
    provider: str
    configured: bool  # ¿Hay client_id/secret/redirect en .env?
    connected: bool  # ¿Hay tokens guardados?
    external_user_id: str | None = None
    expires_at: datetime | None = None
    scope: str | None = None


class AuthorizeOut(BaseModel):
    authorization_url: str
    state: str


class ManualCodeIn(BaseModel):
    """URL completa a la que redirigió Mercado Libre (o sólo el `code` + `state`)."""

    redirected_url: str | None = None
    code: str | None = None
    state: str | None = None

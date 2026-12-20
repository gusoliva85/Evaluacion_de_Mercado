from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.api.security import check_csrf_header, client_ip, ensure_configured
from app.core import sessions
from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.schemas.access import LoginIn, SessionOut
from app.services.session_service import SessionService

router = APIRouter(prefix="/session", tags=["sesión"])

SettingsDep = Annotated[Settings, Depends(get_settings)]
DbDep = Annotated[Session, Depends(get_db)]


def _set_cookie(response: Response, settings: Settings, value: str, max_age: int) -> None:
    response.set_cookie(
        sessions.COOKIE_NAME,
        value,
        max_age=max_age,
        httponly=True,  # inaccesible desde JavaScript
        secure=settings.is_production,  # sólo por HTTPS en producción
        samesite="lax",
        path="/api",
    )


@router.get("", response_model=SessionOut)
def current(request: Request, db: DbDep, settings: SettingsDep) -> SessionOut:
    if not settings.auth_required:
        return SessionOut(auth_required=False, authenticated=True)
    ensure_configured(settings)
    user = SessionService(db, settings).current_user(request.cookies.get(sessions.COOKIE_NAME))
    return SessionOut(auth_required=True, authenticated=user is not None, username=user)


@router.post("/login", response_model=SessionOut, dependencies=[Depends(check_csrf_header)])
def login(
    data: LoginIn, request: Request, response: Response, db: DbDep, settings: SettingsDep
) -> SessionOut:
    ensure_configured(settings)
    token, ttl = SessionService(db, settings).login(
        data.username, data.password, client_ip(request, settings)
    )
    _set_cookie(response, settings, token, ttl)
    return SessionOut(auth_required=True, authenticated=True, username=data.username.lower())


@router.post("/logout", response_model=SessionOut, dependencies=[Depends(check_csrf_header)])
def logout(response: Response, settings: SettingsDep) -> SessionOut:
    _set_cookie(response, settings, "", 0)
    return SessionOut(auth_required=settings.auth_required, authenticated=False)

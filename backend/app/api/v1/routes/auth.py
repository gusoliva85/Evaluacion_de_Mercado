from fastapi import APIRouter
from fastapi.responses import RedirectResponse

from app.api.deps import AuthServiceDep, SettingsDep
from app.core.errors import AppError
from app.schemas.auth import AuthorizeOut, AuthStatusOut, ManualCodeIn

router = APIRouter(prefix="/auth/mercadolibre", tags=["autenticación"])


@router.get("/status", response_model=AuthStatusOut)
def status(auth: AuthServiceDep) -> AuthStatusOut:
    return auth.status()


@router.post("/authorize", response_model=AuthorizeOut)
def authorize(auth: AuthServiceDep) -> AuthorizeOut:
    """Genera la URL de autorización de Mercado Libre (con state + PKCE)."""
    return auth.start_authorization()


@router.get("/callback", include_in_schema=False)
def callback(code: str, state: str, auth: AuthServiceDep, settings: SettingsDep):
    """Destino del redirect_uri cuando el backend está publicado en HTTPS."""
    try:
        auth.complete_authorization(code, state)
        return RedirectResponse(f"{settings.frontend_url}/conexion?ok=1")
    except AppError as exc:
        return RedirectResponse(f"{settings.frontend_url}/conexion?error={exc.code}")


@router.post("/manual", response_model=AuthStatusOut)
def manual(data: ManualCodeIn, auth: AuthServiceDep) -> AuthStatusOut:
    """Alternativa local: pegar la URL a la que redirigió Mercado Libre."""
    return auth.complete_manual(data)


@router.delete("", status_code=204)
def disconnect(auth: AuthServiceDep) -> None:
    auth.disconnect()

from fastapi import APIRouter

from app.api.deps import AuthServiceDep
from app.schemas.auth import AuthorizeOut, AuthStatusOut, ManualCodeIn

router = APIRouter(prefix="/auth/mercadolibre", tags=["autenticación"])


@router.get("/status", response_model=AuthStatusOut)
def status(auth: AuthServiceDep) -> AuthStatusOut:
    return auth.status()


@router.post("/authorize", response_model=AuthorizeOut)
def authorize(auth: AuthServiceDep) -> AuthorizeOut:
    """Genera la URL de autorización de Mercado Libre (con state + PKCE)."""
    return auth.start_authorization()


@router.post("/manual", response_model=AuthStatusOut)
def manual(data: ManualCodeIn, auth: AuthServiceDep) -> AuthStatusOut:
    """Completa la conexión con `code` y `state` (los trae la página puente o se pega la URL)."""
    return auth.complete_manual(data)


@router.delete("", status_code=204)
def disconnect(auth: AuthServiceDep) -> None:
    auth.disconnect()

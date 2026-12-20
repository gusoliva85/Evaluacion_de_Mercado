from fastapi import APIRouter
from sqlalchemy import text

from app.api.deps import DbDep, SettingsDep

router = APIRouter(tags=["sistema"])


@router.get("/health")
def health(db: DbDep, settings: SettingsDep) -> dict:
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "env": settings.app_env,
        "ml_configured": settings.ml_configured,
        "auth_required": settings.auth_required,
    }

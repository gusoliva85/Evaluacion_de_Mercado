from fastapi import APIRouter, Depends

from app.api.security import require_session
from app.api.v1.routes import auth, candidates, data, health, market, rankings, session

api_router = APIRouter(prefix="/api/v1")
# Públicas: estado del servidor y el propio login.
api_router.include_router(health.router)
api_router.include_router(session.router)
# Todo lo demás exige sesión iniciada (cuando el acceso está activado).
protected = [Depends(require_session)]
api_router.include_router(auth.router, dependencies=protected)
api_router.include_router(market.router, dependencies=protected)
api_router.include_router(data.router, dependencies=protected)
api_router.include_router(candidates.router, dependencies=protected)
api_router.include_router(rankings.router, dependencies=protected)

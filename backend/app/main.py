import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.errors import register_error_handlers
from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.http import new_http_client
from app.core.logging import configure_logging

log = logging.getLogger(__name__)


def create_app() -> FastAPI:
    settings = get_settings()
    configure_logging(settings.log_level)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if settings.is_production and (problems := settings.production_problems()):
            # No se cae: la API responde "falta configurar" y no expone nada (ver security.py).
            log.error("Configuración de producción incompleta: %s", ", ".join(problems))
        elif settings.db_auto_migrate:
            from app.db.migrate import ensure_upgraded

            ensure_upgraded(settings.database_url)
        # Un único cliente HTTP con pool de conexiones para todos los conectores.
        app.state.http = new_http_client()
        yield
        app.state.http.close()

    # En producción no se publica la documentación interactiva de la API.
    docs = (
        {}
        if not settings.is_production
        else {"docs_url": None, "redoc_url": None, "openapi_url": None}
    )
    app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan, **docs)
    if not settings.is_production:  # en producción frontend y API comparten dominio
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    @app.middleware("http")
    async def _no_store(request: Request, call_next):
        response = await call_next(request)
        # Los datos son privados: que ningún navegador ni proxy los guarde.
        response.headers.setdefault("Cache-Control", "no-store")
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        return response

    register_error_handlers(app)
    app.include_router(api_router)
    return app


app = create_app()

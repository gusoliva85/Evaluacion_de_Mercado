"""Aplicar migraciones de Alembic desde código (arranque en producción y scripts)."""

import logging
import threading

from alembic.config import Config
from sqlalchemy import text

from alembic import command
from app.core.config import BACKEND_DIR
from app.db.session import build_engine

log = logging.getLogger(__name__)
# Número arbitrario y fijo para el advisory lock de Postgres.
_LOCK_ID = 4_815_162_342
_done = False
_guard = threading.Lock()


def alembic_config(url: str) -> Config:
    cfg = Config()
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.attributes["database_url"] = url
    return cfg


def upgrade(url: str) -> None:
    """`alembic upgrade head` sobre `url`. En Postgres, con un lock: si varias instancias
    arrancan juntas, sólo una migra y las demás esperan."""
    engine = build_engine(url)
    try:
        if engine.dialect.name == "postgresql":
            with engine.connect() as conn:
                # Lock de TRANSACCIÓN (no de sesión): funciona también detrás del pooler de
                # Neon, que reparte transacciones entre conexiones. Se libera con el commit.
                conn.execute(text("SELECT pg_advisory_xact_lock(:id)"), {"id": _LOCK_ID})
                cfg = alembic_config(url)
                cfg.attributes["connection"] = conn
                command.upgrade(cfg, "head")
                conn.commit()
        else:
            command.upgrade(alembic_config(url), "head")
    finally:
        engine.dispose()
    log.info("Migraciones al día")


def ensure_upgraded(url: str) -> None:
    """Migra una sola vez por instancia (en el lifespan o en el primer pedido)."""
    global _done
    if _done:
        return
    with _guard:
        if not _done:
            upgrade(url)
            _done = True

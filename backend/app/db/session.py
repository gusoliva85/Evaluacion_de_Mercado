import contextlib
import ssl
from collections.abc import Iterator
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import BACKEND_DIR, get_settings

# Parámetros de libpq que el driver pg8000 no entiende: se traducen a connect_args.
_LIBPQ_ONLY = {"sslmode", "channel_binding", "sslrootcert", "options"}


def normalize_url(url: str) -> tuple[str, dict]:
    """Acepta URLs de Postgres tal como las dan Neon/Vercel (`postgres://…?sslmode=require`)
    y las adapta al driver pg8000 (Python puro: no depende de binarios en el servidor)."""
    if not url.startswith(("postgres://", "postgresql://", "postgresql+")):
        return url, {}
    parts = urlsplit(url)
    scheme = "postgresql+pg8000"
    query = dict(parse_qsl(parts.query))
    sslmode = query.get("sslmode", "")
    clean = {k: v for k, v in query.items() if k not in _LIBPQ_ONLY}
    connect_args: dict = {}
    local = parts.hostname in {"localhost", "127.0.0.1", None}
    if sslmode in {"require", "verify-ca", "verify-full"} or (not local and sslmode != "disable"):
        connect_args["ssl_context"] = ssl.create_default_context()
    return urlunsplit((scheme, parts.netloc, parts.path, urlencode(clean), "")), connect_args


def build_engine(url: str) -> Engine:
    url, connect_args = normalize_url(url)
    is_sqlite = url.startswith("sqlite")
    if is_sqlite:
        # Disco de sólo lectura (Vercel sin DATABASE_URL): no tumbar el arranque.
        with contextlib.suppress(OSError):
            (BACKEND_DIR / "data").mkdir(exist_ok=True)
        engine = create_engine(url, connect_args={"check_same_thread": False})

        @event.listens_for(engine, "connect")
        def _sqlite_pragmas(dbapi_conn, _record):  # pragma: no cover - trivial
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.execute("PRAGMA journal_mode=WAL")
            cur.close()

        return engine
    # Funciones serverless: pocas conexiones, verificadas y recicladas (Neon corta las ociosas).
    return create_engine(
        url,
        connect_args=connect_args,
        hide_parameters=True,  # los errores nunca muestran valores (tokens, etc.) en logs
        pool_pre_ping=True,
        pool_size=2,
        max_overflow=3,
        pool_recycle=240,
    )


engine = build_engine(get_settings().database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    settings = get_settings()
    if settings.db_auto_migrate and not settings.production_problems():
        # Por si la plataforma no ejecuta el lifespan: migra una vez por instancia.
        from app.db.migrate import ensure_upgraded

        ensure_upgraded(settings.database_url)
    db = SessionLocal()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

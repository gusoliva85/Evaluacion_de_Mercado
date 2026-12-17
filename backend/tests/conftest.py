"""Fixtures compartidas. Nunca se llama a la API real: se usa httpx.MockTransport."""

from collections.abc import Callable, Iterator
from datetime import timedelta

import httpx
import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

import app.models  # noqa: F401
from app.api import deps
from app.core.config import Settings, get_settings
from app.core.security import TokenCipher
from app.db.base import Base, utcnow
from app.db.session import get_db
from app.main import create_app
from app.repositories.auth_repo import AuthRepository

Handler = Callable[[httpx.Request], httpx.Response]


@pytest.fixture
def settings() -> Settings:
    return Settings(
        _env_file=None,
        app_env="test",
        database_url="sqlite://",
        token_encryption_key=Fernet.generate_key().decode(),
        ml_client_id="123",
        ml_client_secret="secret",
        ml_redirect_uri="https://example.com/cb",
        ml_max_retries=2,
    )


@pytest.fixture
def db(settings: Settings) -> Iterator[Session]:
    from sqlalchemy import create_engine
    from sqlalchemy.pool import StaticPool

    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, expire_on_commit=False)()
    yield session
    session.close()


class Router:
    """Mock de la API de ML: registrar respuestas por path y ver qué se llamó."""

    def __init__(self) -> None:
        self.routes: dict[str, Handler | httpx.Response] = {}
        self.calls: list[httpx.Request] = []

    def add(self, path: str, response: Handler | httpx.Response | dict | list, status=200):
        if isinstance(response, (dict, list)):
            response = httpx.Response(status, json=response)
        self.routes[path] = response

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.calls.append(request)
        handler = self.routes.get(request.url.path)
        if handler is None:
            return httpx.Response(404, json={"message": "not found", "error": "not_found"})
        return handler(request) if callable(handler) else handler

    def paths(self) -> list[str]:
        return [c.url.path for c in self.calls]


@pytest.fixture
def ml_api() -> Router:
    return Router()


@pytest.fixture
def http(ml_api: Router) -> Iterator[httpx.Client]:
    with httpx.Client(transport=httpx.MockTransport(ml_api)) as client:
        yield client


@pytest.fixture
def store_token(db: Session, settings: Settings):
    def _store(access="AT-1", refresh="RT-1", expires_in=3600):
        cipher = TokenCipher(settings.token_encryption_key)
        AuthRepository(db).save_token(
            "mercadolibre",
            access_token_enc=cipher.encrypt(access),
            refresh_token_enc=cipher.encrypt(refresh),
            expires_at=utcnow() + timedelta(seconds=expires_in),
            scope="read offline_access",
            external_user_id="999",
        )
        db.commit()

    return _store


@pytest.fixture
def client(db: Session, settings: Settings, http: httpx.Client) -> Iterator[TestClient]:
    app = create_app()

    def _db():
        yield db
        db.commit()

    app.dependency_overrides[get_db] = _db
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[deps.get_http_client] = lambda: http
    with TestClient(app) as tc:
        yield tc

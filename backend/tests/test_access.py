"""Acceso a la plataforma (login), protección CSRF y tope diario de llamadas a ML."""

import pytest

from app.core import sessions
from app.core.config import get_settings
from app.core.passwords import hash_password, verify_password
from app.db.session import normalize_url
from app.services.auth_service import PRODUCTION_STATE_PREFIX

H = {"X-Requested-With": "fetch"}
SECRET = "s" * 40


def use(client, settings, **changes):
    s = settings.model_copy(update=changes)
    client.app.dependency_overrides[get_settings] = lambda: s
    return s


@pytest.fixture
def secured(client, settings):
    users = f"gustavo:{hash_password('clave-larga-1', iterations=1000)}"
    return use(client, settings, auth_users=users, session_secret=SECRET)


def test_password_hash_roundtrip():
    h = hash_password("hola-mundo", iterations=1000)
    assert verify_password("hola-mundo", h)
    assert not verify_password("otra", h)
    assert not verify_password("hola-mundo", "basura")


def test_session_token_tamper_and_expiry():
    tok = sessions.issue(SECRET, "gustavo", 60, now=1000)
    assert sessions.verify(SECRET, tok, now=1010) == "gustavo"
    assert sessions.verify(SECRET, tok, now=2000) is None  # vencida
    assert sessions.verify("otra-clave" * 4, tok, now=1010) is None
    payload, sig = tok.split(".")
    assert sessions.verify(SECRET, f"{payload}x.{sig}", now=1010) is None


def test_protected_routes_need_session_and_header(client, secured):
    assert client.get("/api/v1/health").status_code == 200  # pública
    assert client.get("/api/v1/session").json() == {
        "auth_required": True,
        "authenticated": False,
        "username": None,
    }
    r = client.get("/api/v1/mercadolibre/usage")
    assert r.status_code == 403 and r.json()["error"]["code"] == "forbidden_request"
    r = client.get("/api/v1/mercadolibre/usage", headers=H)
    assert r.status_code == 401 and r.json()["error"]["code"] == "session_required"


def test_login_flow(client, secured):
    assert (
        client.post(
            "/api/v1/session/login", json={"username": "gustavo", "password": "clave-larga-1"}
        ).status_code
        == 403
    )  # sin cabecera
    r = client.post(
        "/api/v1/session/login",
        headers=H,
        json={"username": "Gustavo", "password": "clave-larga-1"},
    )
    assert r.status_code == 200 and r.json()["username"] == "gustavo"
    cookie = r.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "path=/api" in cookie
    assert client.get("/api/v1/mercadolibre/usage", headers=H).status_code == 200
    client.post("/api/v1/session/logout", headers=H)
    assert client.get("/api/v1/mercadolibre/usage", headers=H).status_code == 401


def test_login_blocks_after_failures(client, secured):
    for _ in range(secured.login_max_failures):
        r = client.post(
            "/api/v1/session/login", headers=H, json={"username": "gustavo", "password": "mal"}
        )
        assert r.json()["error"]["code"] == "invalid_credentials"
    # Ni siquiera la contraseña correcta entra durante el bloqueo.
    r = client.post(
        "/api/v1/session/login",
        headers=H,
        json={"username": "gustavo", "password": "clave-larga-1"},
    )
    assert r.status_code == 429 and r.json()["error"]["code"] == "login_blocked"


def test_unknown_user_same_error(client, secured):
    r = client.post("/api/v1/session/login", headers=H, json={"username": "nadie", "password": "x"})
    assert r.json()["error"]["code"] == "invalid_credentials"


def test_production_fails_closed_without_config(client, settings):
    use(client, settings, app_env="production", auth_users="", session_secret="")
    r = client.get("/api/v1/mercadolibre/usage", headers=H)
    assert r.status_code == 500 and r.json()["error"]["code"] == "configuration_error"
    assert "AUTH_USERS" in r.json()["error"]["details"]["missing"]


def test_session_endpoint_explains_missing_config(client, settings):
    # Vercel sin Neon todavía: la pantalla tiene que decir qué falta, no un 500 genérico.
    users = f"gustavo:{hash_password('clave-larga-1', iterations=1000)}"
    use(client, settings, app_env="production", auth_users=users, session_secret=SECRET)
    for r in (
        client.get("/api/v1/session", headers=H),
        client.post("/api/v1/session/login", headers=H, json={"username": "g", "password": "x"}),
    ):
        assert r.status_code == 500 and r.json()["error"]["code"] == "configuration_error"
        assert "DATABASE_URL" in r.json()["error"]["message"]


def test_engine_survives_read_only_disk(monkeypatch):
    from pathlib import Path

    from app.db.session import build_engine

    def read_only(*_a, **_k):
        raise OSError(30, "Read-only file system")

    monkeypatch.setattr(Path, "mkdir", read_only)
    build_engine("sqlite:////var/task/backend/data/app.db")  # no debe lanzar


def test_production_cookie_is_secure(client, settings):
    users = f"gustavo:{hash_password('clave-larga-1', iterations=1000)}"
    use(
        client,
        settings,
        app_env="production",
        auth_users=users,
        session_secret=SECRET,
        database_url="postgresql://u:p@db.example/x",
    )
    r = client.post(
        "/api/v1/session/login",
        headers=H,
        json={"username": "gustavo", "password": "clave-larga-1"},
    )
    assert "secure" in r.headers["set-cookie"].lower()


def test_daily_call_budget(client, settings, ml_api, store_token):
    use(client, settings, ml_daily_call_budget=2)
    store_token()
    ml_api.add("/trends/MLA", [{"keyword": "pava"}, {"keyword": "termo"}, {"keyword": "mate"}])
    ml_api.add("/products/search", {"paging": {"total": 0}, "results": []})
    r = client.get("/api/v1/mercadolibre/demand", params={"fetch": True})
    # 1 tendencias + 1 término; el tercer pedido real se corta antes de salir.
    assert r.status_code == 429 and r.json()["error"]["code"] == "call_budget_exceeded"
    assert len(ml_api.calls) == 2
    usage = client.get("/api/v1/mercadolibre/usage").json()
    assert usage["used"] == 2 and usage["limit"] == 2
    # Lo ya guardado se sigue sirviendo sin consumir cupo.
    assert client.get("/api/v1/mercadolibre/demand").status_code == 200


def test_production_state_has_prefix(client, settings):
    users = f"gustavo:{hash_password('clave-larga-1', iterations=1000)}"
    use(
        client,
        settings,
        app_env="production",
        auth_users=users,
        session_secret=SECRET,
        database_url="postgresql://u:p@db.example/x",
    )
    client.post(
        "/api/v1/session/login",
        headers=H,
        json={"username": "gustavo", "password": "clave-larga-1"},
    )
    # TestClient usa http://: la cookie "secure" no viaja, así que se la pasamos a mano.
    token = sessions.issue(SECRET, "gustavo", 60)
    client.cookies.set(sessions.COOKIE_NAME, token)
    r = client.post("/api/v1/auth/mercadolibre/authorize", headers=H)
    assert r.status_code == 200 and r.json()["state"].startswith(PRODUCTION_STATE_PREFIX)


@pytest.mark.parametrize(
    ("url", "expected", "ssl"),
    [
        (
            "postgres://u:p@ep-x.neon.tech/db?sslmode=require&channel_binding=require",
            "postgresql+pg8000://u:p@ep-x.neon.tech/db",
            True,
        ),
        ("postgresql://u:p@localhost:5432/db", "postgresql+pg8000://u:p@localhost:5432/db", False),
        ("sqlite:///x.db", "sqlite:///x.db", False),
    ],
)
def test_normalize_url(url, expected, ssl):
    out, args = normalize_url(url)
    assert out == expected and ("ssl_context" in args) is ssl

from urllib.parse import parse_qs, urlparse

import httpx

from app.connectors.mercadolibre import oauth
from app.services.auth_service import MercadoLibreAuthService


def test_authorization_url_has_pkce_and_state(settings):
    url = oauth.build_authorization_url(settings, "st", "verifier-123")
    qs = parse_qs(urlparse(url).query)
    assert url.startswith("https://auth.mercadolibre.com.ar/authorization?")
    assert qs["state"] == ["st"] and qs["client_id"] == ["123"]
    assert qs["code_challenge_method"] == ["S256"]
    assert qs["code_challenge"] == [oauth.code_challenge("verifier-123")]


def test_manual_flow_exchanges_code_and_stores_encrypted(db, settings, http, ml_api):
    def token(req: httpx.Request):
        body = parse_qs(req.content.decode())
        assert body["grant_type"] == ["authorization_code"]
        assert body["code"] == ["CODE"] and "code_verifier" in body
        return httpx.Response(
            200,
            json={
                "access_token": "AT",
                "refresh_token": "RT",
                "expires_in": 21600,
                "user_id": 42,
                "scope": "read",
            },
        )

    ml_api.add("/oauth/token", token)
    svc = MercadoLibreAuthService(db, settings, http)
    start = svc.start_authorization()
    status = svc.complete_manual(
        type(
            "D",
            (),
            {
                "redirected_url": f"https://example.com/cb?code=CODE&state={start.state}",
                "code": None,
                "state": None,
            },
        )()
    )
    assert status.connected and status.external_user_id == "42"
    stored = svc.repo.get_token("mercadolibre")
    assert stored.access_token_enc != "AT"  # cifrado
    assert svc.get_access_token() == "AT"


def test_state_is_single_use(db, settings, http, ml_api):
    ml_api.add("/oauth/token", {"access_token": "AT", "refresh_token": "RT", "expires_in": 10})
    svc = MercadoLibreAuthService(db, settings, http)
    st = svc.start_authorization().state
    svc.complete_authorization("C", st)
    try:
        svc.complete_authorization("C", st)
        raise AssertionError("debería fallar")
    except Exception as exc:
        assert "state" in str(exc)


def test_expired_token_is_refreshed_and_rotated(db, settings, http, ml_api, store_token):
    store_token(access="OLD", refresh="RT-OLD", expires_in=-10)

    def token(req: httpx.Request):
        body = parse_qs(req.content.decode())
        assert body["refresh_token"] == ["RT-OLD"]
        return httpx.Response(
            200, json={"access_token": "NEW", "refresh_token": "RT-NEW", "expires_in": 21600}
        )

    ml_api.add("/oauth/token", token)
    svc = MercadoLibreAuthService(db, settings, http)
    assert svc.get_access_token() == "NEW"
    stored = svc.repo.get_token("mercadolibre")
    assert svc.cipher.decrypt(stored.refresh_token_enc) == "RT-NEW"

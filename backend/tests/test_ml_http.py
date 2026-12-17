import httpx
import pytest

from app.connectors.mercadolibre.http import MercadoLibreHttpClient
from app.core.errors import UpstreamPermissionError


class FakeTokens:
    def __init__(self):
        self.token, self.refreshes = "T1", 0

    def get_access_token(self):
        return self.token

    def force_refresh(self):
        self.refreshes += 1
        self.token = f"T{self.refreshes + 1}"
        return self.token


def make(settings, handler):
    http = httpx.Client(transport=httpx.MockTransport(handler))
    tokens = FakeTokens()
    return MercadoLibreHttpClient(settings, tokens, http, sleep=lambda _: None), tokens


def test_retries_on_429_then_succeeds(settings):
    calls = []

    def handler(req):
        calls.append(req)
        return httpx.Response(429) if len(calls) < 2 else httpx.Response(200, json={"ok": 1})

    c, _ = make(settings, handler)
    assert c.get("/x") == {"ok": 1}
    assert len(calls) == 2


def test_401_forces_single_refresh(settings):
    def handler(req):
        ok = req.headers["Authorization"] == "Bearer T2"
        return httpx.Response(200, json=[1]) if ok else httpx.Response(401, json={})

    c, tokens = make(settings, handler)
    assert c.get("/x") == [1]
    assert tokens.refreshes == 1


def test_403_maps_to_permission_error_with_details(settings):
    c, _ = make(
        settings, lambda r: httpx.Response(403, json={"code": "PA_UNAUTHORIZED", "message": "nope"})
    )
    with pytest.raises(UpstreamPermissionError) as e:
        c.get("/sites/MLA/search")
    assert e.value.details["upstream_code"] == "PA_UNAUTHORIZED"

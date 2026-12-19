"""Caché de respuestas: minimizar llamadas reales a Mercado Libre."""

from tests.test_api_market import PRODUCT

CATALOG = {
    "paging": {"total": 1},
    "results": [
        {
            **PRODUCT,
            "domain_id": "MLA-HEADPHONES",
            "attributes": [
                {"id": "BRAND", "name": "Marca", "value_name": "Acme"},
                {"id": "MODEL", "name": "Modelo", "value_name": "X1"},
                {"id": "EMPTY", "name": "Vacío", "value_name": None},
            ],
            "main_features": [{"text": "Bluetooth 5.3"}],
        }
    ],
}


def test_catalog_search_is_served_from_cache(client, ml_api, store_token):
    store_token()
    ml_api.add("/products/search", CATALOG)
    url = "/api/v1/mercadolibre/catalog/search"
    first = client.get(url, params={"q": "auriculares"}).json()
    second = client.get(url, params={"q": "auriculares"}).json()
    assert first == second
    assert ml_api.paths().count("/products/search") == 1
    p = first["results"][0]
    assert (p["brand"], p["model"]) == ("Acme", "X1")
    assert [a["id"] for a in p["attributes"]] == ["BRAND", "MODEL"]  # sin valores vacíos
    assert p["main_features"] == ["Bluetooth 5.3"]


def test_refresh_bypasses_cache(client, ml_api, store_token):
    store_token()
    ml_api.add("/products/search", CATALOG)
    url = "/api/v1/mercadolibre/catalog/search"
    client.get(url, params={"q": "auriculares"})
    client.get(url, params={"q": "auriculares", "refresh": True})
    assert ml_api.paths().count("/products/search") == 2


def test_forbidden_is_cached_and_not_retried(client, ml_api, store_token):
    store_token()
    ml_api.add(
        "/highlights/MLA/category/MLA1",
        {"code": "PA_UNAUTHORIZED_RESULT_FROM_POLICIES", "message": "no"},
        status=403,
    )
    url = "/api/v1/mercadolibre/best-sellers"
    r1 = client.get(url, params={"category_id": "MLA1"})
    r2 = client.get(url, params={"category_id": "MLA1"})
    assert r1.status_code == r2.status_code == 403
    assert r2.json()["error"]["details"]["cached"] is True
    assert ml_api.paths().count("/highlights/MLA/category/MLA1") == 1


def test_raw_responses_explorer(client, ml_api, store_token):
    store_token()
    ml_api.add("/trends/MLA", [{"keyword": "mesa plegable"}])
    client.get("/api/v1/mercadolibre/trends")
    rows = client.get("/api/v1/data/responses").json()
    assert rows[0]["path"] == "/trends/MLA" and rows[0]["status_code"] == 200
    body = client.get(f"/api/v1/data/responses/{rows[0]['id']}").json()["body"]
    assert body == [{"keyword": "mesa plegable"}]

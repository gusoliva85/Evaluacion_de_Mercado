"""Portada por rubros: sólo datos guardados; descarga explícita por rubro."""

from tests.test_api_market import HIGHLIGHTS, ITEMS_BULK, PRODUCT

ROOTS = [{"id": "MLA1051", "name": "Celulares"}, {"id": "MLA1000", "name": "Electrónica"}]


def setup_ml(ml_api, blocked_highlights=False):
    ml_api.add("/sites/MLA/categories", ROOTS)
    ml_api.add(
        "/categories/MLA1051",
        {
            "id": "MLA1051",
            "name": "Celulares",
            "total_items_in_this_category": 2963653,
            "path_from_root": [{"id": "MLA1051", "name": "Celulares"}],
        },
    )
    ml_api.add("/trends/MLA/MLA1051", [{"keyword": "iphone"}, {"keyword": "funda"}])
    ml_api.add("/trends/MLA", [{"keyword": "mesa plegable"}])
    if blocked_highlights:
        ml_api.add(
            "/highlights/MLA/category/MLA1051",
            {"code": "PA_UNAUTHORIZED_RESULT_FROM_POLICIES"},
            status=403,
        )
    else:
        ml_api.add("/highlights/MLA/category/MLA1051", HIGHLIGHTS)
        ml_api.add("/items/bulk", ITEMS_BULK)
        ml_api.add("/products/MLA222", PRODUCT)


def test_overview_never_calls_ml(client, ml_api, store_token):
    store_token()
    setup_ml(ml_api)
    r = client.get("/api/v1/mercadolibre/overview").json()
    assert ml_api.calls == []
    assert r["rubros"] == [] and r["general_trends_status"] == "pending"


def test_download_rubro_then_overview_from_cache(client, ml_api, store_token):
    store_token()
    setup_ml(ml_api)
    client.get("/api/v1/mercadolibre/categories")  # raíces (1 llamada)
    s = client.post("/api/v1/mercadolibre/rubros/MLA1051/download").json()
    assert s["best_sellers_status"] == "available"
    assert s["best_sellers_top"][0]["listing"]["title"] == "Freidora A"
    assert s["total_items"] == 2963653 and s["trends_top"][0]["keyword"] == "iphone"

    calls = len(ml_api.calls)
    client.post("/api/v1/mercadolibre/rubros/MLA1051/download")  # todo en caché
    o = client.get("/api/v1/mercadolibre/overview").json()
    assert len(ml_api.calls) == calls
    by_id = {x["id"]: x for x in o["rubros"]}
    assert by_id["MLA1051"]["best_sellers_status"] == "available"
    assert by_id["MLA1000"]["best_sellers_status"] == "pending"
    assert by_id["MLA1000"]["trends_status"] == "pending"


def test_blocked_best_sellers_reported(client, ml_api, store_token):
    store_token()
    setup_ml(ml_api, blocked_highlights=True)
    s = client.post("/api/v1/mercadolibre/rubros/MLA1051/download").json()
    assert s["best_sellers_status"] == "blocked" and s["best_sellers_top"] == []
    assert s["trends_status"] == "available"

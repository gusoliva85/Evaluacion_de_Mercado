"""Tests de punta a punta de la API propia, con la API de ML simulada."""

HIGHLIGHTS = {
    "query_data": {"highlight_type": "BEST_SELLER"},
    "content": [
        {"id": "MLA111", "position": 1, "type": "ITEM"},
        {"id": "MLA222", "position": 2, "type": "PRODUCT"},
        {"id": "MLA333", "position": 3, "type": "ITEM"},
    ],
}
ITEMS_BULK = [
    {
        "code": 200,
        "body": {
            "id": "MLA111",
            "title": "Freidora A",
            "price": 100000,
            "currency_id": "ARS",
            "permalink": "https://x/1",
            "thumbnail": "http://img/1.jpg",
            "seller": {"id": 7},
        },
    },
    {
        "code": 200,
        "body": {"id": "MLA333", "title": "Freidora C", "price": 80000, "currency_id": "ARS"},
    },
]
PRODUCT = {
    "id": "MLA222",
    "name": "Freidora B",
    "pictures": [{"url": "https://img/2.jpg"}],
    "buy_box_winner": {"price": 90000, "currency_id": "ARS", "seller_id": 8},
}


def test_requires_connection(client):
    r = client.get("/api/v1/mercadolibre/trends")
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "not_authenticated"


def test_best_sellers_enriched_and_persisted(client, ml_api, store_token):
    store_token()
    ml_api.add("/highlights/MLA/category/MLA1055", HIGHLIGHTS)
    ml_api.add("/items/bulk", ITEMS_BULK)
    ml_api.add("/products/MLA222", PRODUCT)

    r = client.get("/api/v1/mercadolibre/best-sellers", params={"category_id": "MLA1055"})
    assert r.status_code == 200, r.text
    body = r.json()
    assert [e["listing"]["title"] for e in body["entries"]] == [
        "Freidora A",
        "Freidora B",
        "Freidora C",
    ]
    assert body["entries"][0]["listing"]["thumbnail"] == "https://img/1.jpg"
    assert body["snapshot_id"] is not None

    snaps = client.get("/api/v1/mercadolibre/snapshots").json()
    assert snaps[0]["kind"] == "ranking" and snaps[0]["entries"] == 3


def test_items_bulk_falls_back_to_legacy(client, ml_api, store_token):
    store_token()
    ml_api.add(
        "/highlights/MLA/category/MLA1",
        {"content": [{"id": "MLA111", "type": "ITEM", "position": 1}]},
    )
    ml_api.add("/items", ITEMS_BULK[:1])
    r = client.get("/api/v1/mercadolibre/best-sellers", params={"category_id": "MLA1"})
    assert r.json()["entries"][0]["listing"]["title"] == "Freidora A"
    assert "/items/bulk" in ml_api.paths() and "/items" in ml_api.paths()


def test_trends(client, ml_api, store_token):
    store_token()
    ml_api.add("/trends/MLA", [{"keyword": "freidora", "url": "u"}, {"keyword": "aire"}])
    r = client.get("/api/v1/mercadolibre/trends").json()
    assert [k["keyword"] for k in r["keywords"]] == ["freidora", "aire"]
    assert r["keywords"][0]["position"] == 1


def test_search_falls_back_to_catalog_on_403(client, ml_api, store_token):
    store_token()
    ml_api.add("/sites/MLA/search", {"message": "forbidden", "error": "forbidden"}, status=403)
    ml_api.add("/products/search", {"paging": {"total": 1}, "results": [PRODUCT]})
    r = client.get("/api/v1/mercadolibre/search", params={"q": "freidora"}).json()
    assert r["mode"] == "catalog" and r["notice"]
    assert r["price_stats"]["count"] == 1


def test_search_listings_with_stats(client, ml_api, store_token):
    store_token()
    ml_api.add(
        "/sites/MLA/search",
        {
            "paging": {"total": 2},
            "results": [b["body"] for b in ITEMS_BULK],
            "available_sorts": [{"id": "price_asc", "name": "Menor"}],
        },
    )
    r = client.get("/api/v1/mercadolibre/search", params={"q": "freidora"}).json()
    assert r["mode"] == "listings" and r["total"] == 2
    assert r["price_stats"]["min"] == "80000" and r["price_stats"]["median"] == "90000.00"


def test_categories_cached(client, ml_api, store_token):
    store_token()
    ml_api.add(
        "/sites/MLA/categories", [{"id": "MLA1", "name": "Uno"}, {"id": "MLA2", "name": "Dos"}]
    )
    assert len(client.get("/api/v1/mercadolibre/categories").json()) == 2
    client.get("/api/v1/mercadolibre/categories")
    assert ml_api.paths().count("/sites/MLA/categories") == 1


def test_invalid_category_id_rejected(client):
    r = client.get("/api/v1/mercadolibre/best-sellers", params={"category_id": "drop table"})
    assert r.status_code == 422


def test_best_sellers_reuses_recent_snapshot(client, ml_api, store_token):
    store_token()
    ml_api.add("/highlights/MLA/category/MLA1055", HIGHLIGHTS)
    ml_api.add("/items/bulk", ITEMS_BULK)
    ml_api.add("/products/MLA222", PRODUCT)
    url = "/api/v1/mercadolibre/best-sellers"

    first = client.get(url, params={"category_id": "MLA1055"}).json()
    calls = len(ml_api.calls)
    second = client.get(url, params={"category_id": "MLA1055"}).json()
    assert len(ml_api.calls) == calls  # no volvió a llamar a ML
    assert second["from_cache"] and not first["from_cache"]
    assert [e["listing"]["title"] for e in second["entries"]] == [
        e["listing"]["title"] for e in first["entries"]
    ]

    client.get(url, params={"category_id": "MLA1055", "refresh": True})
    assert len(ml_api.calls) > calls


def test_trends_cache_separates_general_and_category(client, ml_api, store_token):
    store_token()
    ml_api.add("/trends/MLA", [{"keyword": "general"}])
    ml_api.add("/trends/MLA/MLA1", [{"keyword": "cat"}])
    client.get("/api/v1/mercadolibre/trends")
    r = client.get("/api/v1/mercadolibre/trends", params={"category_id": "MLA1"}).json()
    assert r["keywords"][0]["keyword"] == "cat" and not r["from_cache"]
    r = client.get("/api/v1/mercadolibre/trends").json()
    assert r["from_cache"] and r["keywords"][0]["keyword"] == "general"
    assert ml_api.paths().count("/trends/MLA") == 1

"""Lo más pedido a nivel producto (búsquedas → catálogo)."""

from app.schemas.market import CatalogAttribute, CatalogProduct
from app.services.audience import audience_of


def prod(pid, **attrs):
    return {
        "id": pid,
        "name": f"Producto {pid}",
        "attributes": [{"id": k, "name": k, "value_name": v} for k, v in attrs.items()],
    }


def P(**attrs):
    return CatalogProduct(
        source="t",
        id="X",
        name="x",
        attributes=[CatalogAttribute(id=k, name=k, value=v) for k, v in attrs.items()],
    )


def test_audience_mapping():
    assert audience_of(P(GENDER="Hombre")) == "Hombre"
    assert audience_of(P(GENDER="Mujer")) == "Mujer"
    assert audience_of(P(AGE_GROUP="Niños", GENDER="Sin género")) == "Niños"
    assert audience_of(P(IS_INFANT="Sí")) == "Niños"
    assert audience_of(P(AGE_GROUP="Bebés")) == "Bebés"
    assert audience_of(P(GENDER="Sin género")) == "Unisex"
    assert audience_of(P(COLOR="Rojo")) == "General"


def setup(ml_api):
    ml_api.add("/trends/MLA", [{"keyword": "botines"}, {"keyword": "mesa plegable"}])

    def search(req):
        import httpx

        q = req.url.params["q"]
        assert req.url.params["limit"] == "20"
        if q == "botines":
            res = [
                prod("MLA1", GENDER="Hombre"),
                prod("MLA2", GENDER="Mujer"),
                prod("MLA3"),
                prod("MLA4"),
            ]
        else:
            res = [prod("MLA1"), prod("MLA9", AGE_GROUP="Niños")]  # MLA1 repetido
        return httpx.Response(200, json={"paging": {"total": 9}, "results": res})

    ml_api.add("/products/search", search)


def test_demand_cached_only_makes_no_calls(client, ml_api, store_token):
    store_token()
    setup(ml_api)
    r = client.get("/api/v1/mercadolibre/demand").json()
    assert r["status"] == "pending" and r["products"] == [] and ml_api.calls == []


def test_demand_fetch_then_served_from_cache(client, ml_api, store_token):
    store_token()
    setup(ml_api)
    r = client.get("/api/v1/mercadolibre/demand", params={"fetch": True}).json()
    assert r["status"] == "available" and r["source"] == "searches"
    assert r["calls_made"] == 3  # 1 tendencias + 2 términos
    ids = [p["product"]["id"] for p in r["products"]]
    assert ids == ["MLA1", "MLA2", "MLA3", "MLA9"]  # top 3 por término, sin repetidos
    assert [p["audience"] for p in r["products"]] == ["Hombre", "Mujer", "General", "Niños"]
    assert r["products"][3]["term"] == "mesa plegable"

    calls = len(ml_api.calls)
    again = client.get("/api/v1/mercadolibre/demand").json()
    assert len(ml_api.calls) == calls and again["status"] == "available"
    assert again["calls_made"] == 0


def test_match_warning_flags_clear_mismatches():
    from app.services.match_quality import match_warning

    def named(name, brand=None):
        return CatalogProduct(source="t", id="X", name=name, brand=brand)

    w = match_warning
    assert "accesorio (funda)" in w("samsung s23 ultra", named("Funda Spigen S23 Ultra"))
    assert "accesorio (cargador)" in w("iphone 15", named("Cargador Tipo C iPhone 15"))
    assert "no menciona" in w("dell tienda oficial", named("Zumbivita 30ml - Tienda oficial"))
    assert "modelo «a35»" in w("mercedes benz a35", named("Mercedes-Benz Man Edt 100 Ml"))
    # Coincidencias reales: no se marcan.
    assert w("zapatillas adidas hombre", named("adidas Alphaedge Hombre", "adidas")) is None
    assert match_warning("botines", named("Botines Kappa Termoli")) is None
    assert match_warning("piletas", named("Pileta Estructural 3000 L")) is None
    assert match_warning("nokia 1100 2026", named("Nokia 1100 desbloqueado")) is None
    assert match_warning("fundas iphone", named("Funda iPhone 15 silicona")) is None

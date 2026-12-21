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
    ml_api.add("/sites/MLA/domain_discovery/search", [])  # ML no sabe el tipo: sólo texto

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
    assert r["calls_made"] == 5  # 1 tendencias + 2 términos × (dominio + búsqueda)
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


def test_pick_domain_prefers_the_prediction_that_names_the_search():
    from app.schemas.market import DomainPrediction as D
    from app.services.domain_match import pick_domain

    # Respuestas reales de ML (2026-12-21): su primera predicción no es la que corresponde.
    notebook = [
        D(domain_id="MLA-NOTEBOOKS_AND_WRITING_PADS", domain_name="Cuadernos y libretas"),
        D(domain_id="MLA-PLANNERS_AND_PERSONAL_DIARIES", domain_name="Agendas y diarios"),
        D(domain_id="MLA-NOTEBOOKS", domain_name="Notebooks"),
    ]
    assert pick_domain("notebook", notebook).domain_id == "MLA-NOTEBOOKS"
    aire = [
        D(domain_id="MLA-VEHICLE_AC", domain_name="Rejillas de aire acondicionado para vehículos"),
        D(domain_id="MLA-COOLERS", domain_name="Climatizadores portátiles"),
        D(domain_id="MLA-AIR_CONDITIONERS", domain_name="Aires acondicionados"),
    ]
    assert pick_domain("aire acondicionado", aire).domain_id == "MLA-AIR_CONDITIONERS"
    lava = [
        D(domain_id="MLA-MINI_WASHING_MACHINES", domain_name="Mini lavarropas"),
        D(domain_id="MLA-WASHING_MACHINES", domain_name="Lavarropas"),
        D(domain_id="MLA-TOY_WASHING_MACHINES", domain_name="Lavarropas de juguete"),
    ]
    assert pick_domain("lavarropas", lava).domain_id == "MLA-WASHING_MACHINES"
    cel = [D(domain_id="MLA-CELLPHONES", domain_name="Celulares y smartphones")]
    assert pick_domain("celulares", cel).domain_id == "MLA-CELLPHONES"
    # Si ninguna predicción nombra la búsqueda: None (se resuelve con las reglas 2 a 4).
    assert pick_domain("samsung s23 ultra", cel) is None
    assert pick_domain("lo que sea", []) is None


def test_resolve_reuses_a_related_search_and_prefers_predicted_domains():
    from app.schemas.market import DomainPrediction as D
    from app.services.domain_match import prefer_predicted, resolve_domains

    ac = D(domain_id="MLA-AIR_CONDITIONERS", domain_name="Aires acondicionados")
    trim = D(domain_id="MLA-VEHICLE_TRIM", domain_name="Piezas de moldura de tablero")
    chosen = resolve_domains({"aire acondicionado": [ac], "aire acondicionado inverter": [trim]})
    assert chosen["aire acondicionado inverter"] is ac
    cell = D(domain_id="MLA-CELLPHONES", domain_name="Celulares y smartphones")
    sign = D(domain_id="MLA-SIGNS", domain_name="Carteles decorativos")
    chosen = resolve_domains({"iphone 17": [cell], "blue label": [sign]})
    assert chosen["iphone 17"] is cell  # nombra un modelo: se confía en ML
    assert chosen["blue label"] is None  # whisky, no carteles: se busca por texto

    found = [("funda", "MLA-CELLPHONE_COVERS"), ("s23", "MLA-CELLPHONES")]
    cel = [
        D(domain_id="MLA-CELLPHONES", domain_name="Celulares y smartphones"),
        D(domain_id="MLA-CELLPHONE_COVERS", domain_name="Fundas"),
    ]
    assert prefer_predicted(found, cel, lambda f: f[1]) == [("s23", "MLA-CELLPHONES")]
    assert prefer_predicted(found, [], lambda f: f[1]) == found


def test_demand_searches_inside_the_predicted_domain(client, ml_api, store_token):
    import httpx

    store_token()
    ml_api.add("/trends/MLA", [{"keyword": "notebook gamer"}])
    ml_api.add(
        "/sites/MLA/domain_discovery/search",
        [
            {"domain_id": "MLA-NOTEBOOKS_AND_WRITING_PADS", "category_name": "Cuadernos"},
            {
                "domain_id": "MLA-NOTEBOOKS",
                "domain_name": "Notebooks",
                "category_name": "Notebooks",
            },
        ],
    )

    def search(req):
        assert req.url.params["domain_id"] == "MLA-NOTEBOOKS"
        res = [
            {**prod("MLA1"), "name": "Notebook HP 14", "domain_id": "MLA-NOTEBOOKS"},
            {**prod("MLA2"), "name": "Notebook Pastel5", "domain_id": "MLA-BOOKS"},
        ]
        return httpx.Response(200, json={"paging": {"total": 2}, "results": res})

    ml_api.add("/products/search", search)
    r = client.get("/api/v1/mercadolibre/demand", params={"fetch": True}).json()
    assert [p["product"]["id"] for p in r["products"]] == ["MLA1"]  # el libro queda afuera
    assert r["products"][0]["term_domain"] == "Notebooks"


def test_category_keeps_only_searches_of_that_category(client, ml_api, store_token):
    """En Celulares, ML lista "mate pro x2": su tipo de producto es de otro rubro y se omite.
    Las fichas por color de un mismo modelo (misma ficha madre) cuentan una vez."""
    import httpx

    store_token()
    ml_api.add("/trends/MLA/MLA1051", [{"keyword": "mate pro x2"}, {"keyword": "moto g9"}])

    def predict(req):
        if req.url.params["q"] == "mate pro x2":
            return httpx.Response(
                200,
                json=[{"domain_id": "MLA-MATES", "domain_name": "Mates", "category_id": "MLA9"}],
            )
        cell = {"domain_id": "MLA-CELLPHONES", "domain_name": "Celulares", "category_id": "MLA1055"}
        return httpx.Response(200, json=[cell])

    ml_api.add("/sites/MLA/domain_discovery/search", predict)
    root = {"id": "MLA1051", "name": "Celulares y Teléfonos"}
    ml_api.add("/categories/MLA9", {"id": "MLA9", "name": "Mates", "path_from_root": []})
    ml_api.add(
        "/categories/MLA1055",
        {
            "id": "MLA1055",
            "name": "Celulares",
            "path_from_root": [root, {"id": "MLA1055", "name": "Celulares"}],
        },
    )

    def search(req):
        assert req.url.params["domain_id"] == "MLA-CELLPHONES"
        res = [
            {**prod("MLA1"), "name": "Moto G9 Rosa", "parent_id": "MLAP1"},
            {**prod("MLA2"), "name": "Moto G9 Azul", "parent_id": "MLAP1"},
            {**prod("MLA3"), "name": "Moto G9 Plus", "parent_id": "MLAP2"},
        ]
        return httpx.Response(200, json={"paging": {"total": 3}, "results": res})

    ml_api.add("/products/search", search)
    r = client.get(
        "/api/v1/mercadolibre/demand", params={"category_id": "MLA1051", "fetch": True}
    ).json()
    assert r["status"] == "available"
    assert r["terms_outside"] == ["mate pro x2"]
    assert [p["product"]["id"] for p in r["products"]] == ["MLA1", "MLA3"]


def test_demand_modes_ask_before_spending(client, ml_api, store_token, db):
    """Guardado: 0 llamadas y cuánto costaría. Completar: no repide lo vencido. Actualizar:
    vuelve a pedir búsquedas de la semana y productos, no el tipo de producto."""
    from datetime import timedelta

    from sqlalchemy import update

    from app.db.base import utcnow
    from app.models import ApiResponse

    store_token()
    setup(ml_api)
    r = client.get("/api/v1/mercadolibre/demand").json()
    assert r["status"] == "pending" and r["calls_to_complete"] == 41  # 1 + 20 × 2
    assert ml_api.calls == []

    client.get("/api/v1/mercadolibre/demand", params={"fetch": True})
    r = client.get("/api/v1/mercadolibre/demand").json()
    assert r["calls_to_complete"] == 0 and r["calls_to_refresh"] == 3  # tendencias + 2

    db.execute(update(ApiResponse).values(fetched_at=utcnow() - timedelta(days=40)))
    db.commit()
    again = client.get("/api/v1/mercadolibre/demand", params={"fetch": True}).json()
    assert again["calls_made"] == 0 and again["status"] == "available"

    fresh = client.get("/api/v1/mercadolibre/demand", params={"refresh": True}).json()
    assert fresh["calls_made"] == 3


def test_trends_saved_only_never_calls(client, ml_api, store_token):
    store_token()
    ml_api.add("/trends/MLA", [{"keyword": "termo"}])
    r = client.get("/api/v1/mercadolibre/trends", params={"saved": True})
    assert r.status_code == 409 and ml_api.calls == []


def test_generic_search_becomes_a_category_tile_without_products(client, ml_api, store_token):
    """ "celulares" sólo trae fichas con esa palabra en el nombre ("Celulares LG"): se muestra
    como acceso a su categoría y no se gasta la búsqueda."""
    store_token()
    ml_api.add("/trends/MLA", [{"keyword": "celulares"}])
    ml_api.add(
        "/sites/MLA/domain_discovery/search",
        [
            {
                "domain_id": "MLA-CELLPHONES",
                "domain_name": "Celulares y smartphones",
                "category_id": "MLA1055",
                "category_name": "Celulares y Smartphones",
            }
        ],
    )
    r = client.get("/api/v1/mercadolibre/demand", params={"fetch": True}).json()
    assert r["status"] == "available" and r["products"] == []
    assert r["generic_terms"][0]["keyword"] == "celulares"
    assert r["generic_terms"][0]["category_id"] == "MLA1055"
    assert "/products/search" not in ml_api.paths()


def test_is_generic():
    from app.schemas.market import DomainPrediction as D
    from app.services.domain_match import is_generic

    cel = D(domain_id="MLA-CELLPHONES", domain_name="Celulares y smartphones")
    assert is_generic("celulares", cel)
    assert not is_generic("samsung s23 ultra", cel)  # nombra un modelo
    assert not is_generic("celulares samsung", cel)  # nombra una marca
    ac = D(domain_id="MLA-AC", domain_name="Aires acondicionados")
    assert is_generic("aire acondicionado", ac)
    assert not is_generic("aire acondicionado inverter", ac)
    assert not is_generic("blue label", None)

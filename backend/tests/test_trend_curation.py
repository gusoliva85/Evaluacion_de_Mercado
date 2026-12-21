"""Curado de tendencias: bloques de ML, limpieza y descarte de lo que no es producto."""

from app.schemas.market import TrendKeyword, trend_group
from app.services.trend_curation import clean_keyword, curate, discard_reason, most_searched


def kw(pos, text):
    return TrendKeyword(position=pos, keyword=text)


def fifty(overrides):
    """Lista de 50 como la de ML; `overrides` = {posición: término}."""
    return [{"keyword": overrides.get(i, f"producto {i}")} for i in range(1, 51)]


def test_blocks_follow_ml_positions():
    assert [trend_group(p) for p in (1, 10, 11, 30, 31, 50)] == [
        "growth",
        "growth",
        "desired",
        "desired",
        "popular",
        "popular",
    ]


def test_clean_keyword_fixes_typing_noise():
    assert clean_keyword("´lavarropas") == "lavarropas"
    assert clean_keyword("!aires acondicionados") == "aires acondicionados"
    assert clean_keyword("aire acondicionado,") == "aire acondicionado"
    assert clean_keyword("aire acondicionado, inverter") == "aire acondicionado inverter"
    assert clean_keyword("microondas y") == "microondas"
    assert clean_keyword("play5.") == "play5"
    assert clean_keyword("termo stanley}") == "termo stanley"
    assert clean_keyword("Royal Canin Mini Adult 7.5 kg") == "royal canin mini adult 7.5 kg"


def test_discards_what_is_not_a_product():
    for term in (
        "buscar",
        "mec",
        "ingresa a mi cuenta",
        "mecado libre chile",
        "samsung tienda oficial",
        "tienda apple",
        "samsung store argentina",
        "fravega chile",
        "hurones venta criadero",
    ):
        assert discard_reason(clean_keyword(term)), term
    for term in ("gps", "samsung", "iphone falso", "notebook", "pava electrica", "hurones"):
        assert discard_reason(clean_keyword(term)) is None, term


def test_curate_ranks_inside_each_block_and_drops_repeats():
    raw = [
        kw(1, "pileta"),
        kw(11, "notebook"),
        kw(12, "buscar"),
        kw(13, "celulares"),
        kw(14, "aire acondicionado,"),
        kw(15, "aire acondicionado"),
        kw(31, "pava electrica"),
    ]
    kept, discarded = curate(raw)
    assert [(t.keyword, t.group, t.group_rank) for t in kept] == [
        ("pileta", "growth", 1),
        ("notebook", "desired", 1),
        ("celulares", "desired", 2),
        ("aire acondicionado", "desired", 3),
        ("pava electrica", "popular", 1),
    ]
    assert [(d.position, d.reason) for d in discarded] == [
        (12, "Búsqueda de navegación, no de un producto"),
        (15, "Repetido"),
    ]
    # La posición cruda de ML se conserva (define el bloque).
    assert kept[1].position == 11


def test_most_searched_uses_desired_block_or_falls_back():
    kept, _ = curate([kw(1, "pileta"), kw(11, "notebook"), kw(31, "pava")])
    assert [t.keyword for t in most_searched(kept, 5)] == ["notebook"]
    short, _ = curate([kw(1, "pileta"), kw(2, "botines")])
    assert [t.keyword for t in most_searched(short, 5)] == ["pileta", "botines"]


def test_trends_endpoint_returns_curated_blocks(client, ml_api, store_token):
    store_token()
    ml_api.add("/trends/MLA", fifty({12: "buscar", 13: "´lavarropas"}))
    r = client.get("/api/v1/mercadolibre/trends").json()
    by_pos = {k["position"]: k for k in r["keywords"]}
    assert 12 not in by_pos and r["discarded"][0]["keyword"] == "buscar"
    assert by_pos[13]["keyword"] == "lavarropas"
    assert by_pos[13]["group"] == "desired" and by_pos[13]["group_rank"] == 2
    assert by_pos[1]["group"] == "growth" and by_pos[31]["group"] == "popular"


def test_demand_uses_most_searched_block(client, ml_api, store_token):
    store_token()
    ml_api.add("/trends/MLA", fifty({11: "buscar", 12: "notebook"}))
    ml_api.add(
        "/products/search",
        {"paging": {"total": 1}, "results": [{"id": "MLA7", "name": "Notebook X"}]},
    )
    client.get("/api/v1/mercadolibre/demand", params={"fetch": True})
    r = client.get("/api/v1/mercadolibre/demand").json()
    first = r["products"][0]
    assert first["term"] == "notebook"
    assert first["term_group"] == "desired" and first["term_position"] == 1
    assert r["terms_captured_at"] is not None
    # Sólo se buscaron términos del bloque "más deseadas" (posiciones 11–30).
    searched = [c.url.params["q"] for c in ml_api.calls if c.url.path == "/products/search"]
    assert "producto 1" not in searched and "producto 31" not in searched


def test_overview_shows_most_searched_and_rising(client, ml_api, store_token):
    store_token()
    ml_api.add("/trends/MLA", fifty({1: "ajolote", 11: "notebook"}))
    client.get("/api/v1/mercadolibre/trends")
    r = client.get("/api/v1/mercadolibre/overview").json()
    assert r["general_trends"][0]["keyword"] == "notebook"
    assert r["general_rising"][0]["keyword"] == "ajolote"
    assert r["general_trends_captured_at"] is not None

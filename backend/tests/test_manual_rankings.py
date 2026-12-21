"""Más vendidos cargados a mano: relevamientos, movimientos y "semanas en el top"."""

from fastapi.testclient import TestClient

from app.services.manual_ranking_service import match_key
from tests.test_candidates import H

URL = "/api/v1/manual-rankings"


def survey(client: TestClient, titles, cat="MLA1051", **extra):
    entries = [{"title": t} if isinstance(t, str) else t for t in titles]
    r = client.post(
        URL, json={"category_id": cat, "category_name": "Celulares", "entries": entries}, headers=H
    )
    assert r.status_code == 200, r.text
    return r.json()


def test_match_key_prefers_ml_id_then_title():
    assert match_key("X", "https://articulo.mercadolibre.com.ar/MLA-123456789-algo-_JM") == (
        "MLA123456789"
    )
    assert match_key("X", "https://www.mercadolibre.com.ar/samsung-a15/p/MLA27172672") == (
        "MLA27172672"
    )
    assert match_key("Celular  Samsung Galáxy A15!", None) == "celular samsung galaxy a15"


def test_first_survey_is_all_new(client: TestClient):
    r = survey(client, ["Samsung A15", "Moto G24"])
    latest = r["latest"]
    assert [e["position"] for e in latest["entries"]] == [1, 2]
    assert {e["movement"] for e in latest["entries"]} == {"new"}
    assert latest["previous"] is None and latest["dropped"] == []


def test_movements_against_previous_week(client: TestClient):
    survey(client, ["Samsung A15", "Moto G24", "iPhone 13", "Xiaomi Redmi 13"])
    r = survey(
        client,
        [
            "Moto G24",  # sube de 2 a 1
            "samsung a15",  # baja de 1 a 2 (mismo producto, otro formato)
            "iPhone 13",  # se mantiene en 3
            "Infinix Hot 40",  # nuevo
        ],
    )
    entries = {e["title"]: e for e in r["latest"]["entries"]}
    assert entries["Moto G24"]["movement"] == "up" and entries["Moto G24"]["previous_position"] == 2
    assert entries["samsung a15"]["movement"] == "down"
    assert entries["iPhone 13"]["movement"] == "same"
    assert entries["Infinix Hot 40"]["movement"] == "new"
    assert [d["title"] for d in r["latest"]["dropped"]] == ["Xiaomi Redmi 13"]
    assert entries["Moto G24"]["weeks_in_top"] == 2 and entries["Moto G24"]["weeks_window"] == 2
    assert len(r["history"]) == 2


def test_same_product_with_and_without_link_is_recognized(client: TestClient):
    survey(client, ["Motorola Moto G24", "Samsung A15"])
    link = "https://www.mercadolibre.com.ar/motorola-moto-g24/p/MLA33333333"
    r = survey(client, ["Samsung A15", {"title": "Motorola Moto G24", "url": link}])
    e = {x["title"]: x for x in r["latest"]["entries"]}
    assert e["Motorola Moto G24"]["movement"] == "down"
    assert e["Motorola Moto G24"]["weeks_in_top"] == 2
    assert r["latest"]["dropped"] == []


def test_sold_approx_is_compared_and_duplicates_skipped(client: TestClient):
    survey(client, [{"title": "Moto G24", "sold_approx": 500, "price": 250000}])
    r = survey(client, [{"title": "Moto G24", "sold_approx": 1000}, "Moto G24"])
    e = r["latest"]["entries"]
    assert len(e) == 1  # el repetido no se carga dos veces
    assert e[0]["sold_approx"] == 1000 and e[0]["previous_sold_approx"] == 500


def test_index_shows_latest_per_category_and_delete(client: TestClient):
    survey(client, ["A uno", "A dos"], cat="MLA1")
    survey(client, ["B uno"], cat="MLA2")
    last = survey(client, ["A uno"], cat="MLA1")
    idx = client.get(URL).json()
    assert {(s["category_id"], s["entries"]) for s in idx} == {("MLA1", 1), ("MLA2", 1)}

    sid = last["latest"]["survey"]["id"]
    assert client.delete(f"{URL}/surveys/{sid}", headers=H).status_code == 204
    after = client.get(f"{URL}/MLA1").json()
    assert after["latest"]["survey"]["entries"] == 2  # vuelve a ser el más nuevo el anterior
    assert client.delete(f"{URL}/surveys/{sid}", headers=H).status_code == 404


def test_rejects_bad_input(client: TestClient):
    bad_cat = {"category_id": "x", "category_name": "n", "entries": [{"title": "ab"}]}
    assert client.post(URL, json=bad_cat, headers=H).status_code == 422
    empty = {"category_id": "MLA1", "category_name": "n", "entries": []}
    assert client.post(URL, json=empty, headers=H).status_code == 422
    ok = {"category_id": "MLA1", "category_name": "n", "entries": [{"title": "ab"}]}
    assert client.post(URL, json=ok).status_code in (400, 403)  # sin cabecera anti-CSRF
    assert client.get(f"{URL}/MLA999").json()["latest"] is None

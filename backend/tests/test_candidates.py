"""Candidatos: lista compartida, sin llamadas a Mercado Libre."""

from fastapi.testclient import TestClient

H = {"X-Requested-With": "fetch"}

PRODUCT = {
    "source": "mercadolibre",
    "id": "MLA123",
    "name": "Auriculares Bluetooth X1",
    "pictures": ["https://http2.mlstatic.com/a.jpg"],
    "attributes": [],
}


def _add(client: TestClient, **extra) -> dict:
    body = {"product": PRODUCT, "term": "auriculares", "term_position": 3, **extra}
    r = client.post("/api/v1/candidates", json=body, headers=H)
    assert r.status_code == 200, r.text
    return r.json()


def test_add_list_update_and_remove(client: TestClient) -> None:
    c = _add(client)
    assert c["status"] == "interesa"
    assert c["sale_price"] is None
    assert c["product"]["name"] == "Auriculares Bluetooth X1"

    # Marcarlo de nuevo no lo duplica.
    again = _add(client)
    assert again["id"] == c["id"]
    assert len(client.get("/api/v1/candidates").json()) == 1

    r = client.patch(
        f"/api/v1/candidates/{c['id']}",
        json={"status": "traer", "note": "  buen margen  ", "sale_price": "45999.90"},
        headers=H,
    )
    assert r.status_code == 200
    u = r.json()
    assert (u["status"], u["note"]) == ("traer", "buen margen")
    assert u["sale_price"] == "45999.90"
    assert u["sale_price_source"] == "manual"

    r = client.patch(f"/api/v1/candidates/{c['id']}", json={"clear_sale_price": True}, headers=H)
    assert r.json()["sale_price"] is None

    assert client.delete(f"/api/v1/candidates/{c['id']}", headers=H).status_code == 204
    assert client.get("/api/v1/candidates").json() == []
    assert client.delete(f"/api/v1/candidates/{c['id']}", headers=H).status_code == 404


def test_ml_price_fills_sale_price(client: TestClient) -> None:
    r = client.post(
        "/api/v1/candidates",
        json={"product": {**PRODUCT, "price": "1000", "currency": "ARS"}},
        headers=H,
    )
    assert r.json()["sale_price_source"] == "mercadolibre"


def test_rejects_bad_input(client: TestClient) -> None:
    c = _add(client)
    bad = client.patch(f"/api/v1/candidates/{c['id']}", json={"status": "otro"}, headers=H)
    assert bad.status_code == 422
    neg = client.patch(f"/api/v1/candidates/{c['id']}", json={"sale_price": -1}, headers=H)
    assert neg.status_code == 422
    # Sin el encabezado anti-CSRF no se puede escribir.
    assert client.post("/api/v1/candidates", json={"product": PRODUCT}).status_code in (403, 400)

"""Calculadora de margen: cuentas en ARS con Decimal y API de parámetros/costos."""

from decimal import Decimal as D

from fastapi.testclient import TestClient

from tests.test_candidates import H, _add


def calc(**kw):
    from app.services.margin import compute_margin

    base = dict(
        sale_price=D("100000"),
        supplier_price_usd=D("20"),
        supplier_shipping_usd=D("5"),
        ml_shipping_ars=D("3000"),
        fx_ars_per_usd=D("1000"),
        ml_fee_pct=D("13"),
        ml_fixed_fee_ars=D("1000"),
        import_tax_pct=D("50"),
    )
    return compute_margin(**{**base, **kw})


def test_full_breakdown_by_hand():
    m = calc()
    # (20 + 5) USD × 1000 = 25.000 · impuestos 50 % = 12.500 · comisión 13 % de 100.000 = 13.000
    assert m.complete and m.missing == []
    assert m.supplier_cost == D("25000.00") and m.import_taxes == D("12500.00")
    assert m.ml_fee == D("13000.00") and m.ml_fixed_fee == D("1000.00")
    # costo total = 13.000 + 1.000 + 3.000 + 25.000 + 12.500 = 54.500 → ganancia 45.500
    assert m.total_cost == D("54500.00") and m.profit == D("45500.00")
    assert m.margin_pct == D("45.50")
    assert m.roi_pct == D("121.33")  # 45.500 / 37.500
    # precio mínimo = (25.000 + 12.500 + 1.000 + 3.000) / 0,87 = 47.701,15
    assert m.breakeven_price == D("47701.15")


def test_breakeven_price_gives_zero_profit():
    m = calc()
    again = calc(sale_price=m.breakeven_price)
    assert abs(again.profit) <= D("0.01")


def test_missing_data_is_reported_not_guessed():
    m = calc(sale_price=None, fx_ars_per_usd=None)
    assert not m.complete and m.profit is None
    assert m.missing == ["precio de venta en ML", "dólar"]
    # Sin precio de venta igual se puede saber el costo y el precio mínimo.
    m2 = calc(sale_price=None)
    assert m2.supplier_cost == D("25000.00") and m2.breakeven_price == D("47701.15")


def test_loss_is_negative():
    m = calc(sale_price=D("40000"))
    assert m.profit is not None and m.profit < 0 and m.margin_pct is not None and m.margin_pct < 0


def test_params_and_candidate_costs_via_api(client: TestClient):
    p = client.get("/api/v1/candidates/params").json()
    assert p["fx_ars_per_usd"] is None and D(p["ml_fee_pct"]) == 13

    c = _add(client)
    assert c["margin"]["complete"] is False

    r = client.put("/api/v1/candidates/params", json={"fx_ars_per_usd": 1000}, headers=H)
    assert r.status_code == 200 and D(r.json()["fx_ars_per_usd"]) == 1000

    r = client.patch(
        f"/api/v1/candidates/{c['id']}",
        json={"sale_price": 100000, "supplier_price_usd": 20, "supplier_shipping_usd": 5},
        headers=H,
    )
    m = r.json()["margin"]
    assert m["complete"] is True
    # 100.000 − 13.000 − 0 − 0 − 25.000 − 12.500 = 49.500
    assert D(m["profit"]) == D("49500")

    # Comisión propia del candidato y luego volver al valor general con null.
    r = client.patch(f"/api/v1/candidates/{c['id']}", json={"ml_fee_pct": 15}, headers=H)
    assert D(r.json()["margin"]["ml_fee_pct"]) == 15
    r = client.patch(f"/api/v1/candidates/{c['id']}", json={"ml_fee_pct": None}, headers=H)
    assert D(r.json()["margin"]["ml_fee_pct"]) == 13
    # Un campo no enviado no se toca.
    assert D(r.json()["supplier_price_usd"]) == 20


def test_params_reject_bad_values_and_require_csrf(client: TestClient):
    url = "/api/v1/candidates/params"
    assert client.put(url, json={"ml_fee_pct": -1}, headers=H).status_code == 422
    assert client.put(url, json={"ml_fee_pct": 10}).status_code in (400, 403)

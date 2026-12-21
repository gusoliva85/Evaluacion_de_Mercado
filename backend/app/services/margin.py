"""Cálculo del margen por unidad (todo en ARS, con Decimal).

costo afuera  = (precio proveedor + flete) USD × dólar
impuestos     = costo afuera × % impuestos de importación
comisión ML   = precio de venta × % comisión  (+ costo fijo por venta)
ganancia      = precio de venta − comisión − costo fijo − envío − costo afuera − impuestos
margen %      = ganancia / precio de venta
ROI %         = ganancia / (costo afuera + impuestos)
precio mínimo = (costo afuera + impuestos + costo fijo + envío) / (1 − % comisión)
"""

from decimal import ROUND_HALF_UP, Decimal

from app.schemas.margin import MarginOut

CENT = Decimal("0.01")
HUNDRED = Decimal("100")


def _r(v: Decimal) -> Decimal:
    return v.quantize(CENT, rounding=ROUND_HALF_UP)


def compute_margin(
    *,
    sale_price: Decimal | None,
    supplier_price_usd: Decimal | None,
    supplier_shipping_usd: Decimal | None,
    ml_shipping_ars: Decimal | None,
    fx_ars_per_usd: Decimal | None,
    ml_fee_pct: Decimal,
    ml_fixed_fee_ars: Decimal,
    import_tax_pct: Decimal,
) -> MarginOut:
    missing = []
    if sale_price is None:
        missing.append("precio de venta en ML")
    if supplier_price_usd is None:
        missing.append("precio del proveedor (USD)")
    if fx_ars_per_usd is None:
        missing.append("dólar")
    base = MarginOut(
        complete=False,
        missing=missing,
        sale_price=sale_price,
        ml_fee_pct=ml_fee_pct,
        import_tax_pct=import_tax_pct,
        fx_ars_per_usd=fx_ars_per_usd,
    )
    fee_rate = ml_fee_pct / HUNDRED
    shipping = ml_shipping_ars or Decimal("0")

    if supplier_price_usd is not None and fx_ars_per_usd is not None:
        supplier = (supplier_price_usd + (supplier_shipping_usd or Decimal("0"))) * fx_ars_per_usd
        taxes = supplier * import_tax_pct / HUNDRED
        base.supplier_cost, base.import_taxes = _r(supplier), _r(taxes)
        fixed_costs = supplier + taxes + ml_fixed_fee_ars + shipping
        if fee_rate < 1:
            base.breakeven_price = _r(fixed_costs / (1 - fee_rate))
    if missing:
        return base

    assert sale_price is not None and base.supplier_cost is not None
    fee = sale_price * fee_rate
    invested = (base.supplier_cost or Decimal("0")) + (base.import_taxes or Decimal("0"))
    total = fee + ml_fixed_fee_ars + shipping + invested
    profit = sale_price - total
    base.complete = True
    base.ml_fee, base.ml_fixed_fee, base.ml_shipping = _r(fee), _r(ml_fixed_fee_ars), _r(shipping)
    base.total_cost, base.profit = _r(total), _r(profit)
    if sale_price > 0:
        base.margin_pct = _r(profit / sale_price * HUNDRED)
    if invested > 0:
        base.roi_pct = _r(profit / invested * HUNDRED)
    return base

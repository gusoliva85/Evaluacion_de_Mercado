"""Calculadora de margen: vender en Mercado Libre lo que se compra afuera."""

from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, Field

Pct = Field(default=None, ge=0, le=500)
Money = Field(default=None, ge=0, le=Decimal("999999999999"))


class BusinessParamsOut(BaseModel):
    fx_ars_per_usd: Decimal | None
    ml_fee_pct: Decimal
    ml_fixed_fee_ars: Decimal
    import_tax_pct: Decimal
    updated_by: str
    updated_at: datetime | None


class BusinessParamsIn(BaseModel):
    """Sólo se cambian los campos enviados."""

    fx_ars_per_usd: Decimal | None = Money
    ml_fee_pct: Decimal | None = Pct
    ml_fixed_fee_ars: Decimal | None = Money
    import_tax_pct: Decimal | None = Pct


class MarginOut(BaseModel):
    """Desglose por unidad, en ARS. `complete=False` si falta algún dato (ver `missing`)."""

    complete: bool
    missing: list[str] = []
    sale_price: Decimal | None = None
    ml_fee: Decimal | None = None  # comisión % sobre el precio
    ml_fixed_fee: Decimal | None = None
    ml_shipping: Decimal | None = None
    supplier_cost: Decimal | None = None  # (producto + flete) × dólar
    import_taxes: Decimal | None = None
    total_cost: Decimal | None = None
    profit: Decimal | None = None
    margin_pct: Decimal | None = None  # ganancia / precio de venta
    roi_pct: Decimal | None = None  # ganancia / lo invertido en traerlo
    # Precio mínimo de venta para no perder (ganancia 0), si están los costos.
    breakeven_price: Decimal | None = None
    # Valores efectivamente usados (del candidato o de los parámetros generales).
    ml_fee_pct: Decimal
    import_tax_pct: Decimal
    fx_ars_per_usd: Decimal | None

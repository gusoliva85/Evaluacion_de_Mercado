from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.market import CatalogProduct

CandidateStatus = Literal["interesa", "comparando", "traer", "descartado"]


class CandidateIn(BaseModel):
    """Marcar un producto: se guarda la ficha que ya tiene el frontend (0 llamadas)."""

    product: CatalogProduct
    term: str | None = Field(default=None, max_length=200)
    term_position: int | None = None
    match_warning: str | None = Field(default=None, max_length=300)


class CandidateUpdate(BaseModel):
    status: CandidateStatus | None = None
    note: str | None = Field(default=None, max_length=4000)
    # Precio de venta manual (ARS). null + clear_sale_price=true lo borra.
    sale_price: Decimal | None = Field(default=None, ge=0, le=Decimal("999999999999"))
    clear_sale_price: bool = False


class CandidateOut(BaseModel):
    id: int
    product: CatalogProduct
    term: str | None
    term_position: int | None
    match_warning: str | None
    status: CandidateStatus
    note: str
    sale_price: Decimal | None
    sale_currency: str
    sale_price_source: str | None
    created_by: str
    updated_by: str
    created_at: datetime
    updated_at: datetime

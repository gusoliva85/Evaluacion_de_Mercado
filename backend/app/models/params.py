from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, Integer, Numeric, String
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, utcnow


class BusinessParams(Base):
    """Parámetros del negocio compartidos por los usuarios (una sola fila, id=1).
    Son los valores por defecto de la calculadora de margen; cada candidato puede pisarlos."""

    __tablename__ = "business_params"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    fx_ars_per_usd: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))  # dólar, a mano
    ml_fee_pct: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal("13"))
    ml_fixed_fee_ars: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=Decimal("0"))
    import_tax_pct: Mapped[Decimal] = mapped_column(Numeric(6, 2), default=Decimal("50"))
    updated_by: Mapped[str] = mapped_column(String(80), default="sistema")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

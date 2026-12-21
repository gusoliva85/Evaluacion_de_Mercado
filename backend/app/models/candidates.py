from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, utcnow


class Candidate(Base):
    """Producto marcado para evaluar su importación. Compartido entre los usuarios."""

    __tablename__ = "candidates"
    __table_args__ = (UniqueConstraint("source", "product_id"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source: Mapped[str] = mapped_column(String(40))
    product_id: Mapped[str] = mapped_column(String(40))
    # Ficha del producto al marcarlo (JSON de CatalogProduct): se muestra sin llamar a la API.
    product_json: Mapped[str] = mapped_column(Text)
    term: Mapped[str | None] = mapped_column(String(200))
    term_position: Mapped[int | None] = mapped_column(Integer)
    match_warning: Mapped[str | None] = mapped_column(String(300))
    status: Mapped[str] = mapped_column(String(20), default="interesa", index=True)
    note: Mapped[str] = mapped_column(Text, default="")
    # Precio de venta en Argentina: manual mientras ML no lo informe.
    sale_price: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    sale_currency: Mapped[str] = mapped_column(String(3), default="ARS")
    sale_price_source: Mapped[str | None] = mapped_column(String(20))  # manual | mercadolibre
    # Costos para el margen (a mano hasta tener API del proveedor). USD = del proveedor.
    supplier_price_usd: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    supplier_shipping_usd: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    ml_shipping_ars: Mapped[Decimal | None] = mapped_column(
        Numeric(14, 2)
    )  # envío que paga el vendedor
    # Si están vacíos se usan los de BusinessParams.
    ml_fee_pct: Mapped[Decimal | None] = mapped_column(Numeric(6, 2))
    import_tax_pct: Mapped[Decimal | None] = mapped_column(Numeric(6, 2))
    created_by: Mapped[str] = mapped_column(String(80))
    updated_by: Mapped[str] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow
    )

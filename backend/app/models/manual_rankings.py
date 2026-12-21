from datetime import datetime
from decimal import Decimal

from sqlalchemy import DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, utcnow


class ManualSurvey(Base):
    """Relevamiento a mano del ranking "Más vendidos" de una categoría de ML.

    La API de más vendidos está reservada a integradores certificados; un usuario mira la página
    pública en su navegador y carga acá lo que ve. La app nunca lee esas páginas por su cuenta.
    """

    __tablename__ = "manual_surveys"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source: Mapped[str] = mapped_column(String(40), default="mercadolibre")
    category_id: Mapped[str] = mapped_column(String(32), index=True)
    category_name: Mapped[str] = mapped_column(String(200))
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    created_by: Mapped[str] = mapped_column(String(80))
    entries: Mapped[list["ManualSurveyEntry"]] = relationship(
        back_populates="survey",
        cascade="all, delete-orphan",
        order_by="ManualSurveyEntry.position",
    )


class ManualSurveyEntry(Base):
    __tablename__ = "manual_survey_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    survey_id: Mapped[int] = mapped_column(
        ForeignKey("manual_surveys.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer)
    title: Mapped[str] = mapped_column(String(300))
    url: Mapped[str | None] = mapped_column(Text)
    price: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    currency: Mapped[str] = mapped_column(String(3), default="ARS")
    # Ventas aproximadas que muestra ML ("+1000 vendidos" → 1000). Es un piso, no un número exacto.
    sold_approx: Mapped[int | None] = mapped_column(Integer)
    # Clave para reconocer el mismo producto entre relevamientos (ID de ML o título normalizado).
    match_key: Mapped[str] = mapped_column(String(300), index=True)
    survey: Mapped[ManualSurvey] = relationship(back_populates="entries")

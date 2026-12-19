from datetime import datetime

from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, utcnow


class ApiResponse(Base):
    """Respuesta cruda de una API externa (caché local + registro de lo que trae cada recurso).

    Se guardan también las respuestas 401/403/404 (caché negativa) para no insistir con
    recursos bloqueados.
    """

    __tablename__ = "api_responses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source: Mapped[str] = mapped_column(String(40), index=True)
    cache_key: Mapped[str] = mapped_column(String(600), unique=True, index=True)
    path: Mapped[str] = mapped_column(String(300), index=True)
    params: Mapped[str] = mapped_column(Text, default="{}")  # JSON
    status_code: Mapped[int] = mapped_column(Integer)
    body: Mapped[str] = mapped_column(Text)  # JSON
    fetched_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, index=True
    )

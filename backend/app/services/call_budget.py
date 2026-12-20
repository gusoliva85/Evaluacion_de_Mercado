"""Tope diario de llamadas reales a los marketplaces (protege la cuota de Mercado Libre).

Se cuenta en la base, así que el tope es uno solo para toda la plataforma aunque haya varias
instancias del backend (Vercel) o varias pestañas abiertas.
"""

from sqlalchemy.orm import Session

from app.core.errors import CallBudgetExceededError
from app.db.base import utcnow
from app.repositories.access_repo import CallUsageRepository
from app.schemas.access import CallUsageOut


class DailyCallBudget:
    """Implementa `connectors.base.CallBudget`."""

    def __init__(self, db: Session, limit: int) -> None:
        self.repo = CallUsageRepository(db)
        self.limit = limit

    def consume(self, source: str) -> None:
        if self.limit <= 0:
            return
        # Primero se suma (atómico) y después se compara: dos pedidos simultáneos no pueden
        # pasarse del tope.
        used = self.repo.increment(source, utcnow().date())
        if used > self.limit:
            raise CallBudgetExceededError(
                f"Se alcanzó el tope diario de {self.limit} llamadas a Mercado Libre. "
                "Lo ya descargado se sigue viendo; mañana (UTC) se renueva el cupo.",
                {"limit": self.limit},
            )

    def usage(self, source: str) -> CallUsageOut:
        day = utcnow().date()
        used = (
            min(self.repo.used(source, day), self.limit)
            if self.limit
            else self.repo.used(source, day)
        )
        return CallUsageOut(source=source, day=day, used=used, limit=self.limit)

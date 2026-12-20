from datetime import date, timedelta

from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.base import utcnow
from app.models import ApiCallUsage, LoginAttempt


class LoginAttemptRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def recent_failures(
        self, *, username: str | None = None, ip: str | None = None, window: timedelta
    ) -> int:
        q = (
            select(func.count())
            .select_from(LoginAttempt)
            .where(LoginAttempt.success.is_(False), LoginAttempt.created_at >= utcnow() - window)
        )
        if username is not None:
            q = q.where(LoginAttempt.username == username)
        if ip is not None:
            q = q.where(LoginAttempt.ip == ip)
        return self.db.scalar(q) or 0

    def add(self, username: str, ip: str | None, success: bool) -> None:
        self.db.add(LoginAttempt(username=username[:80], ip=(ip or "")[:64], success=success))
        # Se guarda aunque el request termine en error (el fallo es justamente un error).
        self.db.commit()


class CallUsageRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def used(self, source: str, day: date) -> int:
        return (
            self.db.scalar(
                select(ApiCallUsage.count).where(
                    ApiCallUsage.source == source, ApiCallUsage.day == day
                )
            )
            or 0
        )

    def increment(self, source: str, day: date) -> int:
        """Suma 1 de forma atómica (UPDATE … SET count = count + 1) y devuelve el total."""
        stmt = (
            update(ApiCallUsage)
            .where(ApiCallUsage.source == source, ApiCallUsage.day == day)
            .values(count=ApiCallUsage.count + 1)
        )
        if self.db.execute(stmt).rowcount == 0:
            try:
                with self.db.begin_nested():
                    self.db.add(ApiCallUsage(source=source, day=day, count=1))
            except IntegrityError:  # otra instancia la creó en el medio
                self.db.execute(stmt)
        self.db.commit()  # el cupo usado queda registrado aunque el request falle después
        return self.used(source, day)

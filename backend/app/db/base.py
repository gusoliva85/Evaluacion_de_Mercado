from datetime import UTC, datetime

from sqlalchemy.orm import DeclarativeBase


def utcnow() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


def as_utc(dt: datetime) -> datetime:
    """SQLite devuelve datetimes naive; los tratamos como UTC."""
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)

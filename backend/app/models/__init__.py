"""Modelos ORM. Importar todos acá para que Alembic los detecte en `Base.metadata`."""

from app.models.access import ApiCallUsage, LoginAttempt
from app.models.auth import OAuthPendingAuthorization, OAuthToken
from app.models.cache import ApiResponse
from app.models.candidates import Candidate
from app.models.catalog import Category
from app.models.snapshots import (
    PriceSnapshot,
    RankingEntry,
    RankingSnapshot,
    TrendEntry,
    TrendSnapshot,
)

__all__ = [
    "ApiCallUsage",
    "LoginAttempt",
    "ApiResponse",
    "Candidate",
    "Category",
    "OAuthPendingAuthorization",
    "OAuthToken",
    "PriceSnapshot",
    "RankingEntry",
    "RankingSnapshot",
    "TrendEntry",
    "TrendSnapshot",
]

import json
from datetime import UTC
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.connectors.base import CachedResponse
from app.db.base import as_utc, utcnow
from app.models import ApiResponse


class ApiCacheRepository:
    """Implementa `connectors.base.ResponseCache` sobre la tabla api_responses."""

    def __init__(self, db: Session) -> None:
        self.db = db

    def get(self, source: str, key: str) -> CachedResponse | None:
        row = self.db.scalar(
            select(ApiResponse).where(ApiResponse.source == source, ApiResponse.cache_key == key)
        )
        if row is None:
            return None
        return CachedResponse(row.status_code, json.loads(row.body), as_utc(row.fetched_at))

    def put(
        self,
        source: str,
        key: str,
        path: str,
        params: dict,
        status_code: int,
        body: Any,
        fetched_at=None,
    ) -> None:
        row = self.db.scalar(
            select(ApiResponse).where(ApiResponse.source == source, ApiResponse.cache_key == key)
        ) or ApiResponse(source=source, cache_key=key)
        row.path = path
        row.params = json.dumps(params, ensure_ascii=False, sort_keys=True)
        row.status_code = status_code
        row.body = json.dumps(body, ensure_ascii=False)
        row.fetched_at = fetched_at.astimezone(UTC) if fetched_at else utcnow()
        self.db.add(row)
        # Commit inmediato: la respuesta debe quedar guardada aunque el request termine en
        # error (p. ej. un 403 que se guarda como caché negativa).
        self.db.commit()

    def list(self, source: str | None, path_contains: str | None, limit: int) -> list[ApiResponse]:
        stmt = select(ApiResponse).order_by(ApiResponse.fetched_at.desc()).limit(limit)
        if source:
            stmt = stmt.where(ApiResponse.source == source)
        if path_contains:
            stmt = stmt.where(ApiResponse.path.contains(path_contains))
        return list(self.db.scalars(stmt))

    def get_by_id(self, response_id: int) -> ApiResponse | None:
        return self.db.get(ApiResponse, response_id)

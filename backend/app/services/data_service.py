"""Explorador de datos crudos: lo que devolvió cada recurso externo, tal cual."""

import json

from sqlalchemy.orm import Session

from app.core.errors import UpstreamNotFoundError
from app.repositories.api_cache_repo import ApiCacheRepository
from app.schemas.market import RawResponseOut, RawResponseSummary


class DataService:
    def __init__(self, db: Session) -> None:
        self.repo = ApiCacheRepository(db)

    def list_responses(
        self, source: str | None, path_contains: str | None, limit: int
    ) -> list[RawResponseSummary]:
        return [
            RawResponseSummary(
                id=r.id,
                source=r.source,
                path=r.path,
                params=json.loads(r.params),
                status_code=r.status_code,
                fetched_at=r.fetched_at,
                size_bytes=len(r.body.encode()),
            )
            for r in self.repo.list(source, path_contains, limit)
        ]

    def get_response(self, response_id: int) -> RawResponseOut:
        r = self.repo.get_by_id(response_id)
        if r is None:
            raise UpstreamNotFoundError("No existe esa respuesta guardada.")
        return RawResponseOut(
            id=r.id,
            source=r.source,
            path=r.path,
            params=json.loads(r.params),
            status_code=r.status_code,
            fetched_at=r.fetched_at,
            size_bytes=len(r.body.encode()),
            body=json.loads(r.body),
        )

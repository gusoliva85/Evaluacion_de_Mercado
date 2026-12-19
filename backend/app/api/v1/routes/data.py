from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import DataServiceDep
from app.schemas.market import RawResponseOut, RawResponseSummary

router = APIRouter(prefix="/data", tags=["datos crudos"])


@router.get("/responses", response_model=list[RawResponseSummary])
def responses(
    svc: DataServiceDep,
    source: str | None = None,
    path: Annotated[str | None, Query(max_length=120)] = None,
    limit: Annotated[int, Query(ge=1, le=500)] = 200,
) -> list[RawResponseSummary]:
    """Respuestas guardadas de APIs externas (sin el cuerpo). No llama a ninguna API."""
    return svc.list_responses(source, path, limit)


@router.get("/responses/{response_id}", response_model=RawResponseOut)
def response(response_id: int, svc: DataServiceDep) -> RawResponseOut:
    return svc.get_response(response_id)

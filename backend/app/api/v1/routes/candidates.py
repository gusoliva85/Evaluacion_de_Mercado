from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.api.security import check_csrf_header
from app.db.session import get_db
from app.schemas.candidates import CandidateIn, CandidateOut, CandidateUpdate
from app.schemas.margin import BusinessParamsIn, BusinessParamsOut
from app.services.candidate_service import CandidateService

router = APIRouter(prefix="/candidates", tags=["candidatos"])


def get_candidate_service(db: Annotated[Session, Depends(get_db)]) -> CandidateService:
    return CandidateService(db)


SvcDep = Annotated[CandidateService, Depends(get_candidate_service)]


def _user(request: Request) -> str:
    # require_session deja el usuario; en desarrollo sin login queda "local".
    return getattr(request.state, "user", None) or "local"


@router.get("", response_model=list[CandidateOut])
def list_candidates(svc: SvcDep) -> list[CandidateOut]:
    """Candidatos de todos los usuarios (no llama a ninguna API)."""
    return svc.list()


@router.get("/params", response_model=BusinessParamsOut)
def get_params(svc: SvcDep) -> BusinessParamsOut:
    """Dólar, comisión de ML e impuestos por defecto de la calculadora de margen."""
    return svc.get_params()


@router.put("/params", response_model=BusinessParamsOut, dependencies=[Depends(check_csrf_header)])
def update_params(data: BusinessParamsIn, request: Request, svc: SvcDep) -> BusinessParamsOut:
    return svc.update_params(data, _user(request))


@router.post("", response_model=CandidateOut, dependencies=[Depends(check_csrf_header)])
def add_candidate(data: CandidateIn, request: Request, svc: SvcDep) -> CandidateOut:
    return svc.add(data, _user(request))


@router.patch(
    "/{candidate_id}", response_model=CandidateOut, dependencies=[Depends(check_csrf_header)]
)
def update_candidate(
    candidate_id: int, data: CandidateUpdate, request: Request, svc: SvcDep
) -> CandidateOut:
    return svc.update(candidate_id, data, _user(request))


@router.delete("/{candidate_id}", status_code=204, dependencies=[Depends(check_csrf_header)])
def remove_candidate(candidate_id: int, svc: SvcDep) -> Response:
    svc.remove(candidate_id)
    return Response(status_code=204)

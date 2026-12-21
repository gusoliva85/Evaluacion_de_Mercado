from typing import Annotated

from fastapi import APIRouter, Depends, Path, Request, Response
from sqlalchemy.orm import Session

from app.api.security import check_csrf_header
from app.db.session import get_db
from app.schemas.manual_rankings import CategoryRankings, SurveyIn, SurveySummary
from app.services.manual_ranking_service import ManualRankingService

router = APIRouter(prefix="/manual-rankings", tags=["más vendidos a mano"])


def get_service(db: Annotated[Session, Depends(get_db)]) -> ManualRankingService:
    return ManualRankingService(db)


SvcDep = Annotated[ManualRankingService, Depends(get_service)]
CategoryId = Annotated[str, Path(pattern=r"^[A-Z]{3}\d+$")]


def _user(request: Request) -> str:
    return getattr(request.state, "user", None) or "local"


@router.get("", response_model=list[SurveySummary])
def latest_per_category(svc: SvcDep) -> list[SurveySummary]:
    """Último relevamiento de cada categoría (0 llamadas a ML)."""
    return svc.latest_per_category()


@router.get("/{category_id}", response_model=CategoryRankings)
def category(category_id: CategoryId, svc: SvcDep) -> CategoryRankings:
    """Último relevamiento con movimientos contra el anterior, más el historial."""
    return svc.category(category_id)


@router.post("", response_model=CategoryRankings, dependencies=[Depends(check_csrf_header)])
def add(data: SurveyIn, request: Request, svc: SvcDep) -> CategoryRankings:
    """Guarda un relevamiento: lo que un usuario vio en la página pública de más vendidos."""
    return svc.add(data, _user(request))


@router.delete("/surveys/{survey_id}", status_code=204, dependencies=[Depends(check_csrf_header)])
def remove(survey_id: int, svc: SvcDep) -> Response:
    svc.remove(survey_id)
    return Response(status_code=204)

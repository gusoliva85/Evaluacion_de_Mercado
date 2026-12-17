from typing import Annotated, Literal

from fastapi import APIRouter, Query

from app.api.deps import MarketServiceDep
from app.schemas.market import (
    BestSellersOut,
    CategoryDetailOut,
    CategoryOut,
    Listing,
    SearchOut,
    SnapshotSummary,
    TrendsOut,
)

router = APIRouter(prefix="/mercadolibre", tags=["mercado libre"])

CategoryId = Annotated[str, Query(pattern=r"^[A-Z]{3}\d+$", examples=["MLA1055"])]


@router.get("/categories", response_model=list[CategoryOut])
def categories(svc: MarketServiceDep, refresh: bool = False) -> list[CategoryOut]:
    return svc.categories(refresh=refresh)


@router.get("/categories/{category_id}", response_model=CategoryDetailOut)
def category(category_id: str, svc: MarketServiceDep) -> CategoryDetailOut:
    return svc.category(category_id)


@router.get("/best-sellers", response_model=BestSellersOut)
def best_sellers(
    category_id: CategoryId, svc: MarketServiceDep, refresh: bool = False
) -> BestSellersOut:
    """Top 20 más vendidos de la categoría, enriquecido y guardado como snapshot.
    Sin `refresh`, reutiliza la última captura si es reciente (no llama a ML)."""
    return svc.best_sellers(category_id, refresh=refresh)


@router.get("/trends", response_model=TrendsOut)
def trends(
    svc: MarketServiceDep,
    category_id: Annotated[str | None, Query(pattern=r"^[A-Z]{3}\d+$")] = None,
    refresh: bool = False,
) -> TrendsOut:
    """Términos más buscados / en crecimiento (general o por categoría)."""
    return svc.trends(category_id, refresh=refresh)


@router.get("/search", response_model=SearchOut)
def search(
    svc: MarketServiceDep,
    q: Annotated[str | None, Query(min_length=2, max_length=120)] = None,
    category_id: Annotated[str | None, Query(pattern=r"^[A-Z]{3}\d+$")] = None,
    sort: str | None = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 50,
    offset: Annotated[int, Query(ge=0, le=950)] = 0,
) -> SearchOut:
    return svc.search(q, category_id, sort, limit, offset)


@router.get("/listings/{entity_id}", response_model=Listing)
def listing(
    entity_id: str, svc: MarketServiceDep, entity_type: Literal["ITEM", "PRODUCT"] = "ITEM"
) -> Listing:
    return svc.listing(entity_id, entity_type)


@router.get("/snapshots", response_model=list[SnapshotSummary])
def snapshots(
    svc: MarketServiceDep,
    category_id: str | None = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
) -> list[SnapshotSummary]:
    return svc.snapshots_list(category_id, limit)

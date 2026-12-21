from typing import Annotated, Literal

from fastapi import APIRouter, Query

from app.api.deps import CallBudgetDep, DemandServiceDep, MarketServiceDep
from app.connectors.mercadolibre.constants import SOURCE
from app.schemas.access import CallUsageOut
from app.schemas.market import (
    BestSellersOut,
    CatalogProduct,
    CatalogSearchOut,
    CategoryDetailOut,
    CategoryOut,
    DemandOut,
    Listing,
    OverviewOut,
    RubroSummary,
    SearchOut,
    SnapshotSummary,
    TrendHistoryOut,
    TrendsOut,
)

router = APIRouter(prefix="/mercadolibre", tags=["mercado libre"])

CategoryId = Annotated[str, Query(pattern=r"^[A-Z]{3}\d+$", examples=["MLA1055"])]


@router.get("/categories", response_model=list[CategoryOut])
def categories(svc: MarketServiceDep, refresh: bool = False) -> list[CategoryOut]:
    return svc.categories(refresh=refresh)


@router.get("/categories/{category_id}", response_model=CategoryDetailOut)
def category(category_id: str, svc: MarketServiceDep, refresh: bool = False) -> CategoryDetailOut:
    return svc.category(category_id, refresh=refresh)


@router.get("/usage", response_model=CallUsageOut)
def usage(budget: CallBudgetDep) -> CallUsageOut:
    """Llamadas reales a ML usadas hoy (UTC) y el tope diario. No llama a ML."""
    return budget.usage(SOURCE)


@router.get("/demand", response_model=DemandOut)
def demand(
    svc: DemandServiceDep,
    category_id: Annotated[str | None, Query(pattern=r"^[A-Z]{3}\d+$")] = None,
    fetch: bool = False,
    refresh: bool = False,
) -> DemandOut:
    """Productos más pedidos (por búsquedas). Por defecto, sólo lo guardado aunque sea viejo
    (0 llamadas), con cuánto costaría completar o actualizar.
    `fetch=true`: baja lo que falte (top 20 general / top 8 por categoría, ≈2 llamadas por
    término: tipo de producto + búsqueda). `refresh=true`: vuelve a pedir las búsquedas de la
    semana y sus productos."""
    return svc.top_products(category_id, fetch=fetch, refresh=refresh)


@router.get("/overview", response_model=OverviewOut)
def overview(svc: MarketServiceDep) -> OverviewOut:
    """Portada: más vendidos y más buscados por rubro. SÓLO datos ya descargados (0 llamadas)."""
    return svc.overview()


@router.post("/rubros/{category_id}/download", response_model=RubroSummary)
def download_rubro(category_id: str, svc: MarketServiceDep) -> RubroSummary:
    """Descarga lo que falte de un rubro (máx. ~3-4 llamadas; lo guardado no se repide)."""
    return svc.download_rubro(category_id)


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
    saved: bool = False,
) -> TrendsOut:
    """Términos más buscados / en crecimiento (general o por categoría). `saved=true`: sólo la
    última captura guardada (0 llamadas; 409 `not_cached` si no hay)."""
    return svc.trends(category_id, refresh=refresh, saved_only=saved)


@router.get("/trends/history", response_model=TrendHistoryOut)
def trends_history(
    svc: MarketServiceDep,
    category_id: Annotated[str | None, Query(pattern=r"^[A-Z]{3}\d+$")] = None,
) -> TrendHistoryOut:
    """Tendencias semana a semana (entra, sube, baja, cambia de bloque) con lo guardado."""
    return svc.trends_history(category_id)


@router.get("/search", response_model=SearchOut)
def search(
    svc: MarketServiceDep,
    q: Annotated[str | None, Query(min_length=2, max_length=120)] = None,
    category_id: Annotated[str | None, Query(pattern=r"^[A-Z]{3}\d+$")] = None,
    sort: str | None = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 50,
    offset: Annotated[int, Query(ge=0, le=950)] = 0,
    refresh: bool = False,
) -> SearchOut:
    return svc.search(q, category_id, sort, limit, offset, refresh=refresh)


@router.get("/catalog/search", response_model=CatalogSearchOut)
def catalog_search(
    svc: MarketServiceDep,
    q: Annotated[str | None, Query(min_length=2, max_length=120)] = None,
    category_id: Annotated[str | None, Query(pattern=r"^[A-Z]{3}\d+$")] = None,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0, le=950)] = 0,
    refresh: bool = False,
) -> CatalogSearchOut:
    """Productos del catálogo de ML (fichas de modelo con atributos y fotos)."""
    return svc.catalog_search(q, category_id, limit, offset, refresh=refresh)


@router.get("/catalog/products/{product_id}", response_model=CatalogProduct)
def catalog_product(
    product_id: str, svc: MarketServiceDep, refresh: bool = False
) -> CatalogProduct:
    return svc.catalog_product(product_id, refresh=refresh)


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

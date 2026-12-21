"""DTOs de dominio, independientes del marketplace. Todo conector traduce la respuesta de su
API a estos tipos; servicios, API y frontend sólo conocen estos tipos."""

from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, computed_field


class CategoryOut(BaseModel):
    id: str
    name: str
    parent_id: str | None = None
    total_items: int | None = None  # publicaciones activas en la categoría


class CategoryDetailOut(CategoryOut):
    path: list[CategoryOut] = []
    children: list[CategoryOut] = []
    picture: str | None = None
    permalink: str | None = None


class CatalogAttribute(BaseModel):
    id: str
    name: str
    value: str | None = None


class CatalogProduct(BaseModel):
    """Producto del catálogo de ML (ficha unificada de un modelo, no una publicación)."""

    source: str
    id: str
    name: str
    family_name: str | None = None
    domain_id: str | None = None
    status: str | None = None
    brand: str | None = None
    model: str | None = None
    permalink: str | None = None
    pictures: list[str] = []
    attributes: list[CatalogAttribute] = []
    main_features: list[str] = []
    short_description: str | None = None
    parent_id: str | None = None
    date_created: str | None = None
    price: Decimal | None = None  # ganador de la compra, si ML lo informa
    currency: str | None = None


class DomainPrediction(BaseModel):
    """Qué tipo de producto es una búsqueda, según el predictor de ML (domain_discovery)."""

    domain_id: str
    domain_name: str | None = None
    category_id: str | None = None
    category_name: str | None = None


class CatalogSearchOut(BaseModel):
    query: str | None
    category_id: str | None
    total: int | None
    offset: int
    limit: int
    results: list[CatalogProduct]


class RawResponseSummary(BaseModel):
    id: int
    source: str
    path: str
    params: dict
    status_code: int
    fetched_at: datetime
    size_bytes: int


class RawResponseOut(RawResponseSummary):
    body: object


class Listing(BaseModel):
    """Una publicación o un producto de catálogo, normalizado."""

    source: str
    entity_type: str  # ITEM | PRODUCT
    id: str
    title: str | None = None
    price: Decimal | None = None
    currency: str | None = None
    permalink: str | None = None
    thumbnail: str | None = None
    condition: str | None = None
    category_id: str | None = None
    seller_id: str | None = None
    free_shipping: bool | None = None
    sold_quantity: int | None = None  # dato parcial; NO es venta total del mercado


class HighlightEntry(BaseModel):
    position: int
    entity_type: str
    entity_id: str
    listing: Listing | None = None


class BestSellersOut(BaseModel):
    source: str
    site_id: str
    category_id: str
    captured_at: datetime
    snapshot_id: int | None = None
    from_cache: bool = False
    entries: list[HighlightEntry]


# /trends devuelve 50 términos en tres bloques fijos (documentación oficial de ML):
#   1–10 "mayor crecimiento" · 11–30 "más deseadas" (mayor volumen de búsqueda) ·
#   31–50 "más populares" (búsquedas que crecieron contra dos semanas antes).
TrendGroup = Literal["growth", "desired", "popular"]
TREND_GROWTH_LAST = 10
TREND_DESIRED_LAST = 30


def trend_group(position: int) -> TrendGroup:
    if position <= TREND_GROWTH_LAST:
        return "growth"
    return "desired" if position <= TREND_DESIRED_LAST else "popular"


class TrendKeyword(BaseModel):
    position: int  # posición en la lista cruda de ML (1–50)
    keyword: str
    url: str | None = None
    # Puesto dentro de su bloque, ya descartados los términos que no son productos (0 = sin curar).
    group_rank: int = 0

    @computed_field
    @property
    def group(self) -> TrendGroup:
        return trend_group(self.position)


class DiscardedTrend(BaseModel):
    position: int
    keyword: str
    reason: str


class TrendsOut(BaseModel):
    source: str
    site_id: str
    category_id: str | None
    captured_at: datetime
    snapshot_id: int | None = None
    from_cache: bool = False
    keywords: list[TrendKeyword]  # curados: sin búsquedas que no son productos
    discarded: list[DiscardedTrend] = []


class TrendMovement(BaseModel):
    """Un término de la captura actual comparado con la de ~una semana antes."""

    keyword: str
    position: int
    group: TrendGroup
    group_rank: int
    # first = no hay captura anterior · new = no estaba · block = cambió de bloque ·
    # up / down / same = dentro del mismo bloque
    movement: Literal["first", "new", "block", "up", "down", "same"]
    previous_group: TrendGroup | None = None
    previous_rank: int | None = None
    weeks_in_list: int  # en cuántas de las últimas capturas semanales aparece
    weeks_window: int
    rising_streak: int  # semanas seguidas en "en alza"
    opportunity: bool  # pasó de en alza a más buscado, o 2+ semanas seguidas en alza


class TrendLeft(BaseModel):
    keyword: str
    group: TrendGroup
    group_rank: int


class TrendHistoryOut(BaseModel):
    category_id: str | None
    weeks: list[datetime]  # capturas usadas, de la más nueva a la más vieja (≥ 6 días entre sí)
    terms: list[TrendMovement]
    left: list[TrendLeft]  # estaban entre las más buscadas y ya no aparecen


class PriceStats(BaseModel):
    count: int
    currency: str | None
    min: Decimal | None = None
    max: Decimal | None = None
    mean: Decimal | None = None
    median: Decimal | None = None
    p25: Decimal | None = None
    p75: Decimal | None = None


class SearchOut(BaseModel):
    source: str
    query: str | None
    category_id: str | None
    mode: (
        str  # listings | catalog (fallback cuando la búsqueda de publicaciones no está habilitada)
    )
    total: int | None
    offset: int
    limit: int
    results: list[Listing]
    price_stats: PriceStats
    available_sorts: list[dict] = []
    notice: str | None = None


class SnapshotSummary(BaseModel):
    id: int
    kind: str  # ranking | trends
    category_id: str | None
    captured_at: datetime
    entries: int


class RubroSummary(BaseModel):
    """Resumen de un rubro (categoría raíz) armado SÓLO con datos ya descargados."""

    id: str
    name: str
    total_items: int | None = None
    # available = hay datos · blocked = ML no lo habilita · pending = todavía no descargado
    best_sellers_status: str
    best_sellers_top: list[HighlightEntry] = []
    best_sellers_captured_at: datetime | None = None
    trends_status: str
    trends_top: list[TrendKeyword] = []  # bloque "más deseadas" (lo más buscado)
    trends_rising: list[TrendKeyword] = []  # bloque "mayor crecimiento"
    trends_captured_at: datetime | None = None


class OverviewOut(BaseModel):
    general_trends_status: str
    general_trends: list[TrendKeyword] = []
    general_rising: list[TrendKeyword] = []
    general_trends_captured_at: datetime | None = None
    rubros: list[RubroSummary]


class DemandProduct(BaseModel):
    """Producto del catálogo asociado a un término muy buscado (demanda por búsquedas)."""

    product: CatalogProduct
    term: str
    term_position: int  # puesto del término dentro de su bloque (ver term_group)
    term_group: TrendGroup = "desired"
    rank_in_term: int  # orden del producto dentro de la búsqueda de ese término
    # Tipo de producto en el que se buscó (predictor de dominios de ML), p. ej. "Notebooks".
    term_domain: str | None = None
    audience: str  # Hombre | Mujer | Niños | Bebés | Unisex | General
    # Motivo si el producto quizá no es lo que se buscaba (heurística, ver match_quality).
    match_warning: str | None = None


class GenericTerm(BaseModel):
    """Búsqueda que nombra un tipo de producto sin decir cuál ("celulares"): se muestra como
    acceso a su categoría, no con productos elegidos al azar por el buscador."""

    keyword: str
    term_position: int
    term_group: TrendGroup = "desired"
    domain_name: str | None = None
    category_id: str | None = None
    category_name: str | None = None


class DemandOut(BaseModel):
    category_id: str | None
    category_name: str | None
    # available = todos los términos tienen productos · partial = faltan algunos ·
    # pending = no hay nada descargado · blocked = ML no habilita las tendencias
    status: str
    source: str  # "searches" (búsquedas→catálogo) | "best_sellers" (cuando ML lo habilite)
    terms_total: int
    terms_ready: int
    # Búsquedas de la categoría cuyo tipo de producto es de otro rubro (se omiten).
    terms_outside: list[str] = []
    # Cuánto costaría (aprox., en llamadas a ML) completar lo que falta o actualizar todo.
    calls_to_complete: int = 0
    calls_to_refresh: int = 0
    generic_terms: list[GenericTerm] = []
    terms_captured_at: datetime | None = None  # cuándo se bajaron los términos de ML
    products: list[DemandProduct]
    calls_made: int = 0

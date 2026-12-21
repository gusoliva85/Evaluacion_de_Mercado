"""Lo más pedido a nivel PRODUCTO.

Mientras ML no habilite el ranking de más vendidos (/highlights), la demanda se aproxima así:
términos más buscados (/trends, bloque "más deseadas": el de mayor volumen de búsqueda, ya
curado) → productos de catálogo de cada término (/products/search).
Es una señal de BÚSQUEDAS, no de ventas, y la API la expone así (`source="searches"`). El orden
de los productos dentro de un término es la relevancia del buscador de ML, no sus ventas.
"""

import logging
import time
from contextlib import nullcontext

from sqlalchemy.orm import Session

from app.connectors.mercadolibre.connector import MercadoLibreConnector
from app.core.errors import (
    AppError,
    CallBudgetExceededError,
    NotCachedError,
    UpstreamPermissionError,
    UpstreamRateLimitError,
)
from app.repositories.catalog_repo import CategoryRepository
from app.schemas.market import DemandOut, DemandProduct
from app.services.audience import audience_of
from app.services.match_quality import match_warning
from app.services.trend_curation import curate, most_searched

log = logging.getLogger(__name__)

TERMS_GENERAL = 20  # decisión del usuario (2026-12-19): volumen "medio" = el bloque entero
TERMS_RUBRO = 5
PRODUCTS_PER_TERM = 3
# Misma búsqueda que la pantalla Catálogo (limit 20, offset 0): comparten caché.
SEARCH_LIMIT = 20
PAUSE_BETWEEN_CALLS = 0.5


class DemandService:
    def __init__(self, db: Session, ml: MercadoLibreConnector, sleep=time.sleep) -> None:
        self.ml = ml
        self.categories = CategoryRepository(db)
        self._sleep = sleep

    def top_products(self, category_id: str | None, fetch: bool) -> DemandOut:
        """fetch=False → sólo datos guardados (0 llamadas). fetch=True → baja lo que falte."""
        name = self.categories.names([category_id]).get(category_id) if category_id else None
        limit = TERMS_RUBRO if category_id else TERMS_GENERAL
        calls_before = self.ml.calls_made
        mode = nullcontext() if fetch else self.ml.cached_only()

        captured_at = None

        def out(status: str, terms_ready: int, products: list[DemandProduct], total: int):
            return DemandOut(
                category_id=category_id,
                category_name=name,
                status=status,
                source="searches",
                terms_total=total,
                terms_ready=terms_ready,
                terms_captured_at=captured_at,
                products=products,
                calls_made=self.ml.calls_made - calls_before,
            )

        with mode:
            try:
                raw, captured_at = self.ml.trends_dated(category_id)
                terms = most_searched(curate(raw)[0], limit)
            except UpstreamPermissionError:
                return out("blocked", 0, [], limit)
            except NotCachedError:
                return out("pending", 0, [], limit)

        products: list[DemandProduct] = []
        seen: set[str] = set()
        ready = 0
        for term in terms:
            calls = self.ml.calls_made
            with nullcontext() if fetch else self.ml.cached_only():
                try:
                    found, _ = self.ml.catalog_products(term.keyword, category_id, SEARCH_LIMIT, 0)
                except NotCachedError:
                    continue
                except (CallBudgetExceededError, UpstreamRateLimitError):
                    raise  # cortar el lote: lo ya bajado queda guardado en la caché
                except AppError as exc:
                    log.info("Término '%s' sin productos: %s", term.keyword, exc.code)
                    continue
            ready += 1
            for i, p in enumerate(found[:PRODUCTS_PER_TERM], start=1):
                if p.id in seen:
                    continue
                seen.add(p.id)
                products.append(
                    DemandProduct(
                        product=p,
                        term=term.keyword,
                        term_position=term.group_rank,
                        term_group=term.group,
                        rank_in_term=i,
                        audience=audience_of(p),
                        match_warning=match_warning(term.keyword, p),
                    )
                )
            if self.ml.calls_made > calls:  # sólo se espera si de verdad se llamó a ML
                self._sleep(PAUSE_BETWEEN_CALLS)

        status = "available" if ready == len(terms) else ("partial" if ready else "pending")
        return out(status, ready, products, len(terms))

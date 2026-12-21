"""Lo más pedido a nivel PRODUCTO.

Mientras ML no habilite el ranking de más vendidos (/highlights), la demanda se aproxima así:
términos más buscados (/trends, bloque "más deseadas": el de mayor volumen de búsqueda, ya
curado) → productos de catálogo de cada término (/products/search).
Cada término se busca dentro de su tipo de producto (dominio predicho por ML, ver domain_match):
sin eso, "notebook" traía libros y "celulares" fundas.
Es una señal de BÚSQUEDAS, no de ventas, y la API la expone así (`source="searches"`). El orden
de los productos dentro de un término es la relevancia del buscador de ML, no sus ventas.
"""

import logging
import time

from sqlalchemy.orm import Session

from app.connectors.mercadolibre.connector import MercadoLibreConnector
from app.connectors.mercadolibre.constants import SOURCE
from app.core.errors import (
    AppError,
    CallBudgetExceededError,
    NotCachedError,
    UpstreamPermissionError,
    UpstreamRateLimitError,
)
from app.repositories.catalog_repo import CategoryRepository
from app.repositories.snapshot_repo import SnapshotRepository
from app.schemas.market import (
    CatalogProduct,
    DemandOut,
    DemandProduct,
    DomainPrediction,
    GenericTerm,
)
from app.services.audience import audience_of
from app.services.domain_match import is_generic, prefer_predicted, resolve_domains
from app.services.match_quality import match_warning
from app.services.trend_curation import curate, most_searched

log = logging.getLogger(__name__)

TERMS_GENERAL = 20  # decisión del usuario (2026-12-19): volumen "medio" = el bloque entero
TERMS_RUBRO = 8
PRODUCTS_PER_TERM = 3
CATEGORY_LOOKUPS = 2
# Misma búsqueda que la pantalla Catálogo (limit 20, offset 0): comparten caché.
SEARCH_LIMIT = 20
PAUSE_BETWEEN_CALLS = 0.5


class DemandService:
    def __init__(self, db: Session, ml: MercadoLibreConnector, sleep=time.sleep) -> None:
        self.ml = ml
        self.categories = CategoryRepository(db)
        self.snapshots = SnapshotRepository(db)
        self._sleep = sleep
        self._last_calls = 0

    def top_products(
        self, category_id: str | None, fetch: bool = False, refresh: bool = False
    ) -> DemandOut:
        """Tres modos (la pantalla pregunta antes de gastar):
        - guardado (por defecto): sólo lo que ya está, aunque sea viejo → 0 llamadas. Informa
          cuántas llamadas costaría completar (`calls_to_complete`) o actualizar
          (`calls_to_refresh`).
        - fetch: completa lo que falta; lo guardado se reutiliza aunque esté vencido.
        - refresh: vuelve a pedir las búsquedas de la semana y sus productos (el tipo de
          producto y las categorías siguen saliendo de lo guardado)."""
        name = self.categories.names([category_id]).get(category_id) if category_id else None
        limit = TERMS_RUBRO if category_id else TERMS_GENERAL
        per_term = 2 + (1 if category_id else 0)  # tipo de producto + búsqueda (+ categoría)
        saved = not (fetch or refresh)
        calls_before = self.ml.calls_made
        self._last_calls = calls_before

        def mode():
            return self.ml.cached_only() if saved else self.ml.stale_ok()

        captured_at = None
        outside: set[str] = set()
        generic: list[GenericTerm] = []
        missing = 0  # llamadas que faltan para completar (sólo en modo guardado)

        def out(status: str, ready: int, products: list[DemandProduct], terms: int | None):
            searched = terms - len(outside) - len(generic) if terms is not None else None
            to_refresh = 1 + (searched if searched is not None else limit * per_term)
            return DemandOut(
                category_id=category_id,
                category_name=name,
                status=status,
                source="searches",
                terms_total=terms if terms is not None else limit,
                terms_ready=ready,
                terms_outside=sorted(outside),
                terms_captured_at=captured_at,
                calls_to_complete=missing,
                calls_to_refresh=to_refresh,
                generic_terms=generic,
                products=products,
                calls_made=self.ml.calls_made - calls_before,
            )

        with mode(), self.ml.fresh(refresh):
            try:
                raw, captured_at = self.ml.trends_dated(category_id)
            except UpstreamPermissionError:
                return out("blocked", 0, [], None)
            except NotCachedError:
                missing = 1 + limit * per_term
                return out("pending", 0, [], None)
        if self.ml.calls_made > calls_before:  # captura nueva: suma al histórico semanal
            self.snapshots.save_trends(SOURCE, self.ml.site_id, category_id, raw)
        terms = most_searched(curate(raw)[0], limit)

        # Pasada 1: qué tipo de producto es cada búsqueda (1 llamada por término, caché 30 días).
        predictions: dict[str, list[DomainPrediction]] = {}
        for term in terms:
            with mode():
                try:
                    predictions[term.keyword] = self._predictions(term.keyword)
                except NotCachedError:
                    missing += per_term
                    continue
            self._pause_if_called()
        domains = resolve_domains(predictions)

        # En una categoría, ML mezcla búsquedas de otros rubros ("mate pro x2" en Celulares):
        # sólo cuentan las que tienen un tipo de producto dentro de la categoría.
        if category_id:
            for kw in list(predictions):
                with mode():
                    try:
                        inside = self._domain_inside(domains.get(kw), predictions[kw], category_id)
                    except NotCachedError:
                        del predictions[kw]
                        missing += 2
                        continue
                self._pause_if_called()
                if inside is None and domains.get(kw):
                    outside.add(kw)  # ML sabe qué es y es de otro rubro
                domains[kw] = inside  # None sin certeza: se busca por texto en la categoría

        # Pasada 2: los productos de cada búsqueda, dentro de su tipo de producto.
        products: list[DemandProduct] = []
        seen: set[str] = set()
        ready = 0
        for term in terms:
            if term.keyword not in predictions:
                continue
            if term.keyword in outside:
                ready += 1
                continue
            domain = domains.get(term.keyword)
            if domain and is_generic(term.keyword, domain):
                generic.append(
                    GenericTerm(
                        keyword=term.keyword,
                        term_position=term.group_rank,
                        term_group=term.group,
                        domain_name=domain.domain_name,
                        category_id=domain.category_id,
                        category_name=domain.category_name,
                    )
                )
                ready += 1
                continue
            with mode(), self.ml.fresh(refresh):
                try:
                    found, _ = self.ml.catalog_products(
                        term.keyword,
                        None if domain else category_id,
                        SEARCH_LIMIT,
                        0,
                        domain_id=domain.domain_id if domain else None,
                    )
                except NotCachedError:
                    missing += 1
                    continue
                except (CallBudgetExceededError, UpstreamRateLimitError):
                    raise  # cortar el lote: lo ya bajado queda guardado en la caché
                except AppError as exc:
                    log.info("Término '%s' sin productos: %s", term.keyword, exc.code)
                    continue
            ready += 1
            if domain:  # por las dudas: sólo productos del tipo elegido
                found = [p for p in found if p.domain_id in (None, domain.domain_id)]
            else:
                found = prefer_predicted(found, predictions[term.keyword], lambda p: p.domain_id)
            for i, p in enumerate(_distinct(found)[:PRODUCTS_PER_TERM], start=1):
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
                        term_domain=domain.domain_name or domain.category_name if domain else None,
                        audience=audience_of(p),
                        match_warning=match_warning(term.keyword, p),
                    )
                )
            self._pause_if_called()

        status = "available" if ready == len(terms) else ("partial" if ready else "pending")
        return out(status, ready, products, len(terms))

    def _domain_inside(
        self,
        chosen: DomainPrediction | None,
        predictions: list[DomainPrediction],
        category_id: str,
    ) -> DomainPrediction | None:
        """El tipo de producto de la búsqueda que pertenece a la categoría (primero el elegido,
        después los demás en el orden de ML; a lo sumo CATEGORY_LOOKUPS consultas de categoría,
        guardadas 7 días). None si ninguno pertenece."""
        ordered = ([chosen] if chosen else []) + [p for p in predictions if p is not chosen]
        for pred in ordered[:CATEGORY_LOOKUPS]:
            if not pred.category_id:
                continue
            if pred.category_id == category_id:
                return pred
            try:
                path = self.ml.category(pred.category_id).path
            except (NotCachedError, CallBudgetExceededError, UpstreamRateLimitError):
                raise
            except AppError:
                continue
            if any(c.id == category_id for c in path):
                return pred
        return None

    def _pause_if_called(self) -> None:
        """Espacia las llamadas reales a ML (lo que sale de la caché no espera)."""
        if self.ml.calls_made > self._last_calls:
            self._last_calls = self.ml.calls_made
            self._sleep(PAUSE_BETWEEN_CALLS)

    def _predictions(self, keyword: str) -> list[DomainPrediction]:
        """Tipos de producto probables; [] si ML no los da (se busca sólo por texto)."""
        try:
            return self.ml.domain_predictions(keyword)
        except (NotCachedError, CallBudgetExceededError, UpstreamRateLimitError):
            raise
        except AppError as exc:
            log.info("Sin dominio para '%s': %s", keyword, exc.code)
            return []


def _distinct(found: list[CatalogProduct]) -> list[CatalogProduct]:
    """Un producto por modelo: ML tiene una ficha por color o capacidad ("Moto G9 Rosa",
    "Moto G9 Azul") que comparten la ficha madre (parent_id), o fichas con el mismo nombre."""
    keys: set[str] = set()
    out = []
    for p in found:
        name = " ".join(p.name.lower().split())
        mine = {f"name:{name}"} | ({f"parent:{p.parent_id}"} if p.parent_id else set())
        if not mine & keys:
            keys |= mine
            out.append(p)
    return out

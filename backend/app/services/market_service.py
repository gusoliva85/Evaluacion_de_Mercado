"""Casos de uso de investigación de mercado sobre Mercado Libre."""

import contextlib
import logging
from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from app.connectors.mercadolibre.connector import SOURCE, MercadoLibreConnector
from app.core.config import Settings
from app.core.errors import AppError, NotCachedError, UpstreamPermissionError
from app.db.base import as_utc, utcnow
from app.repositories.catalog_repo import CategoryRepository
from app.repositories.snapshot_repo import SnapshotRepository
from app.schemas.market import (
    BestSellersOut,
    CatalogProduct,
    CatalogSearchOut,
    CategoryDetailOut,
    CategoryOut,
    HighlightEntry,
    Listing,
    OverviewOut,
    RubroSummary,
    SearchOut,
    SnapshotSummary,
    TrendHistoryOut,
    TrendKeyword,
    TrendsOut,
)
from app.services.stats import price_stats
from app.services.trend_curation import curate, in_group, most_searched
from app.services.trend_history import movements

log = logging.getLogger(__name__)


class MarketService:
    def __init__(self, db: Session, settings: Settings, ml: MercadoLibreConnector) -> None:
        self.db = db
        self.settings = settings
        self.ml = ml
        self.categories_repo = CategoryRepository(db)
        self.snapshots = SnapshotRepository(db)

    # ---------- Categorías ----------
    def categories(self, refresh: bool = False) -> list[CategoryOut]:
        site = self.ml.site_id
        oldest = self.categories_repo.oldest_root_update(SOURCE, site)
        ttl = timedelta(hours=self.settings.ml_categories_ttl_hours)
        if refresh or oldest is None or as_utc(oldest) < utcnow() - ttl:
            with self.ml.fresh(refresh):
                self.categories_repo.upsert_many(SOURCE, site, self.ml.categories(), touch=True)
        return [
            CategoryOut(id=c.id, name=c.name, parent_id=c.parent_id)
            for c in self.categories_repo.list_roots(SOURCE, site)
        ]

    def category(self, category_id: str, refresh: bool = False) -> CategoryDetailOut:
        with self.ml.fresh(refresh):
            detail = self.ml.category(category_id)
        self.categories_repo.upsert_many(SOURCE, self.ml.site_id, detail.children)
        return detail

    # ---------- Más vendidos ----------
    def best_sellers(self, category_id: str, refresh: bool = False) -> BestSellersOut:
        if not refresh:
            ttl = timedelta(hours=self.settings.ml_bestsellers_cache_hours)
            snap = self.snapshots.latest_ranking(category_id, utcnow() - ttl)
            if snap:
                return self._best_sellers_from_snapshot(snap)
        with self.ml.fresh(refresh):
            return self._fetch_best_sellers(category_id)

    def _fetch_best_sellers(self, category_id: str) -> BestSellersOut:
        ranking = self.ml.highlights(category_id)
        item_ids = [eid for _, t, eid in ranking if t.upper() == "ITEM"]
        details: dict[str, Listing] = self.ml.items(item_ids) if item_ids else {}

        for _, etype, eid in ranking:
            if etype.upper() != "ITEM":
                try:
                    details[eid] = self.ml.product(eid)
                except AppError as exc:  # un producto caído no rompe el ranking entero
                    log.warning("No se pudo obtener %s %s: %s", etype, eid, exc.message)

        entries = [
            HighlightEntry(
                position=pos, entity_type=etype.upper(), entity_id=eid, listing=details.get(eid)
            )
            for pos, etype, eid in sorted(ranking)
        ]
        out = BestSellersOut(
            source=SOURCE,
            site_id=self.ml.site_id,
            category_id=category_id,
            captured_at=utcnow(),
            entries=entries,
        )
        snap = self.snapshots.save_ranking(SOURCE, self.ml.site_id, category_id, entries)
        self.snapshots.save_prices([e.listing for e in entries if e.listing])
        out.snapshot_id, out.captured_at = snap.id, snap.captured_at
        return out

    def _best_sellers_from_snapshot(self, snap) -> BestSellersOut:
        entries = [
            HighlightEntry(
                position=e.position,
                entity_type=e.entity_type,
                entity_id=e.entity_id,
                listing=Listing(
                    source=SOURCE,
                    entity_type=e.entity_type,
                    id=e.entity_id,
                    title=e.title,
                    price=e.price,
                    currency=e.currency,
                    permalink=e.permalink,
                    thumbnail=e.thumbnail,
                )
                if e.title or e.price is not None
                else None,
            )
            for e in snap.entries
        ]
        return BestSellersOut(
            source=SOURCE,
            site_id=snap.site_id,
            category_id=snap.category_id,
            captured_at=snap.captured_at,
            snapshot_id=snap.id,
            from_cache=True,
            entries=entries,
        )

    # ---------- Tendencias ----------
    def trends(
        self, category_id: str | None, refresh: bool = False, saved_only: bool = False
    ) -> TrendsOut:
        """`saved_only`: la última captura guardada, sea de cuándo sea (0 llamadas); si no hay
        ninguna, NotCachedError."""
        if not refresh:
            ttl = timedelta(hours=self.settings.ml_trends_cache_hours)
            since = datetime.min.replace(tzinfo=UTC) if saved_only else utcnow() - ttl
            snap = self.snapshots.latest_trends(category_id, since)
            if snap:
                kept, discarded = curate(
                    [
                        TrendKeyword(position=e.position, keyword=e.keyword, url=e.url)
                        for e in snap.entries
                    ]
                )
                return TrendsOut(
                    source=SOURCE,
                    site_id=snap.site_id,
                    category_id=snap.category_id,
                    captured_at=snap.captured_at,
                    snapshot_id=snap.id,
                    from_cache=True,
                    keywords=kept,
                    discarded=discarded,
                )
        if saved_only:
            raise NotCachedError(
                "Todavía no hay tendencias guardadas.", {"category_id": category_id}
            )
        with self.ml.fresh(refresh):
            raw = self.ml.trends(category_id)
        # El histórico guarda la lista tal cual la dio ML; el curado se aplica al leer.
        snap = self.snapshots.save_trends(SOURCE, self.ml.site_id, category_id, raw)
        kept, discarded = curate(raw)
        return TrendsOut(
            source=SOURCE,
            site_id=self.ml.site_id,
            category_id=category_id,
            captured_at=snap.captured_at,
            snapshot_id=snap.id,
            keywords=kept,
            discarded=discarded,
        )

    def trends_history(self, category_id: str | None) -> TrendHistoryOut:
        """Movimientos semana a semana con las capturas guardadas (0 llamadas a ML)."""
        snaps = [
            (
                s.captured_at,
                [
                    TrendKeyword(position=e.position, keyword=e.keyword, url=e.url)
                    for e in s.entries
                ],
            )
            for s in self.snapshots.trends_history(category_id)
        ]
        return movements(category_id, snaps)

    # ---------- Búsqueda ----------
    def search(
        self,
        q: str | None,
        category_id: str | None,
        sort: str | None,
        limit: int,
        offset: int,
        refresh: bool = False,
    ) -> SearchOut:
        with self.ml.fresh(refresh):
            return self._search(q, category_id, sort, limit, offset)

    def _search(
        self, q: str | None, category_id: str | None, sort: str | None, limit: int, offset: int
    ) -> SearchOut:
        notice = None
        sorts: list[dict] = []
        try:
            results, total, sorts = self.ml.search_listings(q, category_id, sort, limit, offset)
            mode = "listings"
        except UpstreamPermissionError:
            # La búsqueda de publicaciones puede estar restringida para la app; el catálogo
            # de productos es la alternativa oficial más cercana.
            log.info("Búsqueda de publicaciones no permitida; usando catálogo de productos")
            results, total = self.ml.search_catalog(q, category_id, limit, offset)
            mode = "catalog"
            notice = (
                "Mercado Libre no habilitó la búsqueda de publicaciones para esta aplicación; "
                "se muestran productos de catálogo (precio = ganador de la compra, si existe)."
            )
        return SearchOut(
            source=SOURCE,
            query=q,
            category_id=category_id,
            mode=mode,
            total=total,
            offset=offset,
            limit=limit,
            results=results,
            price_stats=price_stats(results),
            available_sorts=sorts,
            notice=notice,
        )

    # ---------- Resumen por rubros (0 llamadas a ML) ----------
    def overview(self) -> OverviewOut:
        roots = self.categories_repo.list_roots(SOURCE, self.ml.site_id)
        if not roots:
            try:
                with self.ml.cached_only():
                    self.categories_repo.upsert_many(
                        SOURCE, self.ml.site_id, self.ml.categories(), touch=True
                    )
                roots = self.categories_repo.list_roots(SOURCE, self.ml.site_id)
            except NotCachedError:
                roots = []
        general_status, general, general_at = self._cached_trends(None)
        return OverviewOut(
            general_trends_status=general_status,
            general_trends=most_searched(general, 10),
            general_rising=in_group(general, "growth")[:5],
            general_trends_captured_at=general_at,
            rubros=[self._rubro_summary(r.id, r.name) for r in roots],
        )

    def download_rubro(self, category_id: str) -> RubroSummary:
        """Baja lo que falte de un rubro (detalle, tendencias, más vendidos). Cada recurso se
        pide sólo si no está en caché; un recurso bloqueado no frena a los demás."""
        name = category_id
        try:
            name = self.category(category_id).name
        except AppError as exc:
            log.info("Rubro %s: detalle no disponible (%s)", category_id, exc.code)
        for step in (lambda: self.trends(category_id), lambda: self.best_sellers(category_id)):
            try:
                step()
            except AppError as exc:
                log.info("Rubro %s: %s", category_id, exc.code)
        return self._rubro_summary(category_id, name)

    def _rubro_summary(self, category_id: str, name: str) -> RubroSummary:
        total = None
        with self.ml.cached_only(), contextlib.suppress(AppError):
            total = self.ml.category(category_id).total_items
        snap = self.snapshots.latest_ranking(category_id)
        if snap:
            ranking = self._best_sellers_from_snapshot(snap)
            bs_status, bs_top, bs_at = "available", ranking.entries[:5], ranking.captured_at
        else:
            bs_top, bs_at = [], None
            with self.ml.cached_only():
                try:
                    self.ml.highlights(category_id)
                    bs_status = "pending"  # en caché pero sin snapshot: se arma al abrir el rubro
                except UpstreamPermissionError:
                    bs_status = "blocked"
                except AppError:
                    bs_status = "pending"
        t_status, t_terms, t_at = self._cached_trends(category_id)
        return RubroSummary(
            id=category_id,
            name=name,
            total_items=total,
            best_sellers_status=bs_status,
            best_sellers_top=bs_top,
            best_sellers_captured_at=bs_at,
            trends_status=t_status,
            trends_top=most_searched(t_terms, 5),
            trends_rising=in_group(t_terms, "growth")[:3],
            trends_captured_at=t_at,
        )

    def _cached_trends(
        self, category_id: str | None
    ) -> tuple[str, list[TrendKeyword], datetime | None]:
        """Términos curados de lo ya descargado (0 llamadas) y cuándo se bajaron."""
        with self.ml.cached_only():
            try:
                raw, fetched_at = self.ml.trends_dated(category_id)
            except UpstreamPermissionError:
                return "blocked", [], None
            except AppError:
                return "pending", [], None
        return "available", curate(raw)[0], fetched_at

    # ---------- Catálogo ----------
    def catalog_search(
        self,
        q: str | None,
        category_id: str | None,
        limit: int,
        offset: int,
        refresh: bool = False,
    ) -> CatalogSearchOut:
        with self.ml.fresh(refresh):
            results, total = self.ml.catalog_products(q, category_id, limit, offset)
        return CatalogSearchOut(
            query=q,
            category_id=category_id,
            total=total,
            offset=offset,
            limit=limit,
            results=results,
        )

    def catalog_product(self, product_id: str, refresh: bool = False) -> CatalogProduct:
        with self.ml.fresh(refresh):
            return self.ml.catalog_product(product_id)

    # ---------- Detalle ----------
    def listing(self, entity_id: str, entity_type: str) -> Listing:
        lst = (
            self.ml.product(entity_id)
            if entity_type.upper() == "PRODUCT"
            else self.ml.item(entity_id)
        )
        self.snapshots.save_prices([lst])
        return lst

    # ---------- Histórico ----------
    def snapshots_list(self, category_id: str | None, limit: int) -> list[SnapshotSummary]:
        rankings = [
            SnapshotSummary(
                id=s.id,
                kind="ranking",
                category_id=s.category_id,
                captured_at=s.captured_at,
                entries=n,
            )
            for s, n in self.snapshots.list_rankings(category_id, limit)
        ]
        trends = [
            SnapshotSummary(
                id=s.id,
                kind="trends",
                category_id=s.category_id,
                captured_at=s.captured_at,
                entries=n,
            )
            for s, n in self.snapshots.list_trends(category_id, limit)
        ]
        return sorted(rankings + trends, key=lambda s: as_utc(s.captured_at), reverse=True)[:limit]

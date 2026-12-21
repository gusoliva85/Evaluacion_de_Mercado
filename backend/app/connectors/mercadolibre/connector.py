"""Adaptador Mercado Libre: conoce los endpoints y traduce sus respuestas a los DTOs de dominio
(app/schemas/market.py). Referencia de endpoints: documentacion/guia_apis_marketplaces.md §3."""

import logging
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime
from decimal import Decimal, InvalidOperation
from typing import Any

from app.connectors.mercadolibre.constants import SOURCE
from app.connectors.mercadolibre.http import MercadoLibreHttpClient
from app.core.errors import UpstreamNotFoundError
from app.schemas.market import (
    CatalogAttribute,
    CatalogProduct,
    CategoryDetailOut,
    CategoryOut,
    DomainPrediction,
    Listing,
    TrendKeyword,
)

log = logging.getLogger(__name__)

BULK_CHUNK = 20


def _decimal(value: Any) -> Decimal | None:
    if value is None:
        return None
    try:
        return Decimal(str(value))
    except InvalidOperation:
        return None


def _https(url: str | None) -> str | None:
    if url and url.startswith("http://"):
        return "https://" + url[len("http://") :]
    return url


class MercadoLibreConnector:
    def __init__(self, client: MercadoLibreHttpClient, site_id: str) -> None:
        self._c = client
        self.site_id = site_id

    @contextmanager
    def fresh(self, enabled: bool = True) -> Iterator[None]:
        """Dentro del bloque, ignora la caché local y consulta a ML (botón "Actualizar")."""
        previous = self._c.bypass_cache
        self._c.bypass_cache = enabled or previous
        try:
            yield
        finally:
            self._c.bypass_cache = previous

    @contextmanager
    def cached_only(self) -> Iterator[None]:
        """Dentro del bloque, sólo se usa lo guardado localmente: 0 llamadas a ML."""
        previous = self._c.cache_only
        self._c.cache_only = True
        try:
            yield
        finally:
            self._c.cache_only = previous

    @contextmanager
    def stale_ok(self) -> Iterator[None]:
        """Dentro del bloque, lo guardado sirve aunque esté vencido: sólo se pide lo que falta."""
        previous = self._c.stale_ok
        self._c.stale_ok = True
        try:
            yield
        finally:
            self._c.stale_ok = previous

    @property
    def calls_made(self) -> int:
        return self._c.calls_made

    # ---------- Categorías ----------
    def categories(self) -> list[CategoryOut]:
        data = self._c.get(f"/sites/{self.site_id}/categories")
        return [CategoryOut(id=c["id"], name=c["name"]) for c in data]

    def category(self, category_id: str) -> CategoryDetailOut:
        data = self._c.get(f"/categories/{category_id}")
        path = [CategoryOut(id=p["id"], name=p["name"]) for p in data.get("path_from_root", [])]
        parent = path[-2].id if len(path) >= 2 else None
        return CategoryDetailOut(
            id=data["id"],
            name=data["name"],
            parent_id=parent,
            path=path,
            children=[
                CategoryOut(
                    id=c["id"],
                    name=c["name"],
                    parent_id=data["id"],
                    total_items=c.get("total_items_in_this_category"),
                )
                for c in data.get("children_categories", [])
            ],
            total_items=data.get("total_items_in_this_category"),
            picture=data.get("picture"),
            permalink=data.get("permalink"),
        )

    # ---------- Más vendidos ----------
    def highlights(self, category_id: str) -> list[tuple[int, str, str]]:
        """Devuelve [(posición, tipo, id)] del Top 20 de la categoría."""
        data = self._c.get(f"/highlights/{self.site_id}/category/{category_id}")
        out = []
        for idx, entry in enumerate(data.get("content", []), start=1):
            out.append(
                (int(entry.get("position", idx)), str(entry.get("type", "ITEM")), str(entry["id"]))
            )
        return out

    # ---------- Tendencias ----------
    def trends(self, category_id: str | None = None) -> list[TrendKeyword]:
        return self.trends_dated(category_id)[0]

    def trends_dated(self, category_id: str | None = None) -> tuple[list[TrendKeyword], datetime]:
        """Términos tal cual los da ML (posición = lugar en la lista de 50, que define el
        bloque) y cuándo se obtuvieron."""
        path = f"/trends/{self.site_id}" + (f"/{category_id}" if category_id else "")
        data, fetched_at = self._c.get_dated(path)
        keywords = [
            TrendKeyword(position=i, keyword=t["keyword"], url=t.get("url"))
            for i, t in enumerate(data, start=1)
            if t.get("keyword")
        ]
        return keywords, fetched_at

    # ---------- Búsqueda ----------
    def search_listings(
        self, q: str | None, category_id: str | None, sort: str | None, limit: int, offset: int
    ) -> tuple[list[Listing], int | None, list[dict]]:
        data = self._c.get(
            f"/sites/{self.site_id}/search",
            {"q": q, "category": category_id, "sort": sort, "limit": limit, "offset": offset},
        )
        results = [self._listing_from_item(r) for r in data.get("results", [])]
        total = (data.get("paging") or {}).get("total")
        sorts = [data["sort"]] if data.get("sort") else []
        sorts += data.get("available_sorts", [])
        return results, total, sorts

    def search_catalog(
        self, q: str | None, category_id: str | None, limit: int, offset: int
    ) -> tuple[list[Listing], int | None]:
        data = self._c.get(
            "/products/search",
            {
                "status": "active",
                "site_id": self.site_id,
                "q": q,
                "category": category_id,
                "limit": limit,
                "offset": offset,
            },
        )
        results = [self._listing_from_product(r) for r in data.get("results", [])]
        return results, (data.get("paging") or {}).get("total")

    def domain_predictions(self, q: str, limit: int = 4) -> list[DomainPrediction]:
        """Tipos de producto probables para un texto, en el orden del predictor de ML."""
        data = self._c.get(
            f"/sites/{self.site_id}/domain_discovery/search", {"q": q, "limit": limit}
        )
        return [
            DomainPrediction(
                domain_id=d["domain_id"],
                domain_name=d.get("domain_name"),
                category_id=d.get("category_id"),
                category_name=d.get("category_name"),
            )
            for d in data or []
            if d.get("domain_id")
        ]

    def catalog_products(
        self,
        q: str | None,
        category_id: str | None,
        limit: int,
        offset: int,
        domain_id: str | None = None,
    ) -> tuple[list[CatalogProduct], int | None]:
        data = self._c.get(
            "/products/search",
            {
                "status": "active",
                "site_id": self.site_id,
                "q": q,
                "category": category_id,
                "domain_id": domain_id,
                "limit": limit,
                "offset": offset,
            },
        )
        products = [self._catalog_product(r) for r in data.get("results", [])]
        return products, (data.get("paging") or {}).get("total")

    def catalog_product(self, product_id: str) -> CatalogProduct:
        return self._catalog_product(self._c.get(f"/products/{product_id}"))

    # ---------- Detalle ----------
    def items(self, ids: list[str]) -> dict[str, Listing]:
        """Detalle de varias publicaciones con /items/bulk (fallback: /items?ids=)."""
        out: dict[str, Listing] = {}
        for i in range(0, len(ids), BULK_CHUNK):
            chunk = ids[i : i + BULK_CHUNK]
            params = {"ids": ",".join(chunk)}
            try:
                data = self._c.get("/items/bulk", params)
            except UpstreamNotFoundError:
                log.info("/items/bulk no disponible, usando /items?ids=")
                data = self._c.get("/items", params)
            for row in data:
                body = row.get("body") if isinstance(row, dict) and "body" in row else row
                if (row.get("code", 200) == 200) and body and body.get("id"):
                    out[body["id"]] = self._listing_from_item(body)
        return out

    def item(self, item_id: str) -> Listing:
        return self._listing_from_item(self._c.get(f"/items/{item_id}"))

    def product(self, product_id: str) -> Listing:
        return self._listing_from_product(self._c.get(f"/products/{product_id}"))

    # ---------- Normalización ----------
    @staticmethod
    def _listing_from_item(d: dict[str, Any]) -> Listing:
        seller = d.get("seller") or {}
        return Listing(
            source=SOURCE,
            entity_type="ITEM",
            id=d["id"],
            title=d.get("title"),
            price=_decimal(d.get("price")),
            currency=d.get("currency_id"),
            permalink=d.get("permalink"),
            thumbnail=_https(d.get("thumbnail") or d.get("secure_thumbnail")),
            condition=d.get("condition"),
            category_id=d.get("category_id"),
            seller_id=str(seller.get("id") or d.get("seller_id") or "") or None,
            free_shipping=(d.get("shipping") or {}).get("free_shipping"),
            sold_quantity=d.get("sold_quantity"),
        )

    @staticmethod
    def _catalog_product(d: dict[str, Any]) -> CatalogProduct:
        bbw = d.get("buy_box_winner") or {}
        attrs = [
            CatalogAttribute(
                id=a.get("id", ""), name=a.get("name") or a.get("id", ""), value=a.get("value_name")
            )
            for a in d.get("attributes", [])
            if a.get("value_name")
        ]
        by_id = {a.id: a.value for a in attrs}
        return CatalogProduct(
            source=SOURCE,
            id=d["id"],
            name=d.get("name") or "",
            family_name=d.get("family_name"),
            domain_id=d.get("domain_id"),
            status=d.get("status"),
            brand=by_id.get("BRAND"),
            model=by_id.get("MODEL"),
            permalink=d.get("permalink") or f"https://www.mercadolibre.com.ar/p/{d['id']}",
            pictures=[_https(p["url"]) for p in d.get("pictures", []) if p.get("url")],
            attributes=attrs,
            main_features=[f["text"] for f in d.get("main_features") or [] if f.get("text")],
            short_description=((d.get("short_description") or {}).get("content") or None),
            parent_id=d.get("parent_id"),
            date_created=d.get("date_created"),
            price=_decimal(bbw.get("price")),
            currency=bbw.get("currency_id"),
        )

    @staticmethod
    def _listing_from_product(d: dict[str, Any]) -> Listing:
        bbw = d.get("buy_box_winner") or {}
        pictures = d.get("pictures") or []
        return Listing(
            source=SOURCE,
            entity_type="PRODUCT",
            id=d["id"],
            title=d.get("name"),
            price=_decimal(bbw.get("price")),
            currency=bbw.get("currency_id"),
            permalink=d.get("permalink") or f"https://www.mercadolibre.com.ar/p/{d['id']}",
            thumbnail=_https(pictures[0].get("url")) if pictures else None,
            condition=bbw.get("condition"),
            category_id=d.get("category_id") or bbw.get("category_id"),
            seller_id=str(bbw["seller_id"]) if bbw.get("seller_id") else None,
            free_shipping=(bbw.get("shipping") or {}).get("free_shipping"),
            sold_quantity=d.get("sold_quantity"),
        )

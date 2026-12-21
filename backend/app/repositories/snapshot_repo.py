from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    PriceSnapshot,
    RankingEntry,
    RankingSnapshot,
    TrendEntry,
    TrendSnapshot,
)
from app.schemas.market import HighlightEntry, Listing, TrendKeyword


class SnapshotRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    # ----- Rankings -----
    def save_ranking(
        self, source: str, site_id: str, category_id: str, entries: list[HighlightEntry]
    ) -> RankingSnapshot:
        snap = RankingSnapshot(source=source, site_id=site_id, category_id=category_id)
        for e in entries:
            lst = e.listing
            snap.entries.append(
                RankingEntry(
                    position=e.position,
                    entity_type=e.entity_type,
                    entity_id=e.entity_id,
                    title=lst.title if lst else None,
                    price=lst.price if lst else None,
                    currency=lst.currency if lst else None,
                    permalink=lst.permalink if lst else None,
                    thumbnail=lst.thumbnail if lst else None,
                )
            )
        self.db.add(snap)
        self.db.flush()
        return snap

    def list_rankings(
        self, category_id: str | None, limit: int
    ) -> list[tuple[RankingSnapshot, int]]:
        stmt = (
            select(RankingSnapshot, func.count(RankingEntry.id))
            .join(RankingEntry, isouter=True)
            .group_by(RankingSnapshot.id)
            .order_by(RankingSnapshot.captured_at.desc())
            .limit(limit)
        )
        if category_id:
            stmt = stmt.where(RankingSnapshot.category_id == category_id)
        return [(r[0], r[1]) for r in self.db.execute(stmt)]

    def get_ranking(self, snapshot_id: int) -> RankingSnapshot | None:
        return self.db.scalar(
            select(RankingSnapshot)
            .where(RankingSnapshot.id == snapshot_id)
            .options(selectinload(RankingSnapshot.entries))
        )

    def latest_ranking(
        self, category_id: str, since: datetime = datetime(1970, 1, 1, tzinfo=UTC)
    ) -> RankingSnapshot | None:
        return self.db.scalar(
            select(RankingSnapshot)
            .where(RankingSnapshot.category_id == category_id, RankingSnapshot.captured_at >= since)
            .order_by(RankingSnapshot.captured_at.desc())
            .options(selectinload(RankingSnapshot.entries))
            .limit(1)
        )

    # ----- Tendencias -----
    def save_trends(
        self, source: str, site_id: str, category_id: str | None, keywords: list[TrendKeyword]
    ) -> TrendSnapshot:
        snap = TrendSnapshot(source=source, site_id=site_id, category_id=category_id)
        snap.entries = [
            TrendEntry(position=k.position, keyword=k.keyword, url=k.url) for k in keywords
        ]
        self.db.add(snap)
        self.db.flush()
        return snap

    def list_trends(self, category_id: str | None, limit: int) -> list[tuple[TrendSnapshot, int]]:
        stmt = (
            select(TrendSnapshot, func.count(TrendEntry.id))
            .join(TrendEntry, isouter=True)
            .group_by(TrendSnapshot.id)
            .order_by(TrendSnapshot.captured_at.desc())
            .limit(limit)
        )
        if category_id:
            stmt = stmt.where(TrendSnapshot.category_id == category_id)
        return [(r[0], r[1]) for r in self.db.execute(stmt)]

    def trends_history(self, category_id: str | None, limit: int = 60) -> list[TrendSnapshot]:
        """Capturas de tendencias (con sus términos), de la más nueva a la más vieja."""
        cat = (
            (TrendSnapshot.category_id == category_id)
            if category_id
            else (TrendSnapshot.category_id.is_(None))
        )
        return list(
            self.db.scalars(
                select(TrendSnapshot)
                .where(cat)
                .order_by(TrendSnapshot.captured_at.desc())
                .options(selectinload(TrendSnapshot.entries))
                .limit(limit)
            )
        )

    def latest_trends(self, category_id: str | None, since: datetime) -> TrendSnapshot | None:
        cat = (
            (TrendSnapshot.category_id == category_id)
            if category_id
            else (TrendSnapshot.category_id.is_(None))
        )
        return self.db.scalar(
            select(TrendSnapshot)
            .where(cat, TrendSnapshot.captured_at >= since)
            .order_by(TrendSnapshot.captured_at.desc())
            .options(selectinload(TrendSnapshot.entries))
            .limit(1)
        )

    # ----- Precios -----
    def save_prices(self, listings: list[Listing]) -> None:
        for lst in listings:
            if lst.price is None or not lst.currency:
                continue
            self.db.add(
                PriceSnapshot(
                    source=lst.source,
                    entity_type=lst.entity_type,
                    entity_id=lst.id,
                    title=lst.title,
                    price=lst.price,
                    currency=lst.currency,
                )
            )
        self.db.flush()

    def price_history(self, entity_id: str, limit: int = 200) -> list[PriceSnapshot]:
        return list(
            self.db.scalars(
                select(PriceSnapshot)
                .where(PriceSnapshot.entity_id == entity_id)
                .order_by(PriceSnapshot.captured_at.asc())
                .limit(limit)
            )
        )

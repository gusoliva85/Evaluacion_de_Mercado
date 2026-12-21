from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.base import utcnow
from app.models import Category
from app.schemas.market import CategoryOut


class CategoryRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_roots(self, source: str, site_id: str) -> list[Category]:
        return list(
            self.db.scalars(
                select(Category)
                .where(
                    Category.source == source,
                    Category.site_id == site_id,
                    Category.parent_id.is_(None),
                )
                .order_by(Category.name)
            )
        )

    def oldest_root_update(self, source: str, site_id: str) -> datetime | None:
        return self.db.scalar(
            select(func.min(Category.updated_at)).where(
                Category.source == source,
                Category.site_id == site_id,
                Category.parent_id.is_(None),
            )
        )

    def upsert_many(
        self, source: str, site_id: str, cats: list[CategoryOut], touch: bool = False
    ) -> None:
        """Una sola consulta para saber qué hay; sólo se escribe lo nuevo o cambiado (antes era
        una consulta por subcategoría: ~14 s en Computación contra la base remota).
        `touch`: marca todas como recién bajadas (la lista raíz usa esa fecha para vencer)."""
        if not cats:
            return
        existing = {
            row.id: row
            for row in self.db.scalars(
                select(Category).where(Category.id.in_([c.id for c in cats]))
            )
        }
        changed = False
        for c in cats:
            row = existing.get(c.id)
            if row is None:
                row = Category(id=c.id, source=source, site_id=site_id)
                self.db.add(row)
            elif not touch and row.name == c.name and row.parent_id == c.parent_id:
                continue
            row.name = c.name
            row.parent_id = c.parent_id
            if touch:
                row.updated_at = utcnow()
            changed = True
        if changed:
            self.db.flush()

    def names(self, ids: list[str]) -> dict[str, str]:
        if not ids:
            return {}
        rows = self.db.execute(select(Category.id, Category.name).where(Category.id.in_(ids)))
        return {r.id: r.name for r in rows}

from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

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

    def upsert_many(self, source: str, site_id: str, cats: list[CategoryOut]) -> None:
        for c in cats:
            row = self.db.get(Category, c.id) or Category(id=c.id, source=source, site_id=site_id)
            row.name = c.name
            row.parent_id = c.parent_id
            self.db.add(row)
        self.db.flush()

    def names(self, ids: list[str]) -> dict[str, str]:
        if not ids:
            return {}
        rows = self.db.execute(select(Category.id, Category.name).where(Category.id.in_(ids)))
        return {r.id: r.name for r in rows}

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.manual_rankings import ManualSurvey, ManualSurveyEntry


class ManualRankingRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def history(self, category_id: str, limit: int = 12) -> list[ManualSurvey]:
        """Relevamientos de la categoría, del más nuevo al más viejo (con sus filas)."""
        return list(
            self.db.scalars(
                select(ManualSurvey)
                .where(ManualSurvey.category_id == category_id)
                .order_by(ManualSurvey.captured_at.desc(), ManualSurvey.id.desc())
                .options(selectinload(ManualSurvey.entries))
                .limit(limit)
            )
        )

    def latest_per_category(self) -> list[tuple[ManualSurvey, int]]:
        """Último relevamiento de cada categoría y cuántas filas tiene."""
        newest = (
            select(ManualSurvey.category_id, func.max(ManualSurvey.id).label("id"))
            .group_by(ManualSurvey.category_id)
            .subquery()
        )
        rows = self.db.execute(
            select(ManualSurvey, func.count(ManualSurveyEntry.id))
            .join(newest, newest.c.id == ManualSurvey.id)
            .join(ManualSurveyEntry, isouter=True)
            .group_by(ManualSurvey.id)
            .order_by(ManualSurvey.captured_at.desc())
        ).all()
        return [(s, n) for s, n in rows]

    def get(self, survey_id: int) -> ManualSurvey | None:
        return self.db.get(ManualSurvey, survey_id)

    def save(self, survey: ManualSurvey) -> ManualSurvey:
        self.db.add(survey)
        self.db.commit()
        self.db.refresh(survey)
        return survey

    def delete(self, survey: ManualSurvey) -> None:
        self.db.delete(survey)
        self.db.commit()

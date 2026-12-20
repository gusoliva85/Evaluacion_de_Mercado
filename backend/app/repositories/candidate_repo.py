from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.candidates import Candidate


class CandidateRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list(self) -> list[Candidate]:
        return list(self.db.scalars(select(Candidate).order_by(Candidate.updated_at.desc())))

    def get(self, candidate_id: int) -> Candidate | None:
        return self.db.get(Candidate, candidate_id)

    def by_product(self, source: str, product_id: str) -> Candidate | None:
        return self.db.scalar(
            select(Candidate).where(Candidate.source == source, Candidate.product_id == product_id)
        )

    def save(self, candidate: Candidate) -> Candidate:
        self.db.add(candidate)
        self.db.commit()
        self.db.refresh(candidate)
        return candidate

    def delete(self, candidate: Candidate) -> None:
        self.db.delete(candidate)
        self.db.commit()

"""Candidatos a importar: lista compartida entre los usuarios (sin llamadas a APIs)."""

from sqlalchemy.orm import Session

from app.core.errors import ResourceNotFoundError
from app.models.candidates import Candidate
from app.repositories.candidate_repo import CandidateRepository
from app.schemas.candidates import CandidateIn, CandidateOut, CandidateUpdate
from app.schemas.market import CatalogProduct


def to_out(c: Candidate) -> CandidateOut:
    return CandidateOut(
        id=c.id,
        product=CatalogProduct.model_validate_json(c.product_json),
        term=c.term,
        term_position=c.term_position,
        match_warning=c.match_warning,
        status=c.status,  # type: ignore[arg-type]
        note=c.note,
        sale_price=c.sale_price,
        sale_currency=c.sale_currency,
        sale_price_source=c.sale_price_source,
        created_by=c.created_by,
        updated_by=c.updated_by,
        created_at=c.created_at,
        updated_at=c.updated_at,
    )


class CandidateService:
    def __init__(self, db: Session) -> None:
        self.repo = CandidateRepository(db)

    def list(self) -> list[CandidateOut]:
        return [to_out(c) for c in self.repo.list()]

    def add(self, data: CandidateIn, user: str) -> CandidateOut:
        """Marca un producto. Si ya estaba, actualiza la ficha y conserva estado y notas."""
        p = data.product
        c = self.repo.by_product(p.source, p.id) or Candidate(
            source=p.source, product_id=p.id, created_by=user, note="", status="interesa"
        )
        c.product_json = p.model_dump_json()
        c.term = data.term or c.term
        c.term_position = data.term_position or c.term_position
        c.match_warning = data.match_warning
        if p.price is not None:  # ML informó precio: tiene prioridad sobre el manual
            c.sale_price, c.sale_currency, c.sale_price_source = (
                p.price,
                p.currency or "ARS",
                "mercadolibre",
            )
        c.updated_by = user
        return to_out(self.repo.save(c))

    def update(self, candidate_id: int, data: CandidateUpdate, user: str) -> CandidateOut:
        c = self._get(candidate_id)
        if data.status is not None:
            c.status = data.status
        if data.note is not None:
            c.note = data.note.strip()
        if data.clear_sale_price:
            c.sale_price = c.sale_price_source = None
        elif data.sale_price is not None:
            c.sale_price, c.sale_currency, c.sale_price_source = data.sale_price, "ARS", "manual"
        c.updated_by = user
        return to_out(self.repo.save(c))

    def remove(self, candidate_id: int) -> None:
        self.repo.delete(self._get(candidate_id))

    def _get(self, candidate_id: int) -> Candidate:
        c = self.repo.get(candidate_id)
        if c is None:
            raise ResourceNotFoundError("Ese candidato ya no existe.")
        return c

"""Candidatos a importar: lista compartida entre los usuarios (sin llamadas a APIs)."""

from sqlalchemy.orm import Session

from app.core.errors import ResourceNotFoundError
from app.models.candidates import Candidate
from app.models.params import BusinessParams
from app.repositories.candidate_repo import CandidateRepository
from app.repositories.params_repo import ParamsRepository
from app.schemas.candidates import CandidateIn, CandidateOut, CandidateUpdate
from app.schemas.margin import BusinessParamsIn, BusinessParamsOut
from app.schemas.market import CatalogProduct
from app.services.margin import compute_margin

COST_FIELDS = (
    "supplier_price_usd",
    "supplier_shipping_usd",
    "ml_shipping_ars",
    "ml_fee_pct",
    "import_tax_pct",
)


def params_out(p: BusinessParams) -> BusinessParamsOut:
    return BusinessParamsOut(
        fx_ars_per_usd=p.fx_ars_per_usd,
        ml_fee_pct=p.ml_fee_pct,
        ml_fixed_fee_ars=p.ml_fixed_fee_ars,
        import_tax_pct=p.import_tax_pct,
        updated_by=p.updated_by,
        updated_at=p.updated_at,
    )


def to_out(c: Candidate, params: BusinessParams) -> CandidateOut:
    margin = compute_margin(
        sale_price=c.sale_price,
        supplier_price_usd=c.supplier_price_usd,
        supplier_shipping_usd=c.supplier_shipping_usd,
        ml_shipping_ars=c.ml_shipping_ars,
        fx_ars_per_usd=params.fx_ars_per_usd,
        ml_fee_pct=c.ml_fee_pct if c.ml_fee_pct is not None else params.ml_fee_pct,
        ml_fixed_fee_ars=params.ml_fixed_fee_ars,
        import_tax_pct=c.import_tax_pct if c.import_tax_pct is not None else params.import_tax_pct,
    )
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
        supplier_price_usd=c.supplier_price_usd,
        supplier_shipping_usd=c.supplier_shipping_usd,
        ml_shipping_ars=c.ml_shipping_ars,
        ml_fee_pct=c.ml_fee_pct,
        import_tax_pct=c.import_tax_pct,
        margin=margin,
        created_by=c.created_by,
        updated_by=c.updated_by,
        created_at=c.created_at,
        updated_at=c.updated_at,
    )


class CandidateService:
    def __init__(self, db: Session) -> None:
        self.repo = CandidateRepository(db)
        self.params = ParamsRepository(db)

    def list(self) -> list[CandidateOut]:
        params = self.params.get()
        return [to_out(c, params) for c in self.repo.list()]

    # ---------- Parámetros del negocio (dólar, comisión, impuestos) ----------
    def get_params(self) -> BusinessParamsOut:
        return params_out(self.params.get())

    def update_params(self, data: BusinessParamsIn, user: str) -> BusinessParamsOut:
        p = self.params.get()
        for field in data.model_fields_set:
            value = getattr(data, field)
            if value is None and field != "fx_ars_per_usd":
                continue  # comisión e impuestos siempre tienen un valor
            setattr(p, field, value)
        p.updated_by = user
        return params_out(self.params.save(p))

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
        return to_out(self.repo.save(c), self.params.get())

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
        for field in COST_FIELDS:
            if field in data.model_fields_set:  # null = borrar (vuelve al valor general)
                setattr(c, field, getattr(data, field))
        c.updated_by = user
        return to_out(self.repo.save(c), self.params.get())

    def remove(self, candidate_id: int) -> None:
        self.repo.delete(self._get(candidate_id))

    def _get(self, candidate_id: int) -> Candidate:
        c = self.repo.get(candidate_id)
        if c is None:
            raise ResourceNotFoundError("Ese candidato ya no existe.")
        return c

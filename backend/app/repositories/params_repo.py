from decimal import Decimal

from sqlalchemy.orm import Session

from app.models.params import BusinessParams


class ParamsRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get(self) -> BusinessParams:
        """La fila única; si no existe, valores por defecto (sin guardar)."""
        return self.db.get(BusinessParams, 1) or BusinessParams(
            id=1,
            fx_ars_per_usd=None,
            ml_fee_pct=Decimal("13"),
            ml_fixed_fee_ars=Decimal("0"),
            import_tax_pct=Decimal("50"),
            updated_by="sistema",
        )

    def save(self, params: BusinessParams) -> BusinessParams:
        self.db.merge(params)
        self.db.commit()
        return self.db.get(BusinessParams, 1)  # type: ignore[return-value]

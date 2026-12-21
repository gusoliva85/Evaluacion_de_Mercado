"""margen: costos por candidato y parámetros del negocio

Revision ID: 3c5e1d7a9b20
Revises: 6fb348c3af6c
Create Date: 2026-12-21 23:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "3c5e1d7a9b20"
down_revision: str | Sequence[str] | None = "6fb348c3af6c"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NEW_CANDIDATE_COLUMNS = (
    ("supplier_price_usd", sa.Numeric(precision=14, scale=2)),
    ("supplier_shipping_usd", sa.Numeric(precision=14, scale=2)),
    ("ml_shipping_ars", sa.Numeric(precision=14, scale=2)),
    ("ml_fee_pct", sa.Numeric(precision=6, scale=2)),
    ("import_tax_pct", sa.Numeric(precision=6, scale=2)),
)


def upgrade() -> None:
    op.create_table(
        "business_params",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("fx_ars_per_usd", sa.Numeric(precision=14, scale=2), nullable=True),
        sa.Column("ml_fee_pct", sa.Numeric(precision=6, scale=2), nullable=False),
        sa.Column("ml_fixed_fee_ars", sa.Numeric(precision=14, scale=2), nullable=False),
        sa.Column("import_tax_pct", sa.Numeric(precision=6, scale=2), nullable=False),
        sa.Column("updated_by", sa.String(length=80), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    with op.batch_alter_table("candidates", schema=None) as batch_op:
        for name, type_ in NEW_CANDIDATE_COLUMNS:
            batch_op.add_column(sa.Column(name, type_, nullable=True))


def downgrade() -> None:
    with op.batch_alter_table("candidates", schema=None) as batch_op:
        for name, _ in reversed(NEW_CANDIDATE_COLUMNS):
            batch_op.drop_column(name)
    op.drop_table("business_params")

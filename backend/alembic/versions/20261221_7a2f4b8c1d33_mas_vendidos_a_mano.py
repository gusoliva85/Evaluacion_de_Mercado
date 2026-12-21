"""más vendidos cargados a mano (relevamientos)

Revision ID: 7a2f4b8c1d33
Revises: 3c5e1d7a9b20
Create Date: 2026-12-21 23:30:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "7a2f4b8c1d33"
down_revision: str | Sequence[str] | None = "3c5e1d7a9b20"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "manual_surveys",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("source", sa.String(length=40), nullable=False),
        sa.Column("category_id", sa.String(length=32), nullable=False),
        sa.Column("category_name", sa.String(length=200), nullable=False),
        sa.Column("captured_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_by", sa.String(length=80), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_manual_surveys_category_id", "manual_surveys", ["category_id"])
    op.create_table(
        "manual_survey_entries",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("survey_id", sa.Integer(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=300), nullable=False),
        sa.Column("url", sa.Text(), nullable=True),
        sa.Column("price", sa.Numeric(precision=14, scale=2), nullable=True),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("sold_approx", sa.Integer(), nullable=True),
        sa.Column("match_key", sa.String(length=300), nullable=False),
        sa.ForeignKeyConstraint(["survey_id"], ["manual_surveys.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_manual_survey_entries_survey_id", "manual_survey_entries", ["survey_id"])
    op.create_index("ix_manual_survey_entries_match_key", "manual_survey_entries", ["match_key"])


def downgrade() -> None:
    op.drop_index("ix_manual_survey_entries_match_key", table_name="manual_survey_entries")
    op.drop_index("ix_manual_survey_entries_survey_id", table_name="manual_survey_entries")
    op.drop_table("manual_survey_entries")
    op.drop_index("ix_manual_surveys_category_id", table_name="manual_surveys")
    op.drop_table("manual_surveys")

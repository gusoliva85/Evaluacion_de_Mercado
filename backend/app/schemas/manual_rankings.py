"""Más vendidos cargados a mano: relevamientos semanales y movimientos."""

from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field

Movement = Literal["new", "up", "down", "same"]


class SurveyEntryIn(BaseModel):
    title: str = Field(min_length=2, max_length=300)
    url: str | None = Field(default=None, max_length=2000)
    price: Decimal | None = Field(default=None, ge=0, le=Decimal("999999999999"))
    sold_approx: int | None = Field(default=None, ge=0, le=100_000_000)


class SurveyIn(BaseModel):
    category_id: str = Field(pattern=r"^[A-Z]{3}\d+$")
    category_name: str = Field(min_length=1, max_length=200)
    # El orden de la lista es el puesto (1 = el más vendido).
    entries: list[SurveyEntryIn] = Field(min_length=1, max_length=50)


class SurveyEntryOut(BaseModel):
    position: int
    title: str
    url: str | None
    price: Decimal | None
    currency: str
    sold_approx: int | None
    match_key: str
    # Contra el relevamiento anterior de la misma categoría.
    movement: Movement
    previous_position: int | None = None
    # Ventas aproximadas del relevamiento anterior (si ML las mostraba): para ver si crece.
    previous_sold_approx: int | None = None
    # En cuántos de los últimos relevamientos (hasta 4 ≈ un mes) aparece.
    weeks_in_top: int
    weeks_window: int


class DroppedEntry(BaseModel):
    title: str
    url: str | None
    previous_position: int


class SurveySummary(BaseModel):
    id: int
    category_id: str
    category_name: str
    captured_at: datetime
    created_by: str
    entries: int


class SurveyView(BaseModel):
    survey: SurveySummary
    previous: SurveySummary | None
    entries: list[SurveyEntryOut]
    dropped: list[DroppedEntry]


class CategoryRankings(BaseModel):
    category_id: str
    latest: SurveyView | None
    history: list[SurveySummary]

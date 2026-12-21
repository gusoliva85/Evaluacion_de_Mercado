"""Más vendidos cargados a mano: guardar relevamientos y calcular movimientos.

Cada relevamiento es una foto del ranking público de una categoría (lo que un usuario vio en
mercadolibre.com.ar/mas-vendidos/{categoría}). Comparando fotos se sabe qué entra, qué sale,
qué sube y qué baja, y cuántas semanas lleva cada producto en el top (≈ vista del mes).
"""

import re
import unicodedata

from sqlalchemy.orm import Session

from app.core.errors import ResourceNotFoundError
from app.models.manual_rankings import ManualSurvey, ManualSurveyEntry
from app.repositories.manual_ranking_repo import ManualRankingRepository
from app.schemas.manual_rankings import (
    CategoryRankings,
    DroppedEntry,
    SurveyEntryOut,
    SurveyIn,
    SurveySummary,
    SurveyView,
)

WINDOW = 4  # relevamientos para "semanas en el top" (uno por semana ≈ un mes)
_ML_ID = re.compile(r"\b(ML[A-Z])-?(\d{5,})\b", re.IGNORECASE)


def match_key(title: str, url: str | None) -> str:
    """El ID de ML del enlace si lo hay (publicación o producto); si no, el título normalizado."""
    if url and (m := _ML_ID.search(url)):
        return f"{m.group(1).upper()}{m.group(2)}"
    plain = unicodedata.normalize("NFKD", title.lower())
    plain = "".join(ch for ch in plain if not unicodedata.combining(ch))
    return " ".join(re.sub(r"[^a-z0-9]+", " ", plain).split())[:300]


def summary(s: ManualSurvey, entries: int | None = None) -> SurveySummary:
    return SurveySummary(
        id=s.id,
        category_id=s.category_id,
        category_name=s.category_name,
        captured_at=s.captured_at,
        created_by=s.created_by,
        entries=len(s.entries) if entries is None else entries,
    )


def _keys(e: ManualSurveyEntry) -> set[str]:
    """Un producto se reconoce por su ID de ML o por su título: así coincide aunque una semana
    se haya cargado con enlace y otra sin."""
    return {e.match_key, match_key(e.title, None)}


def _find(e: ManualSurveyEntry, entries: list[ManualSurveyEntry]) -> ManualSurveyEntry | None:
    keys = _keys(e)
    return next((x for x in entries if keys & _keys(x)), None)


def build_view(history: list[ManualSurvey]) -> SurveyView:
    """Vista del relevamiento más nuevo de `history` (ordenado del más nuevo al más viejo)."""
    current, previous = history[0], (history[1] if len(history) > 1 else None)
    window = history[:WINDOW]
    entries = []
    for e in current.entries:
        before = _find(e, previous.entries) if previous else None
        if previous is None or before is None:
            movement = "new"
        elif before.position > e.position:
            movement = "up"
        elif before.position < e.position:
            movement = "down"
        else:
            movement = "same"
        entries.append(
            SurveyEntryOut(
                position=e.position,
                title=e.title,
                url=e.url,
                price=e.price,
                currency=e.currency,
                sold_approx=e.sold_approx,
                match_key=e.match_key,
                movement=movement,
                previous_position=before.position if before else None,
                previous_sold_approx=before.sold_approx if before else None,
                weeks_in_top=sum(1 for s in window if _find(e, s.entries) is not None),
                weeks_window=len(window),
            )
        )
    dropped = [
        DroppedEntry(title=e.title, url=e.url, previous_position=e.position)
        for e in (previous.entries if previous else [])
        if _find(e, current.entries) is None
    ]
    return SurveyView(
        survey=summary(current),
        previous=summary(previous) if previous else None,
        entries=entries,
        dropped=dropped,
    )


class ManualRankingService:
    def __init__(self, db: Session) -> None:
        self.repo = ManualRankingRepository(db)

    def latest_per_category(self) -> list[SurveySummary]:
        return [summary(s, n) for s, n in self.repo.latest_per_category()]

    def category(self, category_id: str) -> CategoryRankings:
        history = self.repo.history(category_id)
        return CategoryRankings(
            category_id=category_id,
            latest=build_view(history) if history else None,
            history=[summary(s) for s in history],
        )

    def add(self, data: SurveyIn, user: str) -> CategoryRankings:
        survey = ManualSurvey(
            category_id=data.category_id,
            category_name=data.category_name.strip(),
            created_by=user,
        )
        seen: set[str] = set()
        for e in data.entries:
            title = " ".join(e.title.split())
            url = e.url.strip() if e.url and e.url.strip() else None
            key = match_key(title, url)
            if key in seen:  # el mismo producto dos veces: queda el primer puesto
                continue
            seen.add(key)
            survey.entries.append(
                ManualSurveyEntry(
                    position=len(survey.entries) + 1,
                    title=title,
                    url=url,
                    price=e.price,
                    currency="ARS",
                    sold_approx=e.sold_approx,
                    match_key=key,
                )
            )
        self.repo.save(survey)
        return self.category(data.category_id)

    def remove(self, survey_id: int) -> None:
        survey = self.repo.get(survey_id)
        if survey is None:
            raise ResourceNotFoundError("Ese relevamiento ya no existe.")
        self.repo.delete(survey)

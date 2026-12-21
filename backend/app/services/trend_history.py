"""Tendencias semana a semana: qué entra, sube, baja, cambia de bloque y qué es oportunidad.

ML actualiza `/trends` una vez por semana y no ofrece historial: lo armamos con nuestras capturas.
Para comparar "semanas" se toma, hacia atrás, una captura cada ≥ 6 días (no la semana del
calendario, porque no sabemos qué día actualiza ML). Hasta 4 capturas ≈ un mes.
"""

from datetime import datetime, timedelta

from app.db.base import as_utc
from app.schemas.market import (
    TrendGroup,
    TrendHistoryOut,
    TrendKeyword,
    TrendLeft,
    TrendMovement,
)
from app.services.trend_curation import curate

MIN_GAP = timedelta(days=6)
WINDOW = 4


def weekly(snaps: list[tuple[datetime, list[TrendKeyword]]]) -> list[tuple[datetime, list]]:
    """De capturas (cualquier orden) se queda con una por semana, de la más nueva hacia atrás."""
    picked: list[tuple[datetime, list[TrendKeyword]]] = []
    for at, raw in sorted(snaps, key=lambda s: as_utc(s[0]), reverse=True):
        if not picked or as_utc(picked[-1][0]) - as_utc(at) >= MIN_GAP:
            picked.append((at, curate(raw)[0]))
        if len(picked) == WINDOW:
            break
    return picked


def movements(
    category_id: str | None, snaps: list[tuple[datetime, list[TrendKeyword]]]
) -> TrendHistoryOut:
    weeks = weekly(snaps)
    if not weeks:
        return TrendHistoryOut(category_id=category_id, weeks=[], terms=[], left=[])
    current = weeks[0][1]
    previous = {t.keyword: t for t in weeks[1][1]} if len(weeks) > 1 else None
    terms = []
    for t in current:
        before = previous.get(t.keyword) if previous is not None else None
        terms.append(
            TrendMovement(
                keyword=t.keyword,
                position=t.position,
                group=t.group,
                group_rank=t.group_rank,
                movement=_movement(t, before, previous is not None),
                previous_group=before.group if before else None,
                previous_rank=before.group_rank if before else None,
                weeks_in_list=sum(1 for _, ks in weeks if any(k.keyword == t.keyword for k in ks)),
                weeks_window=len(weeks),
                rising_streak=_streak(t.keyword, weeks, "growth"),
                opportunity=_is_opportunity(t, before, weeks),
            )
        )
    keys = {t.keyword for t in current}
    left = [
        TrendLeft(keyword=k.keyword, group=k.group, group_rank=k.group_rank)
        for k in (previous or {}).values()
        if k.keyword not in keys and k.group == "desired"
    ]
    return TrendHistoryOut(
        category_id=category_id,
        weeks=[at for at, _ in weeks],
        terms=terms,
        left=left,
    )


def _movement(t: TrendKeyword, before: TrendKeyword | None, has_previous: bool) -> str:
    if not has_previous:
        return "first"
    if before is None:
        return "new"
    if before.group != t.group:
        return "block"
    if before.group_rank > t.group_rank:
        return "up"
    return "down" if before.group_rank < t.group_rank else "same"


def _streak(keyword: str, weeks: list, group: TrendGroup) -> int:
    """Semanas seguidas (desde la actual hacia atrás) en ese bloque."""
    n = 0
    for _, ks in weeks:
        if any(k.keyword == keyword and k.group == group for k in ks):
            n += 1
        else:
            break
    return n


def _is_opportunity(t: TrendKeyword, before: TrendKeyword | None, weeks: list) -> bool:
    """Señal temprana: pasó de "en alza" a "más buscado", o lleva 2+ semanas seguidas en alza."""
    if before is not None and before.group == "growth" and t.group == "desired":
        return True
    return t.group == "growth" and _streak(t.keyword, weeks, "growth") >= 2

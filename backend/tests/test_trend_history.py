"""Tendencias semana a semana con las capturas guardadas."""

from datetime import UTC, datetime, timedelta

from app.schemas.market import TrendKeyword
from app.services.trend_history import movements, weekly

T0 = datetime(2026, 12, 1, 12, tzinfo=UTC)


def snap(days: float, terms: dict[int, str]):
    return (
        T0 + timedelta(days=days),
        [TrendKeyword(position=p, keyword=k) for p, k in terms.items()],
    )


def by_kw(out):
    return {t.keyword: t for t in out.terms}


def test_weekly_keeps_one_capture_per_week_newest_first():
    snaps = [snap(0, {11: "a"}), snap(2, {11: "b"}), snap(7, {11: "c"}), snap(14, {11: "d"})]
    picked = weekly(snaps)
    # Del 14 se salta al 7 (≥ 6 días) y luego al 0; el del día 2 queda a sólo 5 días del 7.
    assert [at for at, _ in picked] == [snaps[3][0], snaps[2][0], snaps[0][0]]


def test_first_capture_has_no_movements():
    out = movements(None, [snap(0, {11: "notebook", 1: "ajolote"})])
    assert {t.movement for t in out.terms} == {"first"} and out.left == []
    assert len(out.weeks) == 1


def test_up_down_new_block_change_and_left():
    last_week = snap(0, {1: "pileta", 11: "notebook", 12: "heladera", 13: "celulares"})
    this_week = snap(7, {11: "pileta", 12: "celulares", 13: "notebook", 14: "freidora"})
    out = movements("MLA1", [last_week, this_week])
    t = by_kw(out)
    assert t["celulares"].movement == "up" and t["celulares"].previous_rank == 3
    assert t["notebook"].movement == "down"
    assert t["freidora"].movement == "new"
    # Pasó de "en alza" a "más buscado": cambio de bloque y oportunidad temprana.
    assert t["pileta"].movement == "block" and t["pileta"].previous_group == "growth"
    assert t["pileta"].opportunity
    assert [x.keyword for x in out.left] == ["heladera"]
    assert t["notebook"].weeks_in_list == 2 and t["notebook"].weeks_window == 2


def test_rising_two_weeks_in_a_row_is_an_opportunity():
    out = movements(None, [snap(0, {2: "ajolote"}), snap(7, {3: "ajolote", 4: "conejo"})])
    t = by_kw(out)
    assert t["ajolote"].rising_streak == 2 and t["ajolote"].opportunity
    assert t["conejo"].rising_streak == 1 and not t["conejo"].opportunity


def test_history_endpoint_reads_saved_captures_without_calls(client, ml_api, store_token):
    store_token()
    ml_api.add("/trends/MLA", [{"keyword": "notebook"}])
    client.get("/api/v1/mercadolibre/trends")
    calls = len(ml_api.calls)
    r = client.get("/api/v1/mercadolibre/trends/history").json()
    assert len(ml_api.calls) == calls  # 0 llamadas
    assert r["terms"][0]["keyword"] == "notebook" and r["terms"][0]["movement"] == "first"

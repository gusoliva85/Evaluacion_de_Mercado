from decimal import Decimal

from app.schemas.market import Listing
from app.services.stats import price_stats


def L(price, currency="ARS"):
    return Listing(source="t", entity_type="ITEM", id=f"X{price}", price=price, currency=currency)


def test_stats_empty():
    s = price_stats([])
    assert s.count == 0 and s.currency is None


def test_stats_basic_and_ignores_other_currency():
    s = price_stats(
        [
            L(100),
            L(200),
            L(300),
            L(400),
            L(5, "USD"),
            Listing(source="t", entity_type="ITEM", id="sinprecio"),
        ]
    )
    assert s.currency == "ARS"
    assert s.count == 4
    assert (s.min, s.max) == (Decimal(100), Decimal(400))
    assert s.median == Decimal("250.00")
    assert s.p25 == Decimal("175.00") and s.p75 == Decimal("325.00")


def test_stats_single_value():
    s = price_stats([L(99)])
    assert s.p25 == s.p75 == s.median == Decimal("99.00")

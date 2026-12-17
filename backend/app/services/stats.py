"""Funciones puras de estadística de precios (fáciles de testear, sin I/O)."""

from collections import Counter
from decimal import ROUND_HALF_UP, Decimal
from statistics import mean, median, quantiles

from app.schemas.market import Listing, PriceStats

CENT = Decimal("0.01")


def _q(v: float | Decimal) -> Decimal:
    return Decimal(str(v)).quantize(CENT, rounding=ROUND_HALF_UP)


def price_stats(listings: list[Listing]) -> PriceStats:
    """Estadísticas sobre la moneda predominante (no se mezclan ARS con USD)."""
    priced = [x for x in listings if x.price is not None and x.currency]
    if not priced:
        return PriceStats(count=0, currency=None)
    currency = Counter(x.currency for x in priced).most_common(1)[0][0]
    values = sorted(x.price for x in priced if x.currency == currency)
    stats = PriceStats(
        count=len(values),
        currency=currency,
        min=values[0],
        max=values[-1],
        mean=_q(mean(values)),
        median=_q(median(values)),
    )
    if len(values) >= 2:
        q1, _, q3 = quantiles(values, n=4, method="inclusive")
        stats.p25, stats.p75 = _q(q1), _q(q3)
    else:
        stats.p25 = stats.p75 = values[0]
    return stats

"""Cuánto tiempo se reutiliza una respuesta guardada antes de volver a pedirla a ML.

Criterio: cada dato se pide con la frecuencia con la que realmente cambia.
"""

import re
from datetime import timedelta

NEGATIVE_TTL = timedelta(hours=24)  # 403/404: no insistir con lo bloqueado

_RULES: list[tuple[re.Pattern[str], timedelta]] = [
    (re.compile(r"^/sites/[A-Z]{3}/categories$"), timedelta(days=7)),
    (re.compile(r"^/categories/"), timedelta(days=7)),
    (re.compile(r"^/trends/"), timedelta(hours=24)),  # ML las actualiza semanalmente
    (re.compile(r"^/highlights/"), timedelta(hours=6)),
    (re.compile(r"^/products/"), timedelta(hours=24)),
    (re.compile(r"^/items"), timedelta(hours=6)),
    (re.compile(r"^/sites/[A-Z]{3}/search"), timedelta(hours=6)),
    # Qué tipo de producto es una búsqueda: casi no cambia.
    (re.compile(r"^/sites/[A-Z]{3}/domain_discovery/"), timedelta(days=30)),
]
DEFAULT_TTL = timedelta(hours=6)


def ttl_for(path: str, status_code: int) -> timedelta:
    if status_code >= 400:
        return NEGATIVE_TTL
    for pattern, ttl in _RULES:
        if pattern.search(path):
            return ttl
    return DEFAULT_TTL

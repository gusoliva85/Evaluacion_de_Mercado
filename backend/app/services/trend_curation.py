"""Curado de las tendencias de búsqueda de Mercado Libre.

`/trends` devuelve lo que la gente tipea, tal cual: con errores ("´lavarropas", "play5."),
búsquedas de navegación ("buscar", "ingresa a mi cuenta") o de tiendas ("samsung tienda
oficial", "fravega chile"). Esas no describen un producto y ensucian "lo más buscado".

Acá se limpian los términos y se descartan los que no son productos, SIN tocar la posición
original de ML: el bloque (crecimiento / más deseadas / populares) sale de esa posición.
"""

import re

from app.schemas.market import DiscardedTrend, TrendGroup, TrendKeyword

# Caracteres que se cuelan al tipear y no cambian la búsqueda.
_STRAY = re.compile(r"[´`'\"!¡¿?{}\[\]()<>*#$%^~|\\]")
_EDGE_PUNCT = " .,;:/-_+&"
# Palabras sueltas que quedan colgando al final ("microondas y").
_TRAILING_WORDS = {"y", "o", "de", "del", "la", "el", "para", "con", "en", "a"}

# Búsquedas de navegación: no son productos.
_NAVIGATION = {
    "buscar",
    "busqueda",
    "búsqueda",
    "mec",
    "ingresa a mi cuenta",
    "ingresar a mi cuenta",
    "mi cuenta",
    "mis compras",
    "compras",
    "ofertas",
    "envio gratis",
    "envío gratis",
    "vender",
    "ayuda",
}
_MARKETPLACE = re.compile(r"\bme?r?c?a?do\s*libre\b|\bmercadolibre\b|\bmercado\s*pago\b")
_STORE = re.compile(r"\btienda(s)?\b|\bstore\b|\bshop\b")
# Otras cadenas de venta: el término busca el comercio, no un producto.
_OTHER_RETAILERS = re.compile(
    r"\b(fravega|frávega|garbarino|musimundo|cetrogar|megatone|coppel|temu|shein|aliexpress"
    r"|amazon|falabella|ripley)\b"
)
# Animales vivos (criaderos): no es un producto que se pueda comprar o importar.
_LIVE_ANIMALS = re.compile(r"\bcriaderos?\b")


def clean_keyword(raw: str) -> str:
    s = _STRAY.sub(" ", raw.lower()).replace(",", " ")
    words = s.split()
    while words and words[-1].strip(_EDGE_PUNCT) in _TRAILING_WORDS:
        words.pop()
    return " ".join(words).strip(_EDGE_PUNCT)


def discard_reason(keyword: str) -> str | None:
    """Motivo para descartar un término ya limpio, o None si parece un producto."""
    if len(keyword) < 2:
        return "Término vacío"
    if keyword in _NAVIGATION:
        return "Búsqueda de navegación, no de un producto"
    if _MARKETPLACE.search(keyword):
        return "Busca el sitio, no un producto"
    if _STORE.search(keyword):
        return "Busca una tienda, no un producto"
    if _OTHER_RETAILERS.search(keyword):
        return "Busca otro comercio, no un producto"
    if _LIVE_ANIMALS.search(keyword):
        return "Busca animales vivos, no un producto"
    return None


def curate(raw: list[TrendKeyword]) -> tuple[list[TrendKeyword], list[DiscardedTrend]]:
    """Limpia, descarta lo que no es producto, quita repetidos y numera dentro de cada bloque."""
    kept: list[TrendKeyword] = []
    discarded: list[DiscardedTrend] = []
    seen: set[str] = set()
    ranks: dict[TrendGroup, int] = {}
    for t in sorted(raw, key=lambda k: k.position):
        kw = clean_keyword(t.keyword)
        reason = discard_reason(kw)
        if reason is None and kw in seen:
            reason = "Repetido"
        if reason:
            discarded.append(DiscardedTrend(position=t.position, keyword=t.keyword, reason=reason))
            continue
        seen.add(kw)
        rank = ranks[t.group] = ranks.get(t.group, 0) + 1
        kept.append(TrendKeyword(position=t.position, keyword=kw, url=t.url, group_rank=rank))
    return kept, discarded


def in_group(terms: list[TrendKeyword], group: TrendGroup) -> list[TrendKeyword]:
    return [t for t in terms if t.group == group]


def most_searched(terms: list[TrendKeyword], limit: int) -> list[TrendKeyword]:
    """Lo más buscado = bloque "más deseadas". Si ML devolvió una lista corta sin ese bloque,
    se usa lo que haya (cada término conserva su bloque real para mostrarlo bien)."""
    desired = in_group(terms, "desired")
    return (desired or terms)[:limit]

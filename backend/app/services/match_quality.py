"""¿El producto que trajo una búsqueda es lo que la gente buscaba? (funciones puras).

La lista "lo más pedido" sale de buscar cada término en el catálogo de ML, y a veces vuelve
otra cosa: "iphone 15" → un cargador, "samsung s23 ultra" → una funda. Estas reglas marcan
esos casos como *posible coincidencia dudosa* para que la pantalla lo avise. Es una
heurística: marca lo evidente y deja pasar lo ambiguo (p. ej. "notebook" → cuaderno).
"""

import re
import unicodedata

from app.schemas.market import CatalogProduct

# Palabras que no identifican el producto buscado.
_STOPWORDS = {
    "de",
    "del",
    "la",
    "el",
    "los",
    "las",
    "y",
    "o",
    "para",
    "con",
    "sin",
    "en",
    "a",
    "un",
    "una",
    "tienda",
    "oficial",
    "original",
    "nuevo",
    "nueva",
    "hombre",
    "mujer",
    "ninos",
    "nino",
    "nina",
}
# Si el producto empieza con una de estas y el término no la menciona, es un accesorio.
_ACCESSORIES = {
    "funda",
    "fundas",
    "cargador",
    "control",
    "protector",
    "cable",
    "repuesto",
    "soporte",
    "estuche",
    "vidrio",
    "templado",
    "film",
    "carcasa",
    "adaptador",
    "case",
    "correa",
    "malla",
}
_YEAR = re.compile(r"^(19|20)\d\d$")


def _norm(text: str) -> str:
    text = unicodedata.normalize("NFKD", text.lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", text).strip()


def _tokens(text: str) -> list[str]:
    return [t for t in _norm(text).split() if t not in _STOPWORDS and not _YEAR.match(t)]


def _present(token: str, words: set[str]) -> bool:
    if token in words:
        return True
    singular = token[:-2] if token.endswith("es") else token[:-1] if token.endswith("s") else token
    return len(singular) > 3 and any(w.startswith(singular) for w in words)


def _is_model_code(token: str) -> bool:
    return bool(re.search(r"[a-z]", token) and re.search(r"\d", token))


def match_warning(term: str, product: CatalogProduct) -> str | None:
    """Motivo por el que el producto quizá no sea lo buscado, o None si parece coincidir."""
    wanted = _tokens(term)
    if not wanted:
        return None
    parts = [product.name, product.brand, product.model, product.family_name]
    haystack = " ".join(p for p in parts if p)
    words = set(_norm(haystack).split())
    name_words = _norm(product.name).split()

    first = name_words[0] if name_words else ""
    if first in _ACCESSORIES and not _present(first, set(_norm(term).split())):
        return f"Es un accesorio ({first}), no el producto buscado"

    missing = [t for t in wanted if not _present(t, words)]
    if len(missing) == len(wanted):
        return f"El producto no menciona «{term.strip(' ,')}»"
    # Un sustantivo genérico puede faltar ("zapatillas" en "adidas Alphaedge"); un modelo, no.
    for t in missing:
        if _is_model_code(t):
            return f"No menciona el modelo «{t}»"
    return None

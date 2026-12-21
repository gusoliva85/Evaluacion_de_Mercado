"""Elegir el tipo de producto (dominio de ML) de cada búsqueda.

El buscador de catálogo de ML (/products/search) busca sólo por texto en el nombre: para
"notebook" trae libros llamados "Notebook - Pastel5". El predictor de dominios
(/sites/MLA/domain_discovery/search) dice qué tipos de producto son probables, pero su orden no es
confiable (respuestas reales del 2026-12-21):
  - "notebook" → 1.º Cuadernos, 3.º Notebooks.
  - "aire acondicionado" → 1.º Rejillas de aire acondicionado para vehículos,
    3.º Aires acondicionados.
  - "lavarropas" → la categoría "Lavarropas" es la de juguete: hay que mirar el nombre del dominio.

Reglas, en orden:
  1. El dominio cuyo nombre contiene más palabras de la búsqueda y menos palabras de más.
  2. Si ninguno la nombra, el de otra búsqueda de la misma lista contenida en esta
     ("aire acondicionado" → "aire acondicionado inverter").
  3. Si la búsqueda nombra un modelo (tiene un número: "iphone 17", "playstation 5"), la primera
     predicción de ML: por texto, "iphone 17" trae 15 fundas de 20 y "nokia 1100", libros.
  4. Si no, se busca por texto y se prefieren los resultados del primer dominio predicho que
     aparezca ("iphone 17" → celulares antes que fundas).
"""

import re
import unicodedata

from app.schemas.market import DomainPrediction

_WORD = re.compile(r"[a-z0-9]+")
_STOP = {"de", "del", "la", "el", "los", "las", "y", "e", "o", "para", "con", "sin", "en", "a"}


def _plain(text: str) -> str:
    text = unicodedata.normalize("NFKD", text.lower())
    return "".join(c for c in text if not unicodedata.combining(c))


def _forms(word: str) -> frozenset[str]:
    """La palabra y sus formas sin plural ("celulares" → celulare, celular)."""
    out = {word}
    if len(word) > 3 and word.endswith("s"):
        out.add(word[:-1])
        if word.endswith("es"):
            out.add(word[:-2])
    return frozenset(out)


def words(text: str) -> list[frozenset[str]]:
    return [_forms(w) for w in _WORD.findall(_plain(text)) if w not in _STOP]


def _score(keyword: str, name: str | None) -> tuple[int, float]:
    """(palabras de la búsqueda que el nombre contiene, qué parte del nombre son esas palabras)."""
    if not name:
        return 0, 0.0
    target = words(name)
    flat = set().union(*target) if target else set()
    wanted = [w for w in words(keyword) if not any(f.isdigit() for f in w)]
    hits = sum(1 for w in wanted if w & flat)
    useful = sum(1 for t in target if any(t & w for w in wanted))
    return hits, (useful / len(target)) if target else 0.0


def pick_domain(keyword: str, predictions: list[DomainPrediction]) -> DomainPrediction | None:
    """Regla 1. None si ninguna predicción nombra la búsqueda."""
    best: DomainPrediction | None = None
    best_score = (0, 0.0)
    for p in predictions:
        score = _score(keyword, p.domain_name or p.category_name)
        if score[0] and score > best_score:  # empate: gana la que ML puso antes
            best, best_score = p, score
    return best


def is_generic(keyword: str, domain: DomainPrediction | None) -> bool:
    """La búsqueda es el nombre del tipo de producto ("celulares", "notebook", "heladera"): no
    dice qué modelo. Buscarla en el catálogo trae fichas que tienen esa palabra en el nombre
    ("Celulares LG", "Celulares Doogee B10"), no las más pedidas: no se muestran como productos."""
    if domain is None or _has_model(keyword):
        return False
    wanted = words(keyword)
    hits, _ = _score(keyword, domain.domain_name or domain.category_name)
    return bool(wanted) and hits == len(wanted)


def resolve_domains(
    predictions: dict[str, list[DomainPrediction]],
) -> dict[str, DomainPrediction | None]:
    """Reglas 1 a 3 para todas las búsquedas de una lista."""
    chosen = {kw: pick_domain(kw, preds) for kw, preds in predictions.items()}
    for kw in predictions:
        if chosen[kw]:
            continue
        mine = set(words(kw))
        related = [
            other
            for other, dom in chosen.items()
            if dom and other != kw and words(other) and set(words(other)) <= mine
        ]
        if related:
            chosen[kw] = chosen[max(related, key=lambda o: len(words(o)))]
        elif predictions[kw] and _has_model(kw):
            chosen[kw] = predictions[kw][0]
    return chosen


def _has_model(keyword: str) -> bool:
    """ "iphone 17", "samsung s23": nombran un modelo; el predictor de ML acierta el tipo."""
    return any(any(c.isdigit() for c in w) for w in _WORD.findall(_plain(keyword)))


def prefer_predicted[T](found: list[T], predictions: list[DomainPrediction], domain_of) -> list[T]:
    """Regla 4: los resultados del primer dominio predicho (en el orden de ML) que tenga alguno;
    si ninguno tiene, todos."""
    for p in predictions:
        inside = [f for f in found if domain_of(f) == p.domain_id]
        if inside:
            return inside
    return found

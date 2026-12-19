"""Público objetivo de un producto a partir de atributos del catálogo de ML (funciones puras)."""

from app.schemas.market import CatalogProduct

AUDIENCES = ["Hombre", "Mujer", "Niños", "Bebés", "Unisex", "General"]


def audience_of(product: CatalogProduct) -> str:
    attrs = {a.id: (a.value or "").lower() for a in product.attributes}
    age = attrs.get("AGE_GROUP", "")
    gender = attrs.get("GENDER", "")
    if "beb" in age or "beb" in gender:
        return "Bebés"
    if "niñ" in age or "niñ" in gender or "infant" in age or attrs.get("IS_INFANT") == "sí":
        return "Niños"
    if "hombre" in gender or "masculino" in gender:
        return "Hombre"
    if "mujer" in gender or "femenino" in gender:
        return "Mujer"
    if "unisex" in gender or "sin género" in gender:
        return "Unisex"
    return "General"

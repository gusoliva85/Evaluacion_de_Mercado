"""Prueba ÚNICA contra la API real de Mercado Libre.

Hace como máximo ~9 llamadas (1 por segundo, SIN reintentos) y guarda cada respuesta cruda en
backend/data/ml_samples/<fecha>/ para ajustar el código offline, sin volver a consultar ML.
Para cargarlas en la caché de la aplicación: `uv run python -m scripts.import_samples`.

Uso (desde backend/, con la cuenta ya conectada en la pantalla Conexión):
    uv run python -m scripts.ml_probe [--category MLA1051] [--q "auriculares bluetooth"]
"""

import argparse
import json
import time
from datetime import datetime
from pathlib import Path

import httpx

from app.core.config import BACKEND_DIR, get_settings
from app.core.errors import AppError
from app.db.session import SessionLocal
from app.services.auth_service import MercadoLibreAuthService

PAUSE_SECONDS = 1.0


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--category", default="MLA1051", help="Categoría a probar (def.: Celulares)")
    ap.add_argument("--q", default="auriculares bluetooth", help="Término de búsqueda de prueba")
    args = ap.parse_args()

    settings = get_settings()
    site, cat = settings.ml_site_id, args.category
    out_dir = BACKEND_DIR / "data" / "ml_samples" / datetime.now().strftime("%Y%m%d_%H%M%S")
    out_dir.mkdir(parents=True, exist_ok=True)

    with httpx.Client(headers={"User-Agent": "evaluacion-mercado/0.1 (uso interno)"}) as http:
        db = SessionLocal()
        try:
            token = MercadoLibreAuthService(db, settings, http).get_access_token()
            db.commit()
        except AppError as exc:
            raise SystemExit(f"No se hizo ninguna llamada: {exc.message}") from None
        finally:
            db.close()

        results: list[tuple[str, int | str]] = []
        n = 0

        def call(name: str, path: str, params: dict | None = None):
            nonlocal n
            n += 1
            if n > 1:
                time.sleep(PAUSE_SECONDS)
            try:
                r = http.get(
                    f"{settings.ml_api_base_url}{path}",
                    params=params,
                    headers={"Authorization": f"Bearer {token}"},
                    timeout=20,
                )
                status: int | str = r.status_code
                try:
                    body = r.json()
                except ValueError:
                    body = {"raw": r.text[:2000]}
            except httpx.HTTPError as exc:
                status, body = f"ERROR {exc.__class__.__name__}", None
            _save(
                out_dir / f"{n:02d}_{name}.json",
                {"path": path, "params": params, "status": status, "body": body},
            )
            results.append((f"{path} {params or ''}", status))
            return body if status == 200 else None

        call("categories", f"/sites/{site}/categories")
        call("category_detail", f"/categories/{cat}")
        hl = call("highlights", f"/highlights/{site}/category/{cat}")
        call("trends_general", f"/trends/{site}")
        call("trends_category", f"/trends/{site}/{cat}")
        call("search_listings", f"/sites/{site}/search", {"q": args.q, "limit": 5})
        call(
            "search_catalog",
            "/products/search",
            {"status": "active", "site_id": site, "q": args.q, "limit": 5},
        )

        content = (hl or {}).get("content", []) if isinstance(hl, dict) else []
        item_ids = [c["id"] for c in content if str(c.get("type")).upper() == "ITEM"][:3]
        product_ids = [c["id"] for c in content if str(c.get("type")).upper() != "ITEM"][:1]
        if item_ids:
            call("items_bulk", "/items/bulk", {"ids": ",".join(item_ids)})
        if product_ids:
            call("product_detail", f"/products/{product_ids[0]}")

    _save(out_dir / "00_resumen.json", [{"llamada": k, "status": v} for k, v in results])
    print(f"\n{len(results)} llamadas. Respuestas guardadas en: {out_dir}\n")
    for k, v in results:
        mark = "OK " if v == 200 else "XX "
        print(f"  {mark}{v!s:>4}  {k}")


def _save(path: Path, data) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()

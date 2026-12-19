"""Carga en la caché local (tabla api_responses) las respuestas guardadas por scripts.ml_probe.

No hace NINGUNA llamada a Mercado Libre.

Uso (desde backend/):
    uv run python -m scripts.import_samples              # la carpeta más reciente
    uv run python -m scripts.import_samples 20261218_233341
"""

import json
import sys
from datetime import datetime

from app.connectors.mercadolibre.constants import SOURCE
from app.connectors.mercadolibre.http import cache_key
from app.core.config import BACKEND_DIR
from app.db.session import SessionLocal
from app.repositories.api_cache_repo import ApiCacheRepository

SAMPLES = BACKEND_DIR / "data" / "ml_samples"


def main() -> None:
    folders = sorted(p for p in SAMPLES.iterdir() if p.is_dir()) if SAMPLES.exists() else []
    if not folders:
        raise SystemExit(f"No hay muestras en {SAMPLES}")
    folder = SAMPLES / sys.argv[1] if len(sys.argv) > 1 else folders[-1]
    # El nombre de la carpeta es la hora local de la captura.
    fetched_at = datetime.strptime(folder.name, "%Y%m%d_%H%M%S").astimezone()

    db = SessionLocal()
    repo = ApiCacheRepository(db)
    imported = 0
    try:
        for f in sorted(folder.glob("[0-9][0-9]_*.json")):
            if f.name.startswith("00_"):
                continue
            data = json.loads(f.read_text(encoding="utf-8"))
            status = data.get("status")
            if not isinstance(status, int):
                continue
            params = data.get("params") or {}
            repo.put(
                SOURCE,
                cache_key(data["path"], params),
                data["path"],
                params,
                status,
                data["body"],
                fetched_at=fetched_at,
            )
            imported += 1
            print(f"  {status}  {data['path']} {params or ''}")
    finally:
        db.close()
    print(f"\n{imported} respuestas importadas desde {folder.name} (0 llamadas a ML).")


if __name__ == "__main__":
    main()

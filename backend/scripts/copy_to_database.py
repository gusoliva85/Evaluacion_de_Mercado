"""Copia la base local (SQLite) a la base de producción (Postgres), sin llamar a Mercado Libre.

Lleva todo lo descargado (caché de respuestas, categorías, capturas, contador de llamadas) y
la conexión con ML (tokens cifrados: producción debe usar la MISMA TOKEN_ENCRYPTION_KEY).

Uso (desde backend/, con DATABASE_URL de Postgres en backend/.env):
    uv run python -m scripts.copy_to_database            # no pisa tablas que ya tengan datos
    uv run python -m scripts.copy_to_database --replace  # reemplaza el contenido destino

La URL de destino nunca se imprime.
"""

import argparse
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import DateTime, Integer, delete, func, select, text

import app.models  # noqa: F401
from app.core.config import BACKEND_DIR, get_settings
from app.db.base import Base
from app.db.migrate import upgrade
from app.db.session import build_engine

# No se copian: autorizaciones a medio hacer y el registro de intentos de login.
SKIP = {"oauth_pending_authorizations", "login_attempts", "alembic_version"}
CHUNK = 500


def _fix_row(table, row: dict) -> dict:
    # SQLite guarda las fechas sin zona; en esta app siempre son UTC.
    for col in table.columns:
        value = row.get(col.name)
        if isinstance(col.type, DateTime) and isinstance(value, datetime) and value.tzinfo is None:
            row[col.name] = value.replace(tzinfo=UTC)
    return row


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--source", type=Path, default=BACKEND_DIR / "data" / "app.db")
    parser.add_argument("--replace", action="store_true", help="vaciar y reemplazar destino")
    args = parser.parse_args()

    target_url = get_settings().database_url
    if target_url.startswith("sqlite"):
        raise SystemExit("DATABASE_URL en backend/.env tiene que ser la base Postgres de destino.")
    if not args.source.exists():
        raise SystemExit(f"No existe la base local {args.source}")

    print("1/3 Aplicando migraciones en destino…")
    upgrade(target_url)

    source = build_engine(f"sqlite:///{args.source}")
    target = build_engine(target_url)
    tables = [t for t in Base.metadata.sorted_tables if t.name not in SKIP]

    print("2/3 Copiando tablas…")
    with source.connect() as src, target.begin() as dst:
        if args.replace:
            for table in reversed(tables):
                dst.execute(delete(table))
        for table in tables:
            existing = dst.scalar(select(func.count()).select_from(table))
            if existing:
                print(f"   {table.name}: ya tiene {existing} filas, se deja como está")
                continue
            rows = [_fix_row(table, dict(r._mapping)) for r in src.execute(select(table))]
            for i in range(0, len(rows), CHUNK):
                dst.execute(table.insert(), rows[i : i + CHUNK])
            print(f"   {table.name}: {len(rows)} filas")

        print("3/3 Ajustando contadores de ids…")
        if target.dialect.name == "postgresql":
            for table in tables:
                pk = list(table.primary_key.columns)
                if len(pk) == 1 and isinstance(pk[0].type, Integer):
                    t, c = table.name, pk[0].name  # nombres de nuestros modelos
                    seq = f"pg_get_serial_sequence('{t}', '{c}')"
                    top = f"COALESCE((SELECT MAX({c}) FROM {t}), 0) + 1"
                    dst.execute(text(f"SELECT setval({seq}, {top}, false)"))
    print("Listo. No se hizo ninguna llamada a Mercado Libre.")


if __name__ == "__main__":
    main()

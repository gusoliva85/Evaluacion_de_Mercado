"""Genera la línea de AUTH_USERS para un usuario. La contraseña se escribe oculta y no se guarda.

Uso (desde backend/):
    uv run python -m scripts.hash_password gustavo

Imprime `usuario:hash`. Para dos usuarios, unir las líneas con `;` en AUTH_USERS.
"""

import getpass
import sys

from app.core.passwords import hash_password

MIN_LENGTH = 10


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Uso: uv run python -m scripts.hash_password <usuario>")
    user = sys.argv[1].strip().lower()
    if not user.isascii() or not user.replace("_", "").replace("-", "").isalnum():
        raise SystemExit("El usuario sólo puede tener letras, números, guion y guion bajo.")
    password = getpass.getpass(f"Contraseña para {user} (mínimo {MIN_LENGTH} caracteres): ")
    if len(password) < MIN_LENGTH:
        raise SystemExit("Contraseña demasiado corta.")
    if getpass.getpass("Repetila: ") != password:
        raise SystemExit("No coinciden.")
    print(f"{user}:{hash_password(password)}")


if __name__ == "__main__":
    main()

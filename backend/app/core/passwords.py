"""Hash de contraseñas con PBKDF2-SHA256 (biblioteca estándar, sin dependencias nativas).

Formato: pbkdf2_sha256.<iteraciones>.<sal hex>.<hash hex>
(sin "$" a propósito: el shell y algunos paneles lo interpretan como variable).
"""

import hashlib
import hmac
import secrets

ALGORITHM = "pbkdf2_sha256"
ITERATIONS = 600_000


def hash_password(password: str, iterations: int = ITERATIONS) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, iterations)
    return f"{ALGORITHM}.{iterations}.{salt.hex()}.{digest.hex()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        algorithm, iterations, salt, expected = encoded.split(".")
        if algorithm != ALGORITHM:
            return False
        digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode(), bytes.fromhex(salt), int(iterations)
        )
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(digest.hex(), expected)


# Para comparar en tiempo parecido cuando el usuario no existe (no revelar usuarios válidos).
DUMMY_HASH = hash_password("no-es-una-clave", iterations=ITERATIONS)

"""Cifrado simétrico de secretos en reposo (tokens OAuth)."""

from cryptography.fernet import Fernet, InvalidToken

from app.core.errors import ConfigurationError


class TokenCipher:
    def __init__(self, key: str) -> None:
        if not key:
            raise ConfigurationError(
                "Falta TOKEN_ENCRYPTION_KEY en backend/.env. Ver documentacion/DOCUMENTACION.md."
            )
        try:
            self._fernet = Fernet(key.encode())
        except (ValueError, TypeError) as exc:
            raise ConfigurationError("TOKEN_ENCRYPTION_KEY no es una clave Fernet válida.") from exc

    def encrypt(self, value: str) -> str:
        return self._fernet.encrypt(value.encode()).decode()

    def decrypt(self, value: str) -> str:
        try:
            return self._fernet.decrypt(value.encode()).decode()
        except InvalidToken as exc:
            raise ConfigurationError(
                "No se pudo descifrar un token guardado (¿cambió TOKEN_ENCRYPTION_KEY?). "
                "Volvé a conectar la cuenta de Mercado Libre."
            ) from exc

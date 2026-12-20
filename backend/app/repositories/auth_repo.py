from datetime import datetime, timedelta

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.db.base import utcnow
from app.models import OAuthPendingAuthorization, OAuthToken


class AuthRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_token(self, provider: str, lock: bool = False) -> OAuthToken | None:
        q = select(OAuthToken).where(OAuthToken.provider == provider)
        if lock:
            q = q.with_for_update()  # SQLite lo ignora; Postgres bloquea la fila
        return self.db.scalar(q)

    def save_token(
        self,
        provider: str,
        *,
        access_token_enc: str,
        refresh_token_enc: str | None,
        expires_at: datetime,
        scope: str | None,
        external_user_id: str | None,
    ) -> OAuthToken:
        token = self.get_token(provider) or OAuthToken(provider=provider)
        token.access_token_enc = access_token_enc
        if refresh_token_enc is not None:
            token.refresh_token_enc = refresh_token_enc
        token.expires_at = expires_at
        token.scope = scope
        if external_user_id:
            token.external_user_id = external_user_id
        self.db.add(token)
        self.db.flush()
        return token

    def delete_token(self, provider: str) -> None:
        self.db.execute(delete(OAuthToken).where(OAuthToken.provider == provider))

    def add_pending(self, provider: str, state: str, verifier: str) -> None:
        self.db.add(
            OAuthPendingAuthorization(provider=provider, state=state, code_verifier=verifier)
        )
        self.db.flush()

    def pop_pending(self, state: str, max_age: timedelta) -> OAuthPendingAuthorization | None:
        # Limpieza de autorizaciones abandonadas.
        self.db.execute(
            delete(OAuthPendingAuthorization).where(
                OAuthPendingAuthorization.created_at < utcnow() - max_age
            )
        )
        pending = self.db.get(OAuthPendingAuthorization, state)
        if pending:
            self.db.delete(pending)
            self.db.flush()
        return pending

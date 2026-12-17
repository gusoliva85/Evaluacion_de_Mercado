"""Cliente HTTP de bajo nivel: autenticación, reintentos, renovación ante 401 y traducción de
errores HTTP a errores de dominio. No conoce endpoints concretos."""

import logging
import time
from typing import Any

import httpx

from app.connectors.base import TokenProvider
from app.core.config import Settings
from app.core.errors import (
    UpstreamError,
    UpstreamNotFoundError,
    UpstreamPermissionError,
    UpstreamRateLimitError,
)

log = logging.getLogger(__name__)

RETRYABLE = {429, 500, 502, 503, 504}


class MercadoLibreHttpClient:
    def __init__(
        self,
        settings: Settings,
        token_provider: TokenProvider,
        http: httpx.Client,
        sleep=time.sleep,
    ) -> None:
        self._settings = settings
        self._tokens = token_provider
        self._http = http
        self._sleep = sleep

    def get(self, path: str, params: dict[str, Any] | None = None) -> Any:
        url = f"{self._settings.ml_api_base_url}{path}"
        params = {k: v for k, v in (params or {}).items() if v is not None}
        refreshed = False
        attempt = 0

        while True:
            token = self._tokens.get_access_token()
            try:
                resp = self._http.get(
                    url,
                    params=params,
                    headers={"Authorization": f"Bearer {token}", "accept": "application/json"},
                    timeout=self._settings.ml_http_timeout_seconds,
                )
            except httpx.TransportError as exc:
                if attempt < self._settings.ml_max_retries:
                    attempt += 1
                    self._backoff(attempt, None)
                    continue
                raise UpstreamError(f"Error de red con Mercado Libre ({path}).") from exc

            status = resp.status_code
            if status < 400:
                return resp.json()

            if status == 401 and not refreshed:
                log.info("401 en %s: renovando token y reintentando una vez", path)
                self._tokens.force_refresh()
                refreshed = True
                continue

            if status in RETRYABLE and attempt < self._settings.ml_max_retries:
                attempt += 1
                self._backoff(attempt, resp.headers.get("retry-after"))
                continue

            raise self._to_domain_error(path, resp)

    def _backoff(self, attempt: int, retry_after: str | None) -> None:
        delay = 0.5 * (2 ** (attempt - 1))
        if retry_after and retry_after.isdigit():
            delay = max(delay, float(retry_after))
        self._sleep(min(delay, 10.0))

    @staticmethod
    def _to_domain_error(path: str, resp: httpx.Response) -> Exception:
        try:
            body = resp.json()
        except ValueError:
            body = {"raw": resp.text[:300]}
        details = {
            "path": path,
            "status": resp.status_code,
            "upstream_code": body.get("code") or body.get("error"),
            "upstream_message": body.get("message"),
        }
        status = resp.status_code
        if status in (401, 403):
            return UpstreamPermissionError(
                "Mercado Libre no permite esta consulta con los permisos actuales de la "
                "aplicación. Revisar scopes/permisos funcionales en DevCenter.",
                details,
            )
        if status == 404:
            return UpstreamNotFoundError("Recurso no encontrado en Mercado Libre.", details)
        if status == 429:
            return UpstreamRateLimitError(
                "Mercado Libre limitó la cantidad de consultas. Esperar y reintentar.", details
            )
        return UpstreamError("Mercado Libre devolvió un error inesperado.", details)

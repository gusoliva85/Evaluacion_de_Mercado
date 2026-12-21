"""Cliente HTTP de bajo nivel: caché local, autenticación, reintentos, renovación ante 401 y
traducción de errores HTTP a errores de dominio. No conoce endpoints concretos."""

import logging
import time
from collections.abc import Callable
from datetime import datetime, timedelta
from typing import Any
from urllib.parse import urlencode

import httpx

from app.connectors.base import CallBudget, ResponseCache, TokenProvider
from app.connectors.mercadolibre.cache_policy import ttl_for
from app.connectors.mercadolibre.constants import SOURCE
from app.core.config import Settings
from app.core.errors import (
    NotCachedError,
    UpstreamError,
    UpstreamNotFoundError,
    UpstreamPermissionError,
    UpstreamRateLimitError,
)
from app.db.base import utcnow

log = logging.getLogger(__name__)

RETRYABLE = {429, 500, 502, 503, 504}
NEGATIVE_CACHEABLE = {403, 404}


def cache_key(path: str, params: dict[str, Any]) -> str:
    return f"{path}?{urlencode(sorted(params.items()))}" if params else path


class MercadoLibreHttpClient:
    def __init__(
        self,
        settings: Settings,
        token_provider: TokenProvider,
        http: httpx.Client,
        sleep=time.sleep,
        cache: ResponseCache | None = None,
        ttl: Callable[[str, int], timedelta] = ttl_for,
        budget: CallBudget | None = None,
    ) -> None:
        self._settings = settings
        self._tokens = token_provider
        self._http = http
        self._sleep = sleep
        self._cache = cache
        self._ttl = ttl
        self._budget = budget
        # True = ignorar la caché y pedir a ML (botón "Actualizar").
        self.bypass_cache = False
        # True = responder SÓLO con lo guardado (aunque esté vencido); nunca llamar a ML.
        self.cache_only = False
        # Usar lo guardado aunque esté vencido; llamar sólo si no hay nada ("completar").
        self.stale_ok = False
        # Llamadas reales hechas a ML con este cliente (para espaciar lotes).
        self.calls_made = 0

    def get(self, path: str, params: dict[str, Any] | None = None) -> Any:
        return self.get_dated(path, params)[0]

    def get_dated(self, path: str, params: dict[str, Any] | None = None) -> tuple[Any, datetime]:
        """Como `get`, pero devuelve también cuándo se obtuvo el dato de ML (caché o ahora)."""
        params = {k: v for k, v in (params or {}).items() if v is not None}
        key = cache_key(path, params)

        if self._cache is not None and not self.bypass_cache:
            hit = self._cache.get(SOURCE, key)
            fresh = hit is not None and utcnow() - hit.fetched_at < self._ttl(path, hit.status_code)
            if hit and (fresh or self.cache_only or self.stale_ok):
                if hit.status_code < 400:
                    return hit.body, hit.fetched_at
                raise self._to_domain_error(
                    path,
                    hit.status_code,
                    hit.body,
                    {"cached": True, "fetched_at": hit.fetched_at.isoformat()},
                )

        if self.cache_only:
            raise NotCachedError("Dato todavía no descargado.", {"path": path})
        status, body = self._fetch(path, params)
        if self._cache is not None and (status < 400 or status in NEGATIVE_CACHEABLE):
            self._cache.put(SOURCE, key, path, params, status, body)
        if status < 400:
            return body, utcnow()
        raise self._to_domain_error(path, status, body)

    def _fetch(self, path: str, params: dict[str, Any]) -> tuple[int, Any]:
        url = f"{self._settings.ml_api_base_url}{path}"
        refreshed = False
        attempt = 0
        while True:
            token = self._tokens.get_access_token()
            if self._budget is not None:
                self._budget.consume(SOURCE)  # cada intento real cuenta, también reintentos
            self.calls_made += 1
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
            if status == 401 and not refreshed:
                log.info("401 en %s: renovando token y reintentando una vez", path)
                self._tokens.force_refresh()
                refreshed = True
                continue
            if status in RETRYABLE and attempt < self._settings.ml_max_retries:
                attempt += 1
                self._backoff(attempt, resp.headers.get("retry-after"))
                continue
            try:
                body = resp.json()
            except ValueError:
                body = {"raw": resp.text[:300]}
            return status, body

    def _backoff(self, attempt: int, retry_after: str | None) -> None:
        delay = 0.5 * (2 ** (attempt - 1))
        if retry_after and retry_after.isdigit():
            delay = max(delay, float(retry_after))
        self._sleep(min(delay, 10.0))

    @staticmethod
    def _to_domain_error(
        path: str, status: int, body: Any, extra: dict[str, Any] | None = None
    ) -> Exception:
        body = body if isinstance(body, dict) else {}
        details = {
            "path": path,
            "status": status,
            "upstream_code": body.get("code") or body.get("error"),
            "upstream_message": body.get("message"),
            **(extra or {}),
        }
        if status in (401, 403):
            return UpstreamPermissionError(
                "Mercado Libre no habilita este recurso para nuestra aplicación (permiso o "
                "política de acceso). Ver DOCUMENTACION.md §3.5.",
                details,
            )
        if status == 404:
            return UpstreamNotFoundError("Recurso no encontrado en Mercado Libre.", details)
        if status == 429:
            return UpstreamRateLimitError(
                "Mercado Libre limitó la cantidad de consultas. Esperar y reintentar.", details
            )
        return UpstreamError("Mercado Libre devolvió un error inesperado.", details)

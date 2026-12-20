"""Inyección de dependencias: único lugar donde se ensamblan conectores y servicios.
Los tests reemplazan estas funciones con `app.dependency_overrides`."""

from typing import Annotated

import httpx
from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.connectors.mercadolibre import MercadoLibreConnector, MercadoLibreHttpClient
from app.core.config import Settings, get_settings
from app.core.http import new_http_client
from app.db.session import get_db
from app.repositories.api_cache_repo import ApiCacheRepository
from app.services.auth_service import MercadoLibreAuthService
from app.services.call_budget import DailyCallBudget
from app.services.data_service import DataService
from app.services.demand_service import DemandService
from app.services.market_service import MarketService

DbDep = Annotated[Session, Depends(get_db)]
SettingsDep = Annotated[Settings, Depends(get_settings)]


def get_http_client(request: Request) -> httpx.Client:
    http = getattr(request.app.state, "http", None)
    if http is None:  # por si el entorno no ejecuta el lifespan (algunos serverless)
        http = request.app.state.http = new_http_client()
    return http


HttpDep = Annotated[httpx.Client, Depends(get_http_client)]


def get_ml_auth_service(db: DbDep, settings: SettingsDep, http: HttpDep) -> MercadoLibreAuthService:
    return MercadoLibreAuthService(db, settings, http)


AuthServiceDep = Annotated[MercadoLibreAuthService, Depends(get_ml_auth_service)]


def get_call_budget(db: DbDep, settings: SettingsDep) -> DailyCallBudget:
    return DailyCallBudget(db, settings.ml_daily_call_budget)


CallBudgetDep = Annotated[DailyCallBudget, Depends(get_call_budget)]


def get_ml_connector(
    db: DbDep, settings: SettingsDep, http: HttpDep, auth: AuthServiceDep
) -> MercadoLibreConnector:
    client = MercadoLibreHttpClient(
        settings,
        token_provider=auth,
        http=http,
        cache=ApiCacheRepository(db),
        budget=get_call_budget(db, settings),
    )
    return MercadoLibreConnector(client, site_id=settings.ml_site_id)


def get_market_service(
    db: DbDep,
    settings: SettingsDep,
    ml: Annotated[MercadoLibreConnector, Depends(get_ml_connector)],
) -> MarketService:
    return MarketService(db, settings, ml)


MarketServiceDep = Annotated[MarketService, Depends(get_market_service)]


def get_data_service(db: DbDep) -> DataService:
    return DataService(db)


DataServiceDep = Annotated[DataService, Depends(get_data_service)]


def get_demand_service(
    db: DbDep, ml: Annotated[MercadoLibreConnector, Depends(get_ml_connector)]
) -> DemandService:
    return DemandService(db, ml)


DemandServiceDep = Annotated[DemandService, Depends(get_demand_service)]

# Arquitectura del sistema

> Documento vivo. Si cambia una decisión de arquitectura, se actualiza acá **y** se agrega una entrada en la sección [Decisiones (ADR)](#7-decisiones-de-arquitectura-adr).

## 1. Visión

Plataforma privada (2 usuarios) de **investigación de mercado**:

1. Detectar qué se vende y qué se busca en **Mercado Libre Argentina** (rankings, tendencias, precios).
2. Buscar esos productos (o equivalentes) en **plataformas internacionales** (AliExpress, Alibaba, Temu, eBay…).
3. Estimar **costo puesto en Argentina, margen y riesgo**, y **recomendar** qué conviene traer y de dónde.

Es puramente informativa: no publica, no compra, no redistribuye datos.

## 2. Vista general

```
┌──────────────────────────┐        ┌───────────────────────────────────────────────────────┐
│  FRONTEND (React + Vite) │  HTTP  │                BACKEND (FastAPI)                       │
│                          │ /api/v1│                                                       │
│  features/  (pantallas)  ├───────►│  api/        rutas HTTP + validación + errores        │
│  api/       (cliente)    │  JSON  │    │                                                  │
│  components/ (UI común)  │        │  services/   casos de uso (lógica de negocio)         │
│  styles/    (tokens)     │        │    │            │                                     │
└──────────────────────────┘        │  connectors/  repositories/                           │
                                    │  (APIs externas) (acceso a BD)                        │
                                    │    │            │                                     │
                                    └────┼────────────┼─────────────────────────────────────┘
                                         ▼            ▼
                          Mercado Libre API      SQLite (dev) / PostgreSQL (prod)
                          AliExpress, eBay…      tokens cifrados, categorías, snapshots
                          (fases siguientes)
```

**Regla de oro:** el navegador **sólo** habla con nuestro backend. Credenciales, tokens y llamadas a marketplaces viven exclusivamente en el backend.

## 3. Backend

**Stack:** Python ≥ 3.12 · FastAPI · SQLAlchemy 2 · Alembic · httpx · pydantic-settings · cryptography (Fernet) · pytest · ruff · `uv` como gestor.

### 3.1 Capas y responsabilidades

```
backend/app/
├── main.py                  # create_app(): middlewares, handlers, routers, cliente HTTP compartido
├── core/                    # transversal, sin dependencias de negocio
│   ├── config.py            # Settings (ÚNICO lugar que lee variables de entorno)
│   ├── errors.py            # jerarquía de errores de dominio (AppError → status + code)
│   ├── security.py          # cifrado de tokens en reposo
│   └── logging.py
├── db/                      # engine, sesión, Base declarativa, helpers de fecha UTC
├── models/                  # tablas ORM (qué se persiste)
├── schemas/                 # DTOs Pydantic: contrato con el frontend + modelo de dominio común
├── connectors/              # ADAPTADORES a APIs externas (uno por marketplace)
│   ├── base.py              # contratos comunes (TokenProvider, …)
│   └── mercadolibre/
│       ├── oauth.py         # URLs y canje de tokens (sin estado)
│       ├── http.py          # cliente: auth, reintentos, 401→refresh, mapeo de errores
│       └── connector.py     # endpoints concretos → DTOs de dominio (normalización)
├── repositories/            # consultas a BD (sin lógica de negocio)
├── services/                # casos de uso; orquestan conectores + repositorios
└── api/
    ├── deps.py              # inyección de dependencias (ensambla servicios)
    ├── errors.py            # AppError → JSON {"error": {code, message, details}}
    └── v1/routes/           # endpoints HTTP finos (validan y delegan en services)
```

**Dirección de dependencias (nunca al revés):**

```
api → services → (connectors | repositories) → (schemas | models | core)
```

- `routes` no contienen lógica: validan parámetros y llaman a un servicio.
- `services` no conocen HTTP (ni `Request` ni status codes): lanzan `AppError`.
- `connectors` no conocen la BD; devuelven **DTOs de dominio** (`schemas/market.py`), nunca JSON crudo del marketplace.
- `repositories` no llaman a APIs externas.

### 3.2 Patrón conector (clave para crecer)

Cada marketplace es un **adaptador** que traduce su API a los mismos tipos de dominio (`Listing`, `TrendKeyword`, …). Agregar AliExpress = crear `connectors/aliexpress/` con la misma forma (`http.py`, `connector.py`, normalización) sin tocar servicios ni frontend existentes. Las particularidades (firma de AliExpress, OAuth de ML, App Token de Temu) quedan encapsuladas en su carpeta.

### 3.3 Autenticación con Mercado Libre

- OAuth 2.0 Authorization Code + **PKCE** + `state` de un solo uso (tabla `oauth_pending_authorizations`, vence a los 15 min).
- Tokens **cifrados** con Fernet (`TOKEN_ENCRYPTION_KEY`) en `oauth_tokens`.
- Renovación **preventiva** (5 min antes de `expires_at`) y **reactiva** (ante un 401, una sola vez).
- El refresh token es **rotativo y de un solo uso**: se persiste el nuevo y se hace `commit` inmediato; un `Lock` evita dos renovaciones simultáneas.
- Formas de completar la autorización: **página puente** en GitHub Pages que reenvía al frontend local, que llama a `/auth/mercadolibre/manual` (actual, ver ADR 009); pegado manual de la URL como respaldo; callback directo `/auth/mercadolibre/callback` cuando el backend esté en HTTPS.

### 3.4 Resiliencia y errores

| Situación | Comportamiento |
|---|---|
| 429 / 5xx / error de red | Reintento con backoff exponencial (respeta `Retry-After`), máx. `ML_MAX_RETRIES` |
| 401 | Renueva token y reintenta 1 vez; si persiste → `upstream_forbidden` |
| 403 | `upstream_forbidden` con el código/mensaje de ML en `details` (para diagnosticar permisos) |
| Búsqueda de publicaciones prohibida (403) | Fallback automático a **catálogo de productos** con aviso `notice` |
| Un producto del ranking falla | Se loguea y el ranking se devuelve igual (entrada sin detalle) |
| `/items/bulk` no existe (404) | Fallback a `/items?ids=` |

Toda respuesta de error tiene la forma `{"error": {"code", "message", "details"}}` y el frontend la muestra con `ErrorBox`.

### 3.5 Datos e histórico

Las APIs dan "la foto de hoy"; **el histórico lo construimos nosotros** guardando capturas fechadas:

| Tabla | Contenido |
|---|---|
| `oauth_tokens` | tokens cifrados por proveedor |
| `oauth_pending_authorizations` | `state` + `code_verifier` de autorizaciones en curso |
| `categories` | cache del árbol de categorías (TTL 24 h) |
| `ranking_snapshots` / `ranking_entries` | cada consulta de Más vendidos: posición, tipo, id, título, precio |
| `trend_snapshots` / `trend_entries` | cada consulta de Tendencias |
| `price_snapshots` | precio observado de cada publicación/producto en el tiempo |
| `api_responses` | respuesta cruda de cada llamada externa (caché + registro), con estado y fecha |

Fechas siempre en **UTC**. Precios como `Numeric(14,2)` (nunca float). Esquema versionado con **Alembic** (`backend/alembic/versions/`).

Tablas previstas para fases siguientes (ver ROADMAP): `products` normalizados (marca/modelo/GTIN), `supplier_offers`, `product_matches` (nivel de coincidencia), `exchange_rates`, `import_cost_scenarios`, `recommendations`.

## 4. Frontend

**Stack:** React 19 · TypeScript (strict) · Vite · React Router · TanStack Query · CSS con tokens (variables) · oxlint.

```
frontend/src/
├── main.tsx              # punto de entrada
├── app/                  # router.tsx (rutas) + providers.tsx (React Query, etc.)
├── api/
│   ├── client.ts         # ÚNICO fetch del proyecto; convierte errores en ApiError
│   ├── types.ts          # espejo de backend/app/schemas (mantener sincronizado)
│   └── endpoints.ts      # funciones por recurso + claves de cache (qk)
├── components/           # UI reutilizable y "tonta" (Layout, tablas, feedback…)
├── features/             # una carpeta por pantalla (home=tablero, demand, catalog=ficha, candidates, compare, rubros, rubro, trends, …)
├── lib/                  # utilidades: format, product (agrupar atributos, GTIN), compare (lista local), candidates (hooks de la lista compartida)
└── styles/
    ├── tokens.css        # colores, tipografía, espacios, radios (estilo "Grafito y naranja", ver ESTILO.md)
    └── global.css        # clases base
```

Principios:

- **Estado del servidor = React Query.** No duplicar datos del backend en estado local. Claves de cache centralizadas en `qk`.
- **Estado de navegación en la URL** (`?cat=MLA1055&q=…`): las vistas son linkeables y sobreviven a recargas.
- **Sin refetch automático** al enfocar la ventana: cada consulta consume cuota de ML y genera snapshots.
- **Rediseño preparado:** todo valor visual sale de `tokens.css`. Migrar a Tailwind o a una librería de componentes es reemplazar `styles/` y `components/` sin tocar `api/` ni la lógica de `features/`.
- En desarrollo, Vite hace proxy de `/api` → `http://127.0.0.1:8000`. En producción, `VITE_API_BASE` define la URL del backend.

## 5. Seguridad

- Secretos sólo en `backend/.env` (ignorado por git). `.env.example` documenta las variables sin valores.
- Tokens cifrados en reposo; nunca se loguean (httpx a nivel WARNING; los errores no incluyen tokens).
- Scopes mínimos en ML: `read` (+ `offline_access`). Nada de `write`.
- **Login propio** (2 usuarios, `AUTH_USERS` con hash PBKDF2) y cookie de sesión firmada `HttpOnly`/`Secure`/`SameSite=Lax`. Todas las rutas salvo `/health` y `/session*` pasan por `api/security.py::require_session`, que además exige la cabecera `X-Requested-With: fetch` (anti-CSRF). En local, sin usuarios configurados, no se pide login.
- **Cerrado por defecto:** en producción (`APP_ENV=production`, automático en Vercel) si falta `AUTH_USERS`, `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY` o una base Postgres, la API no expone nada.
- Bloqueo de fuerza bruta en BD (`login_attempts`), válido entre instancias serverless.
- **Tope diario de llamadas reales a ML** (`api_call_usage`, incremento atómico) inyectado en el cliente HTTP del conector vía el protocolo `CallBudget`.
- Logs de SQLAlchemy con `hide_parameters` (ningún valor —p. ej. tokens cifrados— aparece en un error). API con `Cache-Control: no-store`; frontend con CSP estricta y HSTS (`vercel.json`).
- No hay scraping: sólo APIs oficiales y permisos concedidos (ver `guia_apis_marketplaces.md` §13).

## 6. Cómo escala

| Cuando… | Cambiar a… |
|---|---|
| Haya capturas programadas | Scheduler (APScheduler en proceso → luego cron/worker separado) en `backend/app/jobs/` |
| Haya muchos datos o se despliegue | ✅ Hecho: PostgreSQL (Neon) con `pg8000`; `DATABASE_URL` se pega tal como la da el proveedor |
| Las consultas a ML sean muchas | Cache HTTP + cola de trabajos (RQ/Celery + Redis) |
| Se publique en internet | ✅ Login, HTTPS (Vercel), secretos en variables de Vercel. Pendiente: backups, CI |
| El frontend crezca | Librería de componentes + gráficos (Recharts/ECharts) dentro de `components/` |

## 7. Decisiones de arquitectura (ADR)

| # | Fecha | Decisión | Motivo |
|---|---|---|---|
| 001 | 2026-12-05 | Monorepo con `backend/` y `frontend/` separados, comunicados sólo por HTTP/JSON | Independencia de evolución y despliegue |
| 002 | 2026-12-05 | Backend Python + FastAPI | Ecosistema de datos/análisis (fases de rentabilidad y scoring), tipado con Pydantic, docs OpenAPI automáticas |
| 003 | 2026-12-05 | SQLAlchemy **síncrono** + rutas `def` | 2 usuarios: simplicidad > concurrencia. FastAPI ejecuta rutas síncronas en threadpool. Migrable a async si hiciera falta |
| 004 | 2026-12-05 | SQLite en desarrollo, PostgreSQL al desplegar | Cero instalación hoy; misma ORM/migraciones |
| 005 | 2026-12-05 | Patrón conector (adaptador) por marketplace con DTOs de dominio comunes | Agregar plataformas sin tocar servicios/UI |
| 006 | 2026-12-05 | OAuth con PKCE + pegado manual de URL de retorno | ML exige redirect HTTPS; en local no hay HTTPS |
| 011 | 2026-12-19 | Sistema visual neumórfico: Gallery Stone 60% / Jet Black 30% / Rocket Orange 10%, tipografía Sora self-hosted, glass en encabezados y héroe, animaciones con `prefers-reduced-motion`. Naranja de datos `#EA4C00` (contraste ≥ 3:1 validado sobre stone) | Pedido de diseño premium; todo centralizado en `styles/tokens.css` |
| 012 | 2026-12-19 | Modo "sólo caché" en el cliente HTTP (`cached_only`): la portada nunca llama a ML; las descargas son explícitas por rubro | Llamadas limitadas: la vista general no debe gastar cuota |
| 013 | 2026-12-19 | "Lo más pedido" = términos más buscados → productos de catálogo (`DemandService`), con `source="searches"` en el contrato. Reusa la misma búsqueda que la pantalla Catálogo (limit 20) para compartir caché; lectura por defecto en modo sólo caché | ML bloquea el ranking de ventas y los precios; es la mejor señal de demanda disponible por vía oficial. Cambiar a `/highlights` no rompe el frontend |
| 014 | 2026-12-19 | Despliegue en **Vercel Services**: frontend estático en `/` y FastAPI como función en `/api`, mismo dominio (`vercel.json`). La ruta no se recorta: el backend ya vive en `/api/v1` | Sin servidor propio ni costo; un `git push` publica. Sin CORS en producción |
| 015 | 2026-12-19 | Login propio sin estado: PBKDF2 (biblioteca estándar) + cookie HMAC firmada; anti-CSRF por cabecera propia; bloqueo de intentos en BD; cerrado por defecto si falta configuración | 2 usuarios: no justifica un proveedor de identidad. Sin estado = funciona igual en varias instancias serverless |
| 016 | 2026-12-19 | Tope diario de llamadas reales a ML en BD, con incremento atómico (`UPDATE … count + 1`) antes de cada intento | La cuota de ML es escasa: un límite duro que vale para toda la plataforma (instancias, pestañas, usuarios) |
| 017 | 2026-12-19 | Postgres con driver **pg8000** (Python puro), migraciones automáticas al arrancar con `pg_advisory_xact_lock`, y **local y producción comparten la misma base** | Sin binarios nativos en Vercel; el lock por transacción funciona detrás del pooler de Neon. Una sola base evita que el refresh token de ML (de un solo uso) se pise entre dos copias y no duplica llamadas |
| 018 | 2026-12-19 | La página puente de OAuth decide el destino por el prefijo del `state` (`p.` = producción) | Un único Redirect URI en DevCenter para local y producción, sin volver a tocar la app de ML |
| 019 | 2026-12-20 | Estilo **"Grafito y naranja"** (reemplaza al neumórfico del ADR 011): superficies blancas planas sobre piedra, menú y paneles de detalle en grafito, naranja sólo como acento. Patrones: tablero con vista rápida, ficha, comparar. Guía en `.claude/skills/flujo-de-trabajo/ESTILO.md` | Elegido por el usuario entre 5 propuestas y 3 variantes con datos reales; prioriza leer y comparar datos |
| 020 | 2026-12-20 | **Coincidencia dudosa** calculada en el backend (`services/match_quality.py`, heurística pura con tests) y enviada como `match_warning` en cada producto de "lo más pedido" | Una búsqueda puede traer otro producto ("iphone 15" → cargador); marcarlo evita decisiones sobre datos equivocados. Vive en el backend para que sea testeable y las reglas sean únicas |
| 021 | 2026-12-20 | La lista para **comparar** se guarda en el navegador (`localStorage`) con la ficha completa de cada producto; la ficha usa los datos de "lo más pedido" si ya están cargados | Comparar y abrir fichas desde el tablero no gasta llamadas a ML. Al sumar Candidatos (compartidos entre los 2 usuarios) pasará a la base |
| 022 | 2026-12-20 | **Candidatos** en la base (`candidates`), compartidos entre los 2 usuarios, con copia de la ficha del producto (JSON) al marcarlo. Precio de venta: el de ML cuando lo informa (`sale_price_source=mercadolibre`), si no el manual. Comparar sigue local (ADR 021) | Lista de trabajo común que sobrevive a navegadores y equipos; la copia de la ficha permite mostrar y comparar sin volver a pedir a ML. Es el punto de apoyo de la calculadora de margen (Fase 5) |
| 010 | 2026-12-18 | Caché de respuestas crudas en BD (`api_responses`) dentro del cliente HTTP del conector, con vencimiento por tipo de recurso y caché negativa de 403/404. El conector la usa vía el protocolo `ResponseCache` (sin depender de la BD) | Las llamadas a ML son limitadas: cada dato se pide con la frecuencia con la que cambia. Además deja un registro consultable de todo lo que devuelve la API |
| 009 | 2026-12-16 | Redirect URI = página puente estática en GitHub Pages (rama `gh-pages`) que reenvía `code`/`state` al frontend local | ML rechaza `localhost`; sin costo ni servidor propio. Reemplazable por el callback del backend al desplegar con HTTPS |
| 007 | 2026-12-05 | Persistir cada consulta como snapshot fechado | Las APIs no dan histórico; lo necesitamos para ver evolución |
| 008 | 2026-12-05 | Frontend React + TS + React Query + CSS tokens | Estándar, tipado, cache de servidor resuelto; diseño reemplazable |

# Documentación del proyecto

Guía práctica para poner en marcha, usar y mantener la plataforma.
Arquitectura → [ARQUITECTURA.md](ARQUITECTURA.md) · Plan → [ROADMAP.md](ROADMAP.md) · Investigación de APIs → [guia_apis_marketplaces.md](guia_apis_marketplaces.md)

---

## 1. Requisitos

| Herramienta | Versión | Para |
|---|---|---|
| Python | ≥ 3.12 | backend |
| [uv](https://docs.astral.sh/uv/) | reciente | dependencias y entorno del backend |
| Node.js | ≥ 20 | frontend |
| npm | incluido con Node | frontend |

No hace falta Docker ni base de datos instalada (se usa SQLite en `backend/data/app.db`).

## 2. Instalación y arranque

```bash
# --- Backend ---
cd backend
uv sync                                  # instala dependencias
cp .env.example .env                     # (si no existe) y completar valores, ver §3
uv run python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
#   ↑ pegar el resultado en TOKEN_ENCRYPTION_KEY
uv run alembic upgrade head              # crea/actualiza las tablas
uv run uvicorn app.main:app --reload --port 8000

# --- Frontend (otra terminal) ---
cd frontend
npm install
npm run dev                              # http://localhost:5173
```

- API interactiva (Swagger): <http://localhost:8000/docs>
- Salud: <http://localhost:8000/api/v1/health>

> ⚠️ **Importante:** si se cambia `TOKEN_ENCRYPTION_KEY`, los tokens guardados quedan ilegibles y hay que volver a conectar Mercado Libre.

## 3. Acceso a Mercado Libre — qué hay que hacer y dónde

### 3.1 ¿Hay que pagar o suscribirse a algo?

**No.** La API de Mercado Libre es gratuita. Lo que se necesita:

1. **Una cuenta de Mercado Libre Argentina** (la de uno de ustedes; conviene que tenga datos personales e identidad validados, porque DevCenter puede pedirlo para crear aplicaciones).
2. **Registrar una aplicación** en DevCenter (gratis).
3. **Autorizar** la aplicación con esa cuenta (OAuth) — lo hace la propia plataforma desde la pantalla *Conexión*.

**No hace falta ser vendedor** ni tener publicaciones.

> **Comprobado el 05/12/2026:** sin token, la API devuelve `403` incluso para categorías, tendencias y búsqueda. **Todo** pasa por OAuth: sin el paso 2 y 3 la plataforma no puede mostrar datos.

### 3.2 Crear la aplicación (paso a paso)

1. Entrar a <https://developers.mercadolibre.com.ar/> → **Mis aplicaciones / DevCenter** → *Crear aplicación*.
2. Completar:

| Campo | Valor sugerido |
|---|---|
| Nombre | `Evaluacion Mercado Interno` (o el que quieran) |
| Nombre corto | `evalmercado` |
| Descripción | Usar el texto de la guía §2.2: *“Herramienta privada de investigación interna para dos usuarios. Consulta información pública y recursos autorizados de catálogo, categorías, tendencias, rankings y publicaciones de Mercado Libre Argentina para comparar demanda y precios de productos con opciones de abastecimiento internacional. No publica artículos, no gestiona ventas, no automatiza compras y no redistribuye datos a terceros.”* |
| Logo | Cualquier imagen simple |
| **Redirect URI** | `https://gusoliva85.github.io/Evaluacion_de_Mercado/callback.html` (ver §3.3) |
| **PKCE** | Habilitado (si no lo habilitan, poner `ML_USE_PKCE=false` en `.env`) |
| **Scopes** | ✅ Lectura (`read`) · ✅ Acceso offline (`offline_access`) · ❌ Escritura |
| Permisos funcionales | Sólo lectura de lo que la consola exija. **No** pedir Publicidad, Mensajería, Ventas/Envíos ni gestión de publicaciones. Si aparece *Métricas del negocio*, se puede habilitar en lectura. |
| Notificaciones (topics) | Ninguna (dejar vacío) |

**Formulario real (verificado el 16/12/2026).** Pantalla 1: propósito *Personal*, rango de usuarios más bajo, uso previsto *Consultar métricas e informes*, descripción de 150 caracteres como máximo, enlace de demo `https://github.com/gusoliva85/Evaluacion_de_Mercado`. Pantalla 2 "Configuración y scopes":

| Campo | Valor |
|---|---|
| Redirect URIs | `https://gusoliva85.github.io/Evaluacion_de_Mercado/callback.html` (después tocar *Agregar Redirect URI*). ML **rechaza** `localhost` ("La dirección debe ser válida") |
| Flujos OAuth | ✅ Authorization Code · ✅ Refresh Token · ✅ Client Credentials (venía marcado; útil a futuro, ver ROADMAP) |
| PKCE | ✅ |
| Negocios | ✅ Mercado Libre · ❌ VIS |
| Permisos | *Usuarios*: viene fijo; si deja elegir, sólo lectura. Todos los demás: **Sin acceso** |
| Tópicos | Ninguno |
| Notificaciones callbacks URL | Vacío |

ML **revisa** la aplicación antes de habilitarla y avisa por email.

3. Guardar. DevCenter muestra **App ID** (= `client_id`) y **Secret Key** (= `client_secret`).
4. Completar `backend/.env`:

```dotenv
ML_CLIENT_ID=<App ID>
ML_CLIENT_SECRET=<Secret Key>
ML_REDIRECT_URI=https://gusoliva85.github.io/Evaluacion_de_Mercado/callback.html   # IDÉNTICA a DevCenter
ML_USE_PKCE=true
```

5. Reiniciar el backend.

### 3.3 Sobre el Redirect URI (página puente en GitHub Pages)

Mercado Libre exige una URL HTTPS pública y **rechaza `localhost`**. Por eso se usa una **página puente** propia, publicada con GitHub Pages desde la rama `gh-pages` del repo:

```
https://gusoliva85.github.io/Evaluacion_de_Mercado/callback.html
```

Flujo:
1. En *Conexión* → **Conectar con Mercado Libre** → iniciás sesión y aceptás.
2. ML redirige a la página puente con `?code=…&state=…`. La página (HTML estático, sin servidor) borra el código de la barra de direcciones y te reenvía a `http://localhost:5173/conexion?code=…&state=…`.
3. La pantalla *Conexión* completa el canje sola. Si el frontend no estaba corriendo, la página puente muestra la URL para copiarla y pegarla en *Conexión*.

Seguridad: el código de autorización viaja a GitHub Pages en la URL, pero es de un solo uso, vence en minutos y no sirve sin el `client_secret` y el `code_verifier` de PKCE, que nunca salen del backend. El `state` impide que alguien inyecte un código ajeno.

Configuración única: en GitHub → **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `gh-pages` / `(root)`**.

Cuando la app se despliegue con HTTPS propio, se registra `https://<dominio>/api/v1/auth/mercadolibre/callback` y la página puente deja de hacer falta.

### 3.4 Duración de la conexión

- El *access token* dura ~6 h y se renueva automáticamente con el *refresh token* (por eso pedimos `offline_access`).
- Si pasan muchos meses sin uso, si se revoca la app desde la cuenta de ML o si cambia la contraseña, hay que volver a conectar.

### 3.4 bis Primera validación con datos reales (pocas llamadas)

Una vez conectada la cuenta, correr **una sola vez**:

```bash
cd backend
uv run python -m scripts.ml_probe            # opcional: --category MLA1051 --q "auriculares bluetooth"
```

Hace ~9 llamadas (1 por segundo, sin reintentos) y guarda las respuestas crudas en `backend/data/ml_samples/<fecha>/`. Con esos archivos se ajusta el código y se arman tests **sin volver a consultar ML**.

**Cargar muestras en la aplicación sin llamar a ML:** `uv run python -m scripts.import_samples` importa la carpeta de muestras más reciente a la caché local.

**Caché de respuestas (todas las consultas):** cada respuesta de ML se guarda en la tabla `api_responses` y se reutiliza mientras esté vigente: categorías 7 días, tendencias y productos 24 h, rankings y publicaciones 6 h. Los rechazos (403/404) también se guardan 24 h, para no insistir con lo bloqueado. El botón **"Actualizar desde ML"** de cada pantalla es lo único que fuerza una consulta nueva. Reglas en `backend/app/connectors/mercadolibre/cache_policy.py`.

**Ahorro de cuota en el uso diario:** Más vendidos reutiliza la última captura si tiene menos de 6 h y Tendencias si tiene menos de 24 h (configurable: `ML_BESTSELLERS_CACHE_HOURS`, `ML_TRENDS_CACHE_HOURS`). Sólo el botón **"Actualizar desde ML"** fuerza una consulta nueva. Las categorías se guardan 24 h.

### 3.5 Qué permite la API con nuestra app (validado el 18/12/2026)

Prueba única con la cuenta conectada (respuestas crudas en `backend/data/ml_samples/20261218_233341/`):

| Recurso | Resultado | Qué trae |
|---|---|---|
| `/sites/MLA/categories` | ✅ 200 | Árbol de categorías |
| `/categories/{id}` | ✅ 200 | Nombre, ruta, subcategorías, **total de publicaciones** de la categoría |
| `/trends/MLA` | ✅ 200 | 50 términos (keyword + url) |
| `/trends/MLA/{cat}` | ✅ 200 | 50 términos por categoría |
| `/products/search` | ✅ 200 | Productos de catálogo: nombre, atributos, fotos. **Sin precio** |
| `/products/{id}` | ✅ 200 | Ficha del producto. `buy_box_winner` vino `null` → **sin precio** |
| `/highlights/MLA/category/{cat}` (más vendidos) | ❌ 403 `PA_UNAUTHORIZED_RESULT_FROM_POLICIES` | — |
| `/products/{id}/items` (precios por vendedor) | ❌ 403 `PA_UNAUTHORIZED_RESULT_FROM_POLICIES` | — |
| `/sites/MLA/search` (búsqueda de publicaciones) | ❌ 403 `forbidden` | — |
| `/items/bulk` | sin probar (dependía de highlights) | — |

**Conclusión:** hoy hay **tendencias y catálogo**, pero **no hay ranking de más vendidos ni precios**. Los 403 vienen de la política de acceso de ML (*PolicyAgent*), no de un error nuestro. Para destrabarlos hay que pedir el acceso por el canal oficial (ver ROADMAP, Fase 1). Nunca intentar eludirlos.

Nota: el token incluye `write` y permisos de administración de usuario porque el permiso *Usuarios* viene fijo en "Lectura y escritura". La plataforma no hace ninguna operación de escritura.

### 3.6 "No tenés permisos para crear una aplicación" (bloqueo encontrado el 09/12/2026)

DevCenter puede negar la creación de apps con el mensaje *"no tenés permisos para crear una aplicación, contactate con el equipo de Open Platform"*. Mercado Libre restringe quién puede crear aplicaciones; **no hay forma legítima de saltear esto**, hay que pedir la habilitación.

Antes de escribirles, descartar causas comunes (no confirmadas oficialmente, verificar):
1. **Cuenta de colaborador/operador** de otra cuenta: hay que usar la cuenta **titular** (principal).
2. **Datos personales / identidad sin validar** en Mercado Libre: completarlos y reintentar.
3. **Sitio equivocado**: debe ser `developers.mercadolibre.com.ar`.
4. Probar con la **cuenta del socio**.

Si sigue igual, contactar a Open Platform por el formulario de contacto/soporte del portal de desarrolladores. Texto sugerido:

> Asunto: Solicitud de habilitación para crear una aplicación en DevCenter
>
> Hola, equipo de Open Platform. Al intentar crear una aplicación en DevCenter (sitio MLA) recibo el mensaje de que no tengo permisos y que debo contactarlos.
>
> Queremos desarrollar una herramienta privada de investigación interna, para dos usuarios en Argentina, que consulte en modo **sólo lectura** categorías, tendencias de búsqueda, rankings de más vendidos (highlights), publicaciones y catálogo de productos de Mercado Libre Argentina, para analizar demanda y precios. La aplicación no publicará artículos, no gestionará ventas ni mensajes, no automatizará compras y no redistribuirá datos a terceros.
>
> Scopes que necesitaríamos: `read` y `offline_access` (sin `write`). Recursos: `/sites/MLA/categories`, `/categories/{id}`, `/trends/MLA`, `/highlights/MLA/category/{id}`, `/sites/MLA/search`, `/items`, `/products`.
>
> ¿Podrían habilitar la cuenta para crear la aplicación o indicarnos qué requisitos debemos cumplir?
>
> Usuario/nickname: [COMPLETAR] · Email de la cuenta: [COMPLETAR]
>
> Muchas gracias.

Registrar la respuesta en la bitácora del ROADMAP.

## 4. Plataformas internacionales — qué solicitar (Fase 3 del roadmap)

Conviene **pedir los accesos ya**, en paralelo, porque algunas aprobaciones tardan. Textos de solicitud listos en la guía de APIs.

| Plataforma | Dónde | Costo | Qué pedir | Texto de solicitud |
|---|---|---|---|---|
| **AliExpress** | <https://portals.aliexpress.com/> (afiliados) y <https://developers.aliexpress.com/> | Gratis | Affiliate API: product search / product details / categorías / envío a AR | guía §5.5 |
| **Alibaba.com** | <https://openapi.alibaba.com/> | Gratis (sujeto a aprobación) | Buyer-side: Product Search, Product Detail, Supplier, MOQ, tiered pricing | guía §6.4 |
| **eBay** | <https://developer.ebay.com/> | Gratis | Buy → Browse API (Application token, client credentials) | — |
| **Temu** | <https://partner-eu.temu.com/> | Gratis, aprobación discrecional | Research API (orientada a investigación, región UE; aprobación incierta) | guía §7.5 |
| **Amazon** | — | — | No priorizar. Alternativa paga: Keepa API | guía §9 |
| **Tipo de cambio** | API del BCRA (oficial, gratis) | Gratis | Cotización oficial/mayorista; evaluar fuente para MEP/CCL | — |

## 5. Uso de la plataforma

| Pantalla | Qué muestra | Fuente ML |
|---|---|---|
| **Lo más pedido** (portada) | **Productos más pedidos en Argentina**: los 20 términos más buscados, con 3 productos de catálogo por término (sin repetir), filtrables por público (Hombre, Mujer, Niños, Bebés, Unisex, General) y agrupados por rango de precio cuando ML informe precios. Cada producto indica la búsqueda que lo trajo. Botón "Armar lista" (≈1 llamada por término faltante, con confirmación). Debajo, resumen por rubro: ranking de más vendidos (cuando ML lo habilite), lo más buscado general y por rubro, publicaciones por rubro. **Lee sólo datos guardados: 0 llamadas.** Botón "Descargar" por rubro (~3 llamadas, una vez) o para todos los pendientes (con confirmación y 1 llamada por segundo) | `/mercadolibre/overview` |
| **Rubro** (`/rubros/{id}`) | Productos más pedidos del rubro (top 5 términos → productos; se completa solo al abrir, ≤ 5 llamadas la primera vez), ranking completo del rubro, 50 términos más buscados, subrubros con barras de publicaciones | `/highlights`, `/trends`, `/categories/{id}` |
| **Lo más buscado** | 50 términos más buscados, generales o por categoría. Clic → catálogo | `/trends` ✅ |
| **Catálogo** | Fichas de producto: fotos, marca, modelo, atributos, características. Ficha completa al hacer clic | `/products/search`, `/products/{id}` ✅ |
| **Categorías** | Árbol navegable con cantidad de publicaciones por categoría y subcategoría (barras) | `/sites/MLA/categories`, `/categories/{id}` ✅ |
| **Datos crudos** | Toda respuesta guardada de ML, tal cual (JSON), con estado y fecha. No llama a ML | base local |
| **Más vendidos** | Top 20 de una categoría/subcategoría con título, precio, imagen, envío gratis y estadísticas de precio del top | `/highlights` + `/items/bulk` + `/products/{id}` |
| **Búsqueda y precios** | Publicaciones de un término/categoría + mínimo, percentiles, mediana, promedio, máximo | `/sites/MLA/search` (o catálogo) |
| **Histórico** | Lista de capturas guardadas (ranking y tendencias) | base local |
| **Conexión** | Estado de la cuenta ML, conectar/desconectar | OAuth |

**Cómo interpretar los datos (importante):**
- *Más vendidos* = **posición** en el ranking, no unidades vendidas.
- *Tendencias* = **búsquedas**, no ventas.
- *Lo más pedido* = productos de catálogo que aparecen al buscar los términos más buscados. Es demanda por **búsquedas**, no un ranking de ventas; cuando ML habilite `/highlights` se reemplaza por el ranking real (`source` en la respuesta lo indica).
- `sold_quantity`, si aparece, es parcial y no representa ventas totales del mercado.
- Las estadísticas de precio usan sólo la moneda predominante (no mezcla ARS con USD).

## 6. API del backend (v1)

Base: `/api/v1`. Documentación completa e interactiva en `/docs`.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` | Estado del backend y si ML está configurado |
| GET | `/auth/mercadolibre/status` | ¿Configurado? ¿Conectado? vencimiento, scopes |
| POST | `/auth/mercadolibre/authorize` | Devuelve URL de autorización (state + PKCE) |
| GET | `/auth/mercadolibre/callback` | Destino del redirect (cuando hay HTTPS) |
| POST | `/auth/mercadolibre/manual` | Body `{"redirected_url": "..."}` |
| DELETE | `/auth/mercadolibre` | Desconecta (borra tokens) |
| GET | `/mercadolibre/categories?refresh=false` | Categorías raíz (cache 24 h) |
| GET | `/mercadolibre/categories/{id}` | Detalle: ruta, subcategorías, total de ítems |
| GET | `/mercadolibre/best-sellers?category_id=MLA1055&refresh=false` | Top 20 enriquecido + snapshot (reutiliza captura < 6 h salvo `refresh=true`) |
| GET | `/mercadolibre/trends?category_id=&refresh=false` | Tendencias + snapshot (reutiliza captura < 24 h salvo `refresh=true`) |
| GET | `/mercadolibre/search?q=&category_id=&sort=&limit=&offset=` | Resultados + `price_stats` |
| GET | `/mercadolibre/listings/{id}?entity_type=ITEM\|PRODUCT` | Detalle + snapshot de precio |
| GET | `/mercadolibre/demand?category_id=&fetch=false` | Productos más pedidos (búsquedas→catálogo). `fetch=false`: sólo guardado (0 llamadas); `fetch=true`: baja lo que falte (20 términos general / 5 por rubro). Devuelve `status`, `source`, `terms_ready/total`, `calls_made` |
| GET | `/mercadolibre/overview` | Portada por rubros, armada **sólo con datos guardados** (nunca llama a ML) |
| POST | `/mercadolibre/rubros/{id}/download` | Descarga lo que falte de un rubro (detalle, tendencias, más vendidos) |
| GET | `/mercadolibre/snapshots?category_id=` | Capturas guardadas |
| GET | `/mercadolibre/catalog/search?q=&category_id=&limit=20&offset=&refresh=` | Productos de catálogo |
| GET | `/mercadolibre/catalog/products/{id}?refresh=` | Ficha completa de producto |
| GET | `/data/responses?path=&limit=` | Respuestas crudas guardadas (sin cuerpo). No llama a ML |
| GET | `/data/responses/{id}` | Respuesta cruda completa |

Todas las rutas `/mercadolibre/*` aceptan `refresh=true` para ignorar la caché local.

Errores: `{"error": {"code": "...", "message": "...", "details": {...}}}`. Códigos: `not_authenticated` (401), `oauth_error` (400), `upstream_forbidden` (403), `upstream_not_found` (404), `upstream_rate_limited` (429), `upstream_error` (502), `configuration_error` (500).

## 7. Comandos frecuentes

```bash
# Backend (desde backend/)
uv run pytest                                  # tests (no usan la API real)
uv run ruff check . && uv run ruff format .    # lint + formato
uv run alembic revision --autogenerate -m "descripcion"   # nueva migración tras cambiar models/
uv run alembic upgrade head                    # aplicar migraciones
uv add <paquete>                               # agregar dependencia

# Frontend (desde frontend/)
npm run dev         # desarrollo
npm run build       # chequeo de tipos + build de producción
npm run lint        # oxlint
```

## 8. Problemas comunes

| Síntoma | Causa probable | Solución |
|---|---|---|
| "No se pudo contactar al backend" | Backend apagado | `uv run uvicorn app.main:app --reload --port 8000` |
| `configuration_error: Faltan ML_CLIENT_ID…` | `.env` incompleto | Completar §3.2 y reiniciar |
| `oauth_error` al confirmar | URL pegada vieja (>15 min), ya usada, o redirect distinto al de DevCenter | Volver a *Conectar* y pegar la URL nueva enseguida |
| `invalid_grant` con PKCE | PKCE no habilitado en la app | `ML_USE_PKCE=false` o habilitarlo en DevCenter |
| `upstream_forbidden` | Falta permiso/scope para ese recurso | Ver `details.upstream_code`; pedir permiso en DevCenter |
| `not_authenticated` tras meses | Refresh token vencido/revocado | Reconectar en *Conexión* |
| DevCenter: "no tenés permisos para crear una aplicación" | Cuenta no habilitada por Open Platform | Ver §3.6 |
| Error al descifrar token | Cambió `TOKEN_ENCRYPTION_KEY` | Reconectar |

## 9. Registro de cambios

| Fecha | Cambio |
|---|---|
| 2026-12-19 | "Lo más pedido" a nivel producto: portada general (20 términos) y por rubro (5), división por público y por rango de precio (pendiente de precios). Neumorphism suavizado. |
| 2026-12-19 | Rediseño neumórfico (Stone/Jet/Rocket). Nueva portada "Lo más vendido" por rubros (0 llamadas) y pantalla de rubro. |
| 2026-12-18 | Caché de respuestas en BD (incluye 403), importador de muestras, pantallas Catálogo, Ficha de producto, Categorías y Datos crudos. Tendencias pasa a ser la pantalla inicial. |
| 2026-12-18 | App aprobada y cuenta conectada. Validación real: tendencias y catálogo OK; más vendidos, precios por vendedor y búsqueda de publicaciones bloqueados (403). |
| 2026-12-16 | ML rechaza `localhost` como redirect: se agregó la página puente en GitHub Pages (§3.3) y la conexión automática en *Conexión*. |
| 2026-12-16 | Caché por capturas (ranking 6 h, tendencias 24 h), botón "Actualizar desde ML", script `scripts.ml_probe` para validar con pocas llamadas. |
| 2026-12-09 | Documentado bloqueo de alta en DevCenter y solicitud a Open Platform (§3.6). |
| 2026-12-05 | Versión inicial: backend FastAPI + frontend React; conector Mercado Libre (OAuth PKCE, más vendidos, tendencias, búsqueda con estadísticas, histórico de capturas). |

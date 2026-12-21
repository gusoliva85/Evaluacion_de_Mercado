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
2. ML redirige a la página puente con `?code=…&state=…`. La página (HTML estático, sin servidor) borra el código de la barra de direcciones y te reenvía a la pantalla *Conexión*:
   - si el `state` empieza con `p.` (lo genera el backend publicado) → `https://evaluaciondemercado.vercel.app/conexion`;
   - si no → `http://localhost:5173/conexion`.
3. La pantalla *Conexión* completa el canje sola. Si el frontend no estaba corriendo, la página puente muestra la URL para copiarla y pegarla en *Conexión*.

Seguridad: el código de autorización viaja a GitHub Pages en la URL, pero es de un solo uso, vence en minutos y no sirve sin el `client_secret` y el `code_verifier` de PKCE, que nunca salen del backend. El `state` impide que alguien inyecte un código ajeno.

Configuración única: en GitHub → **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `gh-pages` / `(root)`**.

Así hay **un solo Redirect URI** registrado en DevCenter para local y producción (no hace falta tocar la app de ML al publicar). Si cambia el dominio de Vercel, se actualiza la constante `PRODUCTION` en `callback.html` (rama `gh-pages`).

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

**Revalidado el 21/12/2026:** el permiso *Métricas del negocio* (lectura) está activo y el token lo incluye (`urn:ml:mktp:metrics:/read-only`, también `publish-sync:/read-only`), pero `/highlights/MLA/category/MLA1051` sigue dando `403 PA_UNAUTHORIZED_RESULT_FROM_POLICIES`. O sea, **no falta un permiso de la app: es un bloqueo de política de ML sobre nuestra App ID**. La doc de [permisos funcionales](https://developers.mercadolibre.com.ar/permisos-funcionales) dice que ese permiso alcanza; hay otros desarrolladores con el mismo caso sin resolver. Único camino: pedir a soporte de developers que revise el bloqueo. **Pero** (21/12/2026) el formulario de soporte, en *Productos → Métricas*, responde *"Canal exclusivo para integradores certificados del Developer Partner Program"*: las métricas de mercado (más vendidos) están reservadas, en la práctica, a integradores certificados (DPP), cuyos requisitos (facturación mensual de los usuarios, evaluación de seguridad) no aplican a una herramienta privada de 2 usuarios. Se asume **sin acceso a más vendidos por API**.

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

Conviene **pedir los accesos ya**, en paralelo, porque algunas aprobaciones tardan. **eBay y AliExpress tienen su paso a paso completo en [`ACCESOS_EBAY_ALIEXPRESS.md`](ACCESOS_EBAY_ALIEXPRESS.md).** Textos de solicitud del resto en la guía de APIs.

| Plataforma | Dónde | Costo | Qué pedir | Texto de solicitud |
|---|---|---|---|---|
| **AliExpress** | <https://portals.aliexpress.com/> (afiliados) y <https://developers.aliexpress.com/> | Gratis | Affiliate API: product search / product details / categorías / envío a AR | guía §5.5 |
| **Alibaba.com** | <https://openapi.alibaba.com/> | Gratis (sujeto a aprobación) | Buyer-side: Product Search, Product Detail, Supplier, MOQ, tiered pricing | guía §6.4 |
| **eBay** | <https://developer.ebay.com/> | Gratis | Buy → Browse API (Application token, client credentials). Requiere suscribirse a las notificaciones de borrado de cuentas para activar el keyset | `ACCESOS_EBAY_ALIEXPRESS.md` §1.6 |
| **Temu** | <https://partner-eu.temu.com/> | Gratis, aprobación discrecional | Research API (orientada a investigación, región UE; aprobación incierta) | guía §7.5 |
| **Amazon** | — | — | No priorizar. Alternativa paga: Keepa API | guía §9 |
| **Tipo de cambio** | API del BCRA (oficial, gratis) | Gratis | Cotización oficial/mayorista; evaluar fuente para MEP/CCL | — |

## 5. Uso de la plataforma

| Pantalla | Qué muestra | Fuente ML |
|---|---|---|
| **Lo más pedido** (portada, `/?cat=`) | Árbol de categorías a la izquierda (Todo Argentina → categoría → subcategorías; en la última, sus hermanas; filtro) y a la derecha la vidriera: productos de catálogo de las búsquedas más hechas ahí (20 en general, 8 por categoría), del más buscado al menos, hasta 3 por búsqueda y uno por modelo. Cada búsqueda se busca dentro de su **tipo de producto** (predictor de dominios de ML, ver `services/domain_match.py`); en una categoría se omiten (y se listan) las búsquedas de otros rubros. **Abrir no gasta**: muestra lo guardado con su fecha ("Actualizado el … · hace N días"). Sin datos, pregunta *Descargar listado (≈N llamadas)*; con datos, *Actualizar (≈N llamadas)* pide confirmación con el costo y lo usado hoy; si falta parte, *Completar*. Sin chips de búsquedas: se filtra desde las tarjetas (*Ver los 3*) | `/mercadolibre/demand` |
| **Relevamientos a mano** (`/relevamientos?cat=`, menú Datos) | Ranking real de ML **cargado a mano**: ML reserva `/highlights` a integradores certificados, así que un usuario abre la página pública (`mercadolibre.com.ar/mas-vendidos/{categoría}`, botón *Abrir en ML*) y pega una línea por producto (título, `$ precio`, `+N vendidos`, enlace) o carga fila por fila. Cada relevamiento se compara con el anterior: nuevo / sube / baja / igual / salió, semanas en el top (últimos 4 ≈ mes) y ventas aproximadas antes y ahora. Aviso si el último tiene ≥ 7 días. ☆ Candidato desde cada fila. **0 llamadas** | `/manual-rankings` |
| **Lo más pedido** (quitada el 21/12/2026; la vidriera sigue dentro de Tendencias) | **Productos más pedidos en Argentina**: los 20 términos más buscados, con 3 productos de catálogo por término (sin repetir), filtrables por público (Hombre, Mujer, Niños, Bebés, Unisex, General) y agrupados por rango de precio cuando ML informe precios. Cada producto indica la búsqueda que lo trajo. Botón "Armar lista" (≈1 llamada por término faltante, con confirmación). Debajo, resumen por rubro: ranking de más vendidos (cuando ML lo habilite), lo más buscado general y por rubro, publicaciones por rubro. **Lee sólo datos guardados: 0 llamadas.** Botón "Descargar" por rubro (~3 llamadas, una vez) o para todos los pendientes (con confirmación y 1 llamada por segundo) | `/mercadolibre/overview` |
| **Candidatos y margen** | Lista compartida de productos a evaluar: estado (me interesa / comparando / traer / descartado), precio de venta (de ML o cargado a mano en ARS), nota, quién lo editó y cuándo. Arriba, **valores generales** compartidos: dólar (a mano), comisión de ML %, costo fijo por venta e impuestos de importación % (estimado editable: confirmarlo con courier o despachante). Cada fila tiene **Margen**: al tocarla se cargan precio del proveedor (USD), flete (USD), envío que paga el vendedor y, si hace falta, comisión/impuestos propios; muestra el desglose: ganancia por unidad, margen sobre el precio, retorno sobre lo invertido y precio mínimo para no perder. **0 llamadas** | `/candidates`, `/candidates/params` |
| **Tendencias** (`/buscado`, `/buscado/{id}`) | **Qué se mueve**, no qué productos hay (eso es Lo más pedido). Mismo árbol de categorías. Banda con fecha de la captura y cifras (en alza, nuevas, suben, bajan) → **Lo que está creciendo** (tarjetas del bloque en alza, con racha o NUEVA) → **Oportunidades tempranas** (de "en alza" a "más buscado", o 2+ semanas en alza) → **Movimientos de la semana** (entraron / suben / bajan / salieron contra la captura anterior) → **Lo más buscado** (ranking en dos columnas con movimiento) + *Ganando búsquedas* + descartadas. Abrir: 0 llamadas (última captura guardada, sea de cuándo sea); *Descargar* / *Actualizar* = 1 llamada, con pregunta | `/trends?saved=true`, `/trends/history` |
| **Catálogo** | Fichas de producto: fotos, marca, modelo, atributos, características. Ficha completa al hacer clic | `/products/search`, `/products/{id}` ✅ |
| **Categorías** | Árbol navegable con cantidad de publicaciones por categoría y subcategoría (barras) | `/sites/MLA/categories`, `/categories/{id}` ✅ |
| **Datos crudos** | Toda respuesta guardada de ML, tal cual (JSON), con estado y fecha. No llama a ML | base local |
| ~~Más vendidos por API~~ | Quitada el 21/12/2026: `/highlights` da 403 (reservado a integradores certificados). `/mas-vendidos?cat=` redirige a la portada. El endpoint `/mercadolibre/best-sellers` sigue en el backend por si ML lo habilita | — |
| **Búsqueda y precios** | Publicaciones de un término/categoría + mínimo, percentiles, mediana, promedio, máximo | `/sites/MLA/search` (o catálogo) |
| **Histórico** | Lista de capturas guardadas (ranking y tendencias) | base local |
| **Conexión** | Estado de la cuenta ML, conectar/desconectar | OAuth |

**Cómo interpretar los datos (importante):**
- *Más vendidos* = **posición** en el ranking, no unidades vendidas.
- *Tendencias* = **búsquedas**, no ventas. ML las da en **3 bloques**: posiciones 1–10 *mayor crecimiento* (picos de la semana), 11–30 *más deseadas* (mayor volumen de búsqueda: es lo que la app llama "lo más buscado") y 31–50 *más populares* (subieron contra dos semanas antes). No es un ranking de 1 a 50.
- Los términos se **curan** al leerlos (`backend/app/services/trend_curation.py`): se limpia el tipeo ("´lavarropas" → "lavarropas") y se descartan los que no son productos (navegación, tiendas, otros comercios, el propio sitio, criaderos). El histórico guarda la lista cruda de ML.
- Dentro de cada búsqueda, el orden de los productos es la **relevancia del buscador de ML**, no sus ventas.
- *Lo más pedido* = productos de catálogo que aparecen al buscar los términos más buscados. Es demanda por **búsquedas**, no un ranking de ventas; cuando ML habilite `/highlights` se reemplaza por el ranking real (`source` en la respuesta lo indica).
- `sold_quantity`, si aparece, es parcial y no representa ventas totales del mercado.
- Las estadísticas de precio usan sólo la moneda predominante (no mezcla ARS con USD).

## 6. API del backend (v1)

Base: `/api/v1`. Documentación completa e interactiva en `/docs`.

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/health` | Estado del backend, si ML está configurado y si se exige login (pública) |
| GET | `/session` | ¿Hay que iniciar sesión? ¿hay sesión? (pública) |
| POST | `/session/login` | Body `{"username","password"}` → cookie de sesión (pública) |
| POST | `/session/logout` | Cierra la sesión |
| GET | `/mercadolibre/usage` | Llamadas reales a ML usadas hoy (UTC) y tope diario. No llama a ML |
| GET | `/auth/mercadolibre/status` | ¿Configurado? ¿Conectado? vencimiento, scopes |
| POST | `/auth/mercadolibre/authorize` | Devuelve URL de autorización (state + PKCE) |
| POST | `/auth/mercadolibre/manual` | Body `{"redirected_url": "..."}` o `{"code","state"}` |
| DELETE | `/auth/mercadolibre` | Desconecta (borra tokens) |
| GET | `/mercadolibre/categories?refresh=false` | Categorías raíz (cache 24 h) |
| GET | `/mercadolibre/categories/{id}` | Detalle: ruta, subcategorías, total de ítems |
| GET | `/mercadolibre/best-sellers?category_id=MLA1055&refresh=false` | Top 20 enriquecido + snapshot (reutiliza captura < 6 h salvo `refresh=true`) |
| GET | `/mercadolibre/trends/history?category_id=` | Tendencias semana a semana con las capturas guardadas (una cada ≥ 6 días, hasta 4): movimiento, bloque anterior, semanas en la lista, racha en alza, oportunidad. 0 llamadas |
| GET/POST | `/manual-rankings` | Último relevamiento de cada categoría / guardar uno nuevo (`category_id`, `category_name`, `entries[]` en orden de puesto) |
| GET | `/manual-rankings/{category_id}` | Último relevamiento con movimientos contra el anterior, productos que salieron e historial |
| DELETE | `/manual-rankings/surveys/{id}` | Borrar un relevamiento |
| GET/PUT | `/candidates/params` | Valores generales de la calculadora de margen (PUT cambia sólo lo enviado) |
| GET | `/mercadolibre/trends?category_id=&refresh=false&saved=false` | Tendencias curadas + snapshot (reutiliza captura < 24 h salvo `refresh=true`; `saved=true`: la última captura guardada sin importar su edad, 0 llamadas, 409 `not_cached` si no hay). Cada término trae `position` (lugar en la lista de ML), `group` (`growth`/`desired`/`popular`) y `group_rank`; `discarded` lista lo descartado con su motivo |
| GET | `/mercadolibre/search?q=&category_id=&sort=&limit=&offset=` | Resultados + `price_stats` |
| GET | `/mercadolibre/listings/{id}?entity_type=ITEM\|PRODUCT` | Detalle + snapshot de precio |
| GET | `/mercadolibre/demand?category_id=&fetch=false` | Productos más pedidos (búsquedas→catálogo). `fetch=false`: sólo guardado (0 llamadas); `fetch=true`: baja lo que falte (20 términos general / 8 por categoría, ≈2 llamadas por término: `domain_discovery` + `/products/search?domain_id=`). Sin `fetch`/`refresh` lee lo guardado aunque esté vencido e informa `calls_to_complete` y `calls_to_refresh` (para preguntar antes); `fetch` completa sin repedir lo vencido; `refresh=true` vuelve a pedir búsquedas de la semana y productos (y guarda la captura de tendencias). `generic_terms`: búsquedas que nombran el tipo de producto sin marca ni modelo ("celulares"), con su categoría; no se buscan productos para ellas. `terms_outside`: búsquedas de la categoría cuyo tipo de producto es de otro rubro (omitidas). Cada producto trae `term_domain`. Devuelve `status`, `source`, `terms_ready/total`, `calls_made`; cada producto trae `match_warning` (motivo si la búsqueda trajo otra cosa, o `null`) |
| GET | `/mercadolibre/overview` | Portada por rubros, armada **sólo con datos guardados** (nunca llama a ML) |
| POST | `/mercadolibre/rubros/{id}/download` | Descarga lo que falte de un rubro (detalle, tendencias, más vendidos) |
| GET | `/mercadolibre/snapshots?category_id=` | Capturas guardadas |
| GET | `/mercadolibre/catalog/search?q=&category_id=&limit=20&offset=&refresh=` | Productos de catálogo |
| GET | `/mercadolibre/catalog/products/{id}?refresh=` | Ficha completa de producto |
| GET | `/candidates` | Candidatos de ambos usuarios. No llama a ML |
| POST | `/candidates` | Body `{"product": CatalogProduct, "term", "term_position", "match_warning"}`. Marca (o actualiza la ficha si ya estaba, conservando estado y nota) |
| PATCH | `/candidates/{id}` | Body con `status`, `note`, `sale_price` (ARS, manual) o `clear_sale_price: true` |
| DELETE | `/candidates/{id}` | Quita el candidato (404 `not_found` si no existe) |
| GET | `/data/responses?path=&limit=` | Respuestas crudas guardadas (sin cuerpo). No llama a ML |
| GET | `/data/responses/{id}` | Respuesta cruda completa |

Todas las rutas `/mercadolibre/*` aceptan `refresh=true` para ignorar la caché local.

**Acceso:** si hay usuarios configurados (`AUTH_USERS`, siempre en producción), todo salvo `/health` y `/session*` exige la cookie de sesión **y** la cabecera `X-Requested-With: fetch` (la pone el frontend; bloquea pedidos disparados desde otros sitios). En producción no se publica `/docs`.

Errores: `{"error": {"code": "...", "message": "...", "details": {...}}}`. Códigos: `session_required` (401, falta iniciar sesión en la plataforma), `invalid_credentials` (401), `login_blocked` (429), `forbidden_request` (403, falta la cabecera), `call_budget_exceeded` (429, tope diario de ML), `not_authenticated` (401, cuenta de ML), `oauth_error` (400), `upstream_forbidden` (403), `upstream_not_found` (404), `upstream_rate_limited` (429), `upstream_error` (502), `configuration_error` (500), `not_found` (404, recurso propio inexistente).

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
| Producción: "Falta configurar el servidor" | Falta alguna variable en Vercel (`details.missing` dice cuál) | Cargarla (§10) y *Redeploy* |
| "Demasiados intentos fallidos" | 5 contraseñas mal en 15 min para ese usuario | Esperar 15 min |
| "Se alcanzó el tope diario…" (`call_budget_exceeded`) | Se usaron las llamadas del día (`ML_DAILY_CALL_BUDGET`) | Lo guardado se sigue viendo; el cupo se renueva a las 00:00 UTC (21:00 de Argentina) |
| `login` en `http://` no queda guardado | La cookie es `Secure` en producción | Usar la URL `https://` de Vercel |

## 9. Registro de cambios

| Fecha | Cambio |
|---|---|
| 2026-12-20 | **Candidatos** compartidos: pantalla, botón ☆ en vista rápida y ficha, API `/candidates`, precio de venta manual que se usa en la ficha y en Comparar. Nueva tabla `candidates` (migración automática). |
| 2026-12-20 | Nuevo frontend con estilo "Grafito y naranja": portada = tablero (tabla + vista rápida), ficha de producto con características agrupadas y "¿Conviene traerlo?", pantalla **Comparar** (hasta 4, sin llamadas), sección **Rubros** propia. Aviso de *coincidencia dudosa* (`match_warning`). Publicado en Vercel con Neon compartida. |
| 2026-12-19 | Listo para publicar en Vercel: login de 2 usuarios, cabecera anti-CSRF, cierre por defecto en producción, Postgres (Neon) con migraciones automáticas, script de copia de la base local, tope diario de llamadas a ML con contador en el menú, cabeceras de seguridad. Se quitó `/auth/mercadolibre/callback` (no se usaba). |
| 2026-12-19 | "Lo más pedido" a nivel producto: portada general (20 términos) y por rubro (5), división por público y por rango de precio (pendiente de precios). Neumorphism suavizado. |
| 2026-12-19 | Rediseño neumórfico (Stone/Jet/Rocket). Nueva portada "Lo más vendido" por rubros (0 llamadas) y pantalla de rubro. |
| 2026-12-18 | Caché de respuestas en BD (incluye 403), importador de muestras, pantallas Catálogo, Ficha de producto, Categorías y Datos crudos. Tendencias pasa a ser la pantalla inicial. |
| 2026-12-18 | App aprobada y cuenta conectada. Validación real: tendencias y catálogo OK; más vendidos, precios por vendedor y búsqueda de publicaciones bloqueados (403). |
| 2026-12-16 | ML rechaza `localhost` como redirect: se agregó la página puente en GitHub Pages (§3.3) y la conexión automática en *Conexión*. |
| 2026-12-16 | Caché por capturas (ranking 6 h, tendencias 24 h), botón "Actualizar desde ML", script `scripts.ml_probe` para validar con pocas llamadas. |
| 2026-12-09 | Documentado bloqueo de alta en DevCenter y solicitud a Open Platform (§3.6). |
| 2026-12-05 | Versión inicial: backend FastAPI + frontend React; conector Mercado Libre (OAuth PKCE, más vendidos, tendencias, búsqueda con estadísticas, histórico de capturas). |

## 10. Publicar en Vercel (producción)

Arquitectura: un proyecto de Vercel con dos *servicios* (`vercel.json`): el frontend (Vite, estático) en `/` y la API (FastAPI, función Python) en `/api`. Mismo dominio, sin CORS. Base de datos: **Neon** (Postgres gratis, se crea desde Vercel).

### 10.1 Qué protege la publicación
- **Login obligatorio** (usuario y contraseña de cada uno). Sin sesión, la API no devuelve nada; si falta configurar algo, **queda cerrada** ("Falta configurar el servidor") en vez de abierta.
- Contraseñas guardadas sólo como hash (PBKDF2, 600.000 iteraciones). Sesión en cookie `HttpOnly` + `Secure` + `SameSite=Lax` firmada; dura `SESSION_HOURS` (72 h). Cambiar `SESSION_SECRET` cierra todas las sesiones.
- 5 intentos fallidos en 15 min bloquean ese usuario 15 min (y 20 fallos bloquean la IP).
- **Tope diario de llamadas a ML** (`ML_DAILY_CALL_BUDGET`, 200 por defecto), compartido entre todas las instancias y pestañas. Se ve en el menú lateral ("Llamadas a ML hoy").
- Cabeceras: CSP estricta (sólo scripts propios; imágenes de `http2.mlstatic.com`), HSTS, `X-Frame-Options: DENY`, `noindex`. La API responde `no-store` (ningún navegador/proxy guarda los datos). Sin `/docs` en producción.

### 10.2 Pasos (una sola vez)

**A. Importar el proyecto** (pantalla *New Project* de Vercel)
1. *Root Directory*: `./` · *Application Preset*: **Services** (no tocar *Import single project*).
2. Abrir **Environment Variables** y cargar (marcar sólo el entorno **Production**):

| Variable | Valor |
|---|---|
| `TOKEN_ENCRYPTION_KEY` | **La misma** que está en `backend/.env` (si no, la conexión con ML copiada no se puede leer) |
| `ML_CLIENT_ID` | La misma de `backend/.env` |
| `ML_CLIENT_SECRET` | La misma de `backend/.env` |
| `ML_REDIRECT_URI` | `https://gusoliva85.github.io/Evaluacion_de_Mercado/callback.html` |
| `AUTH_USERS` | Salida de `uv run python -m scripts.hash_password <usuario>` para cada uno, unidas con `;` |
| `SESSION_SECRET` | Salida de `uv run python -c "import secrets; print(secrets.token_urlsafe(48))"` |

   Los valores se pegan **directamente en Vercel** (nunca en chats ni en el repo).
3. **Deploy**. Sin base todavía, la API queda cerrada (es lo esperado).

**B. Base de datos**
4. En el proyecto: **Storage → Create Database → Neon** → crear (plan Free, región **Washington, D.C. / US East**: es donde corren por defecto las funciones de Vercel, así cada consulta a la base es rápida) y **conectarla al proyecto** dejando el prefijo por defecto (crea `DATABASE_URL`).
5. **Deployments → ⋯ → Redeploy**. Al arrancar, el backend crea las tablas solo.

**C. Llevar lo ya descargado (0 llamadas a ML)**
6. Copiar el valor de `DATABASE_URL` (Storage → la base → *.env.local* → mostrar) y pegarlo en `backend/.env` como `DATABASE_URL=…`.
7. Desde `backend/`: `uv run python -m scripts.copy_to_database`. Copia caché, categorías, capturas y la conexión con ML. Se puede repetir: no duplica.
8. Reiniciar el backend local. **Desde ahora local y producción usan la misma base**: mismos datos, misma conexión con ML y mismo tope diario. Es a propósito: el refresh token de ML es de un solo uso; con dos bases, la primera que lo renueve dejaría a la otra desconectada.

**D. Probar**
9. Abrir `https://<proyecto>.vercel.app`, ingresar con el usuario. Si el dominio no es `evaluaciondemercado.vercel.app`, actualizar `PRODUCTION` en `callback.html` (rama `gh-pages`) para que "Conectar con Mercado Libre" vuelva a producción.

### 10.3 Operación
- Cada `git push` a `main` publica solo. Las *Preview* (otras ramas) no tienen variables → quedan cerradas.
- Agregar/quitar un usuario: regenerar `AUTH_USERS` en Vercel y *Redeploy* (quien sale de la lista pierde la sesión al instante).
- Migraciones nuevas: se aplican solas al arrancar (con lock para que varias instancias no choquen).

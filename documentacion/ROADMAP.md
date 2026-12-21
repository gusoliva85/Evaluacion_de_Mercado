# Roadmap

> **Norte del proyecto:** saber qué productos tienen demanda en Argentina, cuánto cuesta traerlos de afuera puestos acá, y cuánto se gana — con datos obtenidos por vías oficiales.

## Cómo se usa este documento

| Marca | Significado |
|---|---|
| `[x]` | Hecho y verificado |
| `[-]` | Empezado / parcialmente hecho / bloqueado (anotar por qué) |
| `[ ]` | Sin tocar |

Reglas:
1. Al terminar una tarea se marca `[x]` y se anota la fecha si es relevante. No se marca nada que no esté verificado.
2. Las tareas se pueden reescribir, dividir o mover de fase; **no se borran** tareas hechas.
3. Si aparece trabajo nuevo, se agrega en la fase que corresponda (o en *Ideas / backlog*).
4. Cada cambio relevante se registra en la [Bitácora](#bitácora) al final.
5. 👤 = tarea manual de ustedes (cuentas, solicitudes, decisiones). 🤖 = tarea de desarrollo.

## Resumen de estado

| Fase | Objetivo | Estado |
|---|---|---|
| 0 | Fundaciones del proyecto | ✅ Completa |
| 1 | Mercado Libre: acceso + visualización de datos | 🟡 App aprobada y conectada. Tendencias y catálogo OK; **más vendidos y precios bloqueados por ML (403)** |
| 2 | Histórico y capturas automáticas | 🟡 Tendencias semana a semana y relevamientos de más vendidos con movimientos; falta automatizar la captura |
| 3 | Solicitudes de acceso a plataformas internacionales | ⚪ Sin empezar |
| 4 | Conectores internacionales + emparejamiento de productos | ⚪ Sin empezar |
| 5 | Costos de importación y rentabilidad | 🟡 **Calculadora de margen** lista (carga manual); faltan tipo de cambio automático y escenarios |
| 6 | Candidatos y recomendaciones (qué traer, de dónde) | 🟡 Candidatos compartidos listos; faltan recomendaciones |
| 7 | Operación: login, despliegue, calidad | 🟡 **Publicado** en `evaluaciondemercado.vercel.app` (login, Neon compartida con local, tope de llamadas); faltan backups y CI |
| 8 | Evolución de diseño y UX | 🟢 Estilo "Grafito y naranja" aplicado (tablero, ficha, comparar); sigue en ajuste |

## Foco acordado (2026-12-21)

Lo que importa para decidir qué traer, en este orden: **1) qué se vende de verdad** (más vendidos), **2) qué está creciendo** (tendencias, qué sube y baja), **3) cuánto se vende**, y sobre todo **el margen entre vender en ML y comprar afuera**. Visitas y competencia quedan fuera por ahora.

- ✅ 🤖 **Lo más pedido** (portada, rehecha el 2026-12-21): árbol de categorías (Todo Argentina → categoría → subcategoría) y, al lado, los productos de lo más buscado ahí, del más buscado al menos. Cada búsqueda se busca **dentro de su tipo de producto** (predictor de dominios de ML): se terminó "notebook" → libros, "iphone 17" → fundas. En una categoría se omiten las búsquedas de otros rubros que ML mezcla. Se baja solo al abrir (≈2 llamadas por búsqueda, guardadas).
- ✅ 🤖 **Relevamientos a mano** del top 20 público de ML (menú Datos): secundario; ML reserva el ranking por API a integradores certificados (DPP).
- ✅ 🤖 **Tendencias semana a semana**: con las capturas guardadas, movimiento de cada búsqueda y *oportunidades tempranas* (de "en alza" a "más buscado", o 2+ semanas en alza).
- ✅ 🤖 **Calculadora de margen** por candidato.
- 👤 Relevar cada semana las categorías que interesan y tocar *Actualizar tendencias* (1 llamada).
- 👤 AliExpress (API de afiliados): traería precio del proveedor y cantidad de pedidos (otra señal de ventas).

## Plan acordado (repaso del 2026-12-20)

Foco: **demanda en Argentina → candidatos → costo de traerlo → margen**. Orden decidido con el usuario:

1. ✅ 🤖 **Candidatos compartidos** (goliva y ssoria): marcar productos desde el tablero o la ficha, con estado, notas y **precio de venta cargado a mano** (se completa solo cuando ML lo habilite). → Fase 6.0
2. 👤 **Trámites en paralelo:** AliExpress (API de afiliados) y eBay (Browse API). → Fase 3
3. ✅ 🤖 **Calculadora de margen** con datos manuales (proveedor, envío, impuestos, comisión ML) sobre cada candidato. → Fase 5
4. 🤖 Conectores eBay / AliExpress apenas aprueben, con la columna "afuera" de la ficha y de Comparar. → Fase 4
5. 🤖 Histórico automático (captura diaria programada, dentro del tope de llamadas). → Fase 2

Queda pendiente de decisión: 👤 fuente del tipo de cambio (oficial, MEP o tarjeta).

---

## Fase 0 — Fundaciones

- [x] Leer e interpretar la investigación de APIs (`guia_apis_marketplaces.md`)
- [x] Definir arquitectura (`ARQUITECTURA.md`) y decisiones iniciales (ADR 001–008)
- [x] Estructura de monorepo: `backend/` y `frontend/` separados
- [x] Backend: FastAPI por capas (api → services → connectors/repositories), configuración por `.env`
- [x] Backend: errores de dominio con respuesta JSON uniforme
- [x] Backend: SQLAlchemy + Alembic con migración inicial
- [x] Backend: tests automatizados con API de ML simulada (18 tests) + ruff
- [x] Frontend: React + TS + Vite + React Router + React Query; tokens de diseño; tema claro/oscuro
- [x] Frontend: cliente HTTP único con manejo de errores tipado
- [x] Documentación: arquitectura, documentación operativa, roadmap, skill de flujo de trabajo
- [x] 🤖 Git inicializado; repo remoto público `github.com/gusoliva85/Evaluacion_de_Mercado` con deploy key SSH propia (configurada en `core.sshCommand` del repo); push funcionando
- [ ] 🤖 Script único para levantar backend + frontend (`make dev` o similar)

## Fase 1 — Mercado Libre: acceso y visualización

**Objetivo:** ver con datos reales más vendidos, tendencias y precios de Mercado Libre Argentina.

### 1.1 Acceso (👤 manual)
- [x] 👤 Cuenta ML Argentina con datos/identidad validados
- [x] 👤 Crear aplicación en DevCenter (ver `DOCUMENTACION.md` §3.2): scopes `read` + `offline_access`, PKCE, redirect URI — bloqueado el 2026-12-09 ("no tenés permisos…"); **desbloqueado el 2026-12-16**; creada y aprobada (ver abajo)
- [x] 👤 Revisar tipo de cuenta: es cuenta personal titular; se agregó validación biométrica (2026-12-09). Sigue bloqueado. Se decide usar sólo la cuenta propia (no la del socio)
- [x] 👤 ~~Enviar solicitud de habilitación al equipo de Open Platform~~ — ya no hizo falta: la app se creó y aprobó por el formulario normal
- [x] 👤 Formulario enviado: app "Evaluacion Mercado" en estado **En revisión** (2026-12-16)
- [x] 👤 App aprobada por ML (2026-12-18)
- [ ] 👤 Revisar "Configuración de seguridad" de la app en DevCenter (puntaje 70/100) y aplicar lo recomendado que corresponda
- [x] 👤 Completar `ML_CLIENT_ID`, `ML_CLIENT_SECRET`, `ML_REDIRECT_URI` en `backend/.env`
- [x] 👤 Conectar la cuenta desde la pantalla *Conexión* (2026-12-18, vía página puente: funcionó)
- [x] 🤖 DevCenter rechazó `localhost` como redirect → página puente en GitHub Pages (rama `gh-pages`) + conexión automática en *Conexión* (2026-12-16)
- [x] GitHub Pages activo (GitHub lo habilitó solo para la rama `gh-pages`); verificado 200

### 1.2 Integración (🤖)
- [x] OAuth 2.0 + PKCE + state de un solo uso; flujo por callback y por pegado manual
- [x] Tokens cifrados en BD; renovación preventiva y ante 401; refresh rotativo con lock
- [x] Cliente HTTP con reintentos/backoff (429/5xx), mapeo de errores de ML
- [x] Categorías raíz (cache 24 h) y navegación por subcategorías
- [x] Más vendidos (`/highlights`) enriquecidos con `/items/bulk` (fallback `/items?ids=`) y `/products/{id}`
- [x] Tendencias generales y por categoría (`/trends`)
- [x] Búsqueda de publicaciones con estadísticas de precio (min, p25, mediana, promedio, p75, max)
- [x] Fallback a catálogo de productos si la búsqueda de publicaciones está prohibida
- [x] Detalle de publicación/producto con snapshot de precio
- [x] Caché por capturas para ahorrar llamadas (ranking 6 h, tendencias 24 h) + botón "Actualizar desde ML"
- [x] Script de validación única `scripts.ml_probe` (~9 llamadas, guarda respuestas crudas)
- [x] 👤 Formulario de DevCenter: propósito **Personal** (decisión del usuario: sólo consulta), uso previsto "Consultar métricas e informes", enlace de demo = README del repo público
- [x] Prueba única contra la API real (9 llamadas en total). Resultado en `DOCUMENTACION.md` §3.5
- [ ] 🤖 Evaluar token de aplicación (flujo *Client Credentials*, habilitado en la app) para recursos públicos sin depender de la cuenta conectada
- [-] 🤖 **Validar cada endpoint contra la API real**: categorías, tendencias y catálogo OK y el parseo coincide; **más vendidos, `/products/{id}/items` y `/sites/MLA/search` dan 403** (PolicyAgent)
- [-] 👤 Pedir a ML acceso a `/highlights` y `/products/{id}/items`: *Métricas del negocio* y *Publicación y sincronización* ya están en lectura y en el token, y siguen en 403 (2026-12-21) → consulta a soporte: el canal de *Métricas* es **exclusivo para integradores certificados del DPP** (2026-12-21). Se asume sin acceso a más vendidos por API. `/sites/MLA/search` está cerrado para apps de terceros (no se pide)
- [x] 🤖 Caché de respuestas en BD con vencimiento por recurso y caché negativa de 403 (ADR 010); importador de muestras (0 llamadas)
- [x] 🤖 Pantallas nuevas con lo disponible: **Catálogo** + ficha de producto, **Categorías** (publicaciones por subcategoría), **Datos crudos** (todo lo que trae ML, en JSON)
- [ ] 👤🤖 Revisar juntos qué datos sirven y cuáles no (a partir de *Datos crudos*)
- [x] 🤖 Registrar qué endpoints quedaron habilitados/denegados (tabla en `DOCUMENTACION.md` §3.5)
- [ ] 🤖 Detalle de producto en pantalla propia (atributos, marca, modelo, GTIN, vendedor)
- [ ] 🤖 Ranking filtrado por atributo (p. ej. marca) — `?attribute=&attributeValue=`
- [ ] 🤖 Comisiones de venta de ML por categoría/precio (necesario para Fase 5)

### 1.3 Visualización (🤖)
- [x] **Lo más pedido a nivel producto** (portada): top 20 términos más buscados → 3 productos de catálogo por término, sin repetidos, con el término que lo trajo. Se arma con botón (~1 llamada por término faltante); después se lee de la caché (0 llamadas) (2026-12-19)
- [x] Lo más pedido por rubro: top 5 términos → productos, se completa solo al abrir el rubro (≤ 5 llamadas la primera vez) (2026-12-19)
- [x] División por público (Hombre / Mujer / Niños / Bebés / Unisex / General) según atributos `GENDER`, `AGE_GROUP`, `IS_INFANT` (2026-12-19)
- [-] División por rango de precio: estructura lista, sin datos porque ML no informa precios (catálogo sin precio, búsqueda bloqueada) (2026-12-19)
- [ ] 🤖 Reemplazar la fuente "búsquedas" por el ranking real (`/highlights`) cuando ML lo habilite (el contrato ya trae `source`)
- [-] 🤖 Sección **Todos los datos**: en gran parte cubierta por la ficha (todos los atributos legibles) y *Datos crudos*. Queda: listado de todos los productos guardados (no sólo los de lo más pedido)
- [x] Pantalla *Conexión*
- [x] Pantalla *Más vendidos* (Top 20, precios, imágenes, envío gratis, estadísticas) — fuera del menú hasta que ML habilite `/highlights`
- [x] Pantalla *Tendencias* (chips clicables → búsqueda)
- [x] Pantalla *Búsqueda y precios* (fuera del menú: ML bloquea la búsqueda; la ruta `/busqueda` sigue)
- [x] Pantalla *Histórico* (lista de capturas)
- [ ] 🤖 Paginación en búsqueda (más de 50 resultados)
- [ ] 🤖 Exportar a CSV/Excel (ranking, búsqueda)

**Criterio de cierre de Fase 1:** las 5 pantallas muestran datos reales de ML, y está documentado qué datos entrega y cuáles no.

## Fase 2 — Histórico y capturas automáticas

- [x] Modelo de snapshots (rankings, tendencias, precios) con fecha UTC
- [x] Cada consulta de ranking/tendencias se guarda automáticamente
- [ ] 🤖 Lista de "categorías vigiladas" (elegidas por ustedes) en BD + pantalla para gestionarlas
- [ ] 🤖 Scheduler: ranking diario y tendencias semanales de las categorías vigiladas (`backend/app/jobs/`)
- [ ] 🤖 Ver una captura concreta y compararla con la anterior (entra / sale / sube / baja)
- [ ] 🤖 Gráfico de evolución de posición de un producto en el ranking
- [ ] 🤖 Gráfico de evolución de precio de un producto
- [ ] 🤖 Detección de "nuevos en el top" y "tendencias en ascenso"
- [ ] 🤖 Política de retención/limpieza de snapshots

## Fase 3 — Solicitudes de acceso internacionales (👤, en paralelo con 1 y 2)

> Pedirlas temprano: las aprobaciones pueden demorar. **Paso a paso de eBay y AliExpress: `ACCESOS_EBAY_ALIEXPRESS.md`** (con planilla de avance). Textos del resto en `guia_apis_marketplaces.md`.

- [x] 🤖 Guía paso a paso para eBay y AliExpress (`ACCESOS_EBAY_ALIEXPRESS.md`) (2026-12-20)
- [ ] 👤 AliExpress: alta en Portals/Open Platform y solicitud de Affiliate API (búsqueda, detalle, envío a AR)
- [ ] 👤 Alibaba.com: solicitud buyer-side (Product Search/Detail, Supplier, MOQ, tiered pricing)
- [ ] 👤 eBay: cuenta Developer + keyset de producción para Browse API
- [ ] 🤖 eBay: endpoint público de notificaciones de borrado de cuentas (`/api/v1/ebay/account-deletion`, desafío SHA-256 + token): sin esto eBay no activa el keyset de producción
- [ ] 👤 Temu: solicitud de Research Project (baja prioridad, aprobación incierta)
- [ ] 👤 Registrar respuesta de cada plataforma (aprobado / rechazado / fecha / alcance) en `DOCUMENTACION.md` §4
- [ ] 👤 Decidir fuente de tipo de cambio (oficial BCRA, MEP, CCL, tarjeta) para los cálculos

## Fase 4 — Conectores internacionales y emparejamiento

- [ ] 🤖 Modelo de datos: `products` normalizados (marca, modelo, GTIN, atributos), `supplier_offers`, `product_matches`
- [ ] 🤖 Conector eBay (Browse API) — el más rápido de habilitar
- [ ] 🤖 Conector AliExpress (firma de parámetros, métodos habilitados en consola)
- [ ] 🤖 Conector Alibaba (o carga manual de cotizaciones si no hay API aprobable)
- [ ] 🤖 Carga manual de ofertas/cotizaciones de proveedores (siempre disponible como respaldo)
- [ ] 🤖 Emparejamiento ML ↔ internacional con nivel: exacta / alta / aproximada / no comparable (guía §12)
- [ ] 🤖 Pantalla de comparación: producto ML vs. ofertas internacionales
- [ ] 🤖 Conector Temu (sólo si aprueban)

## Fase 5 — Costos de importación y rentabilidad

- [ ] 🤖 Tipo de cambio diario guardado (`exchange_rates`)
- [ ] 🤖 Escenarios de importación: flete, seguro, aranceles/tributos, despacho, certificaciones, transporte local (guía §14)
- [ ] 🤖 Costos de venta en ML: comisión, envío, cuotas, publicidad, devoluciones
- [x] 🤖 Cálculo por unidad: costo puesto en Argentina, margen, ROI y precio mínimo para no perder (`services/margin.py`, Decimal). Valores generales compartidos (dólar, comisión ML, costo fijo, impuestos) en `business_params`; cada candidato puede pisar comisión e impuestos (2026-12-21)
- [ ] 🤖 Precio de venta objetivo (para un margen deseado)
- [ ] 🤖 Pantalla de simulador ("¿y si traigo 100 unidades?")
- [ ] 👤 Validar supuestos impositivos/aduaneros con despachante o contador (no usar régimen de pequeños envíos para fines comerciales)

## Fase 6 — Candidatos y recomendaciones

### 6.0 Candidatos
- [x] 🤖 Tabla `candidates` compartida (producto, búsqueda, estado, nota, precio de venta manual, quién y cuándo) + API `/candidates` (2026-12-20)
- [x] 🤖 Botón "☆ Candidato" en vista rápida y ficha; pantalla *Candidatos* con estados (me interesa / comparando / traer / descartado), precio y nota editables (2026-12-20)
- [x] 🤖 El precio de venta (de ML si lo informa; si no, el manual) alimenta "¿Conviene traerlo?" y Comparar (2026-12-20)
- [x] 🤖 Margen en Candidatos (columna + desglose editable), en la ficha y en Comparar ("Mayor margen") (2026-12-21)
- [x] 🤖 Marcar como candidato un producto de *Más vendidos* cargado a mano (2026-12-21)

### 6.1 Recomendaciones

- [ ] 🤖 Score por producto: demanda (ranking + tendencia + estabilidad) × margen × riesgo (competencia, certificaciones, volumen/peso)
- [ ] 🤖 Ranking de oportunidades: qué traer, de qué plataforma, a qué precio vender
- [ ] 🤖 Explicación de cada recomendación (qué datos la justifican y cuáles faltan)
- [ ] 🤖 Alertas: nueva oportunidad, cambio fuerte de precio, producto que entra al top

## Fase 7 — Operación, seguridad y calidad

- [x] 🤖 Login propio para los 2 usuarios: hash PBKDF2, cookie firmada, anti-CSRF, bloqueo de intentos, cerrado por defecto en producción (2026-12-19)
- [x] 🤖 Soporte PostgreSQL (Neon) con migraciones automáticas al arrancar; probado con Postgres 17 real (migraciones, copia, concurrencia) (2026-12-19)
- [x] 🤖 Script `scripts.copy_to_database`: lleva la base local a Postgres sin llamar a ML (2026-12-19)
- [x] 🤖 Tope diario de llamadas reales a ML (200) + contador visible en el menú (2026-12-19)
- [x] 🤖 Configuración de Vercel (`vercel.json`, servicios frontend + API, cabeceras de seguridad, CSP) (2026-12-19)
- [x] 🤖 Página puente: vuelve a producción o a local según el `state` (2026-12-19)
- [x] 👤 Crear el proyecto en Vercel y cargar variables (DOCUMENTACION §10.2 A) (2026-12-20)
- [x] 👤 Crear la base Neon desde Vercel y pegar `DATABASE_URL` en `backend/.env` (§10.2 B–C) (2026-12-20)
- [x] 🤖 Copiar la base local a Neon y verificar la URL publicada (§10.2 C–D): 55 respuestas, 156 categorías, token, histórico; login y "Lo más pedido" (59 productos) OK con 0 llamadas (2026-12-20)
- [x] 🤖 Despliegue con HTTPS en Vercel (2026-12-20)
- [ ] 👤 Cambiar la contraseña de la base Neon (quedó escrita en el chat) y actualizarla en Vercel y en `backend/.env`
- [ ] 👤 Probar "Conectar con Mercado Libre" desde producción la próxima vez que haga falta reconectar
- [ ] 🤖 Docker / docker-compose (ya no es necesario para publicar; queda opcional)
- [ ] 🤖 Backups de la base
- [ ] 🤖 CI (tests + lint en cada push)
- [ ] 🤖 Tests del frontend (Vitest + Testing Library)
- [ ] 🤖 Generar tipos TS desde OpenAPI (evita desincronizar `api/types.ts`)
- [-] 🤖 Logs estructurados y registro de consumo de cuota por API (consumo diario de ML ✅; logs estructurados pendientes)

## Fase 8 — Diseño y UX (continuo)

- [x] Base visual con tokens (claro/oscuro), layout con navegación lateral, responsive básico
- [x] 🤖 Rediseño neumórfico premium (Stone 60 / Jet 30 / Rocket 10), glass, transiciones y hovers (2026-12-19) — reemplazado por "Grafito y naranja" el 2026-12-20
- [x] 🤖 Portada "Lo más vendido" por rubros (0 llamadas) + pantalla de rubro con ranking, búsquedas y subrubros (los rubros pasaron a la sección *Rubros*)
- [ ] 🤖 Dashboard con movimientos (entra/sale del top, tendencias nuevas) cuando haya histórico
- [-] 🤖 Gráficos: barras propias en CSS (subrubros); falta evolución de precio/posición
- [x] 🤖 Identidad visual: paleta Stone/Jet/Rocket, tipografía Sora (logo: pendiente)
- [x] 🤖 Portada sin la tarjeta "Foco" (no aportaba) (2026-12-20)
- [x] 🤖 5 propuestas de frontend con datos reales + 3 variantes de estilo de la mezcla elegida (tablero + ficha). **Elegido: "Grafito y naranja"** (2026-12-20)
- [x] 🤖 Aplicado a toda la app: tokens planos, menú Demanda / Productos / Datos, portada = tablero con vista rápida, sección Rubros propia. Guía en `.claude/skills/flujo-de-trabajo/ESTILO.md` (ADR 019) (2026-12-20)
- [x] 🤖 Ficha ordenada con estructura fija (encabezado · columna principal · columna lateral de decisión) y bloques estándar `Panel` + `KV`; vista rápida más grande con acciones arriba; el scroll vuelve arriba al cambiar de pantalla (2026-12-20)
- [x] 🤖 Ficha de producto completa: características agrupadas, calidad del dato, GTIN, búsqueda y posición, "¿Conviene traerlo?", similares. Desde el tablero no gasta llamadas (2026-12-20)
- [x] 🤖 Pantalla **Comparar** (hasta 4 productos, diferencias resaltadas, columna reservada para AliExpress); 0 llamadas (ADR 021) (2026-12-20)
- [x] 🤖 Marcar coincidencias dudosas (`match_warning`, ADR 020): accesorio en vez del producto, sin palabras en común, falta el modelo. Con datos reales: 13 de 59 productos; filtro "Ocultar dudosos" (2026-12-20)
- [x] 🤖 Ficha con la **distribución de Mercado Libre** (propuesta C de 3 mockups): fotos | datos con cartel "N.º MÁS BUSCADO", precio y "Lo que tenés que saber"; pestañas Características / Descripción / Datos del registro; caja "¿Conviene traerlo?" en grafito + similares a la derecha. Formato guardado en `ESTILO.md` (2026-12-20)
- [x] 🤖 **Lo más pedido como vidriera** (versión 2 de 2 mockups): banda en grafito con los números del día, chips de "Búsquedas del momento" que filtran, filtros (público, uno por búsqueda, ocultar dudosos, orden) y grilla de tarjetas estilo ML; reemplaza la tabla con vista rápida (también en la pantalla de rubro). Formato en `ESTILO.md` (2026-12-20)
- [x] 🤖 **Lo más buscado** unificado (propuesta 3 de 3 mockups): índice de rubros + detalle con ranking de búsquedas, cifras y vidriera; 2.ª entrada del menú. Reemplaza *Rubros* y la pantalla de términos (redirecciones desde `/rubros` y `/tendencias`). Formato en `ESTILO.md` (2026-12-21)
- [x] 🤖 **Tendencias bien interpretadas**: la lista de ML son 3 bloques (1–10 mayor crecimiento · 11–30 más deseadas = mayor volumen · 31–50 populares), no un ranking 1–50. "Lo más buscado" y "Lo más pedido" usan el bloque **más deseadas**; "en alza" y "ganando búsquedas" se muestran aparte. Curado de términos (`services/trend_curation.py`): limpieza de tipeo y descarte de navegación, tiendas, otros comercios, el sitio y criaderos, con motivo visible. Fecha de los datos en pantalla (2026-12-21)
- [ ] 🤖 Lo más pedido: completar los productos de los términos nuevos del bloque correcto (~10 llamadas en general, ~5 por rubro abierto)
- [ ] 🤖 `/mercadolibre/overview` lento contra Neon desde local (~78 s: ~130 consultas, una tanda por cada uno de los 32 rubros). Juntar las consultas. En la portada sólo se usa para el aviso de "más vendidos no habilitado"
- [ ] 🤖 Revisar en celular (menú, tabla, ficha) y ajustar
- [ ] 🤖 Ordenar la tabla del tablero por columna; buscar dentro de la lista
- [ ] 🤖 Detectar datos imposibles en fichas (p. ej. RAM mayor que la memoria interna) y marcarlos
- [ ] 🤖 Evaluar librería de componentes / Tailwind
- [ ] 🤖 Filtros avanzados y tablas ordenables

## Ideas / backlog (sin fase asignada)

- Análisis de competencia: cantidad de vendedores por producto, concentración, reputación.
- Estacionalidad (comparar mismo período en años distintos, cuando haya histórico).
- Keepa (pago) para histórico de precios de Amazon, si se justifica.
- Notificaciones por Telegram/email.

---

## Bitácora

| Fecha | Qué se hizo | Próximo paso |
|---|---|---|
| 2026-12-05 | Fase 0 completa. Fase 1: integración y pantallas implementadas y testeadas con API simulada. Verificado que la API de ML exige token para todo (403 sin token, incluso categorías). | 👤 Crear la app en DevCenter, completar `.env`, conectar la cuenta → 🤖 validar endpoints con datos reales. |
| 2026-12-09 | Intento de crear la app en DevCenter: la cuenta no tiene permiso para crear aplicaciones; ML indica contactar a Open Platform. Fase 1 bloqueada en ese paso. | 👤 Revisar tipo de cuenta, probar con la cuenta del socio y enviar solicitud a Open Platform. 🤖 Mientras tanto se puede avanzar Fase 3 (pedir AliExpress/eBay). |
| 2026-12-09 | Cuenta revisada: personal y titular; se agregó validación por huella. DevCenter sigue negando la creación. | 👤 Reintentar en 24–48 h (la validación puede demorar en propagarse) y, si sigue, enviar solicitud a Open Platform (§3.6). |
| 2026-12-16 | ML habilitó el formulario de creación de apps. Se agregó caché por capturas y script de validación con pocas llamadas. 20 tests OK. | 👤 Completar formulario, cargar `.env`, conectar y correr `scripts.ml_probe` → 🤖 ajustar parseo con las respuestas guardadas. |
| 2026-12-16 | Repo GitHub público creado; README reescrito como página de presentación (sirve de enlace de demo para DevCenter). Deploy key SSH generada. | 👤 Agregar deploy key con escritura → 🤖 push. 👤 Terminar formulario DevCenter con el link del repo. |
| 2026-12-16 | Código subido a GitHub. Definida la configuración de scopes de la app (Authorization Code + Refresh Token + PKCE, sólo negocio Mercado Libre, sin permisos extra ni tópicos). | 👤 Enviar a validación y esperar el email de aprobación. |
| 2026-12-16 | ML rechazó `localhost` como Redirect URI. Se creó la página puente en GitHub Pages y la conexión automática. | 👤 Activar GitHub Pages, cargar el nuevo Redirect URI en DevCenter y enviar a validación. |
| 2026-12-16 | App enviada a validación; figura "En revisión" en DevCenter. Se pausa el desarrollo hasta la aprobación, para no construir sobre datos sin verificar. | 👤 Al aprobarse: cargar App ID y Secret Key en `backend/.env`, conectar la cuenta → correr `scripts.ml_probe` (única vez). |
| 2026-12-18 | App aprobada, cuenta conectada (la página puente funcionó). Prueba real con 9 llamadas: OK categorías, tendencias (50+50) y catálogo (sin precio); 403 en más vendidos, precios por vendedor y búsqueda de publicaciones. | 👤 Probar *Métricas del negocio* (lectura) en "Administrar permisos" y/o consultar a soporte de ML. 🤖 Adaptar UI a lo disponible. |
| 2026-12-18 | Pantallas para ver todo lo que trae ML (Tendencias, Catálogo, Ficha, Categorías, Datos crudos), servidas desde caché local. Verificado: 6 consultas respondidas sin ninguna llamada a ML. 24 tests OK. | 👤 Recorrer la app y decidir qué datos sirven. 👤 Gestionar acceso a más vendidos y precios. |
| 2026-12-19 | Rediseño completo neumórfico y foco en "lo más vendido" por rubro. Portada sin llamadas; rubro con ~3 llamadas la primera vez. Más vendidos sigue bloqueado por ML: se muestra lo más buscado, rotulado como búsquedas. 27 tests OK. | 👤 Gestionar habilitación de `/highlights` (permiso *Métricas del negocio* o soporte ML). |
| 2026-12-19 | Neumorphism suavizado: relieve sólo en tarjetas principales, botones y campos; elementos secundarios planos. | Definir con el usuario el enfoque de "lo más pedido a nivel producto" y el explorador de todos los datos. |
| 2026-12-19 | Definido con el usuario: búsquedas→productos (hasta que ML habilite el ranking), divisiones rubro/público/precio, volumen medio (20 general + 5 por rubro), AliExpress primero. Implementado "Lo más pedido": endpoint `/mercadolibre/demand`, portada y rubro. Lista general armada con 14 llamadas reales (59 productos de 20 términos). Lectura posterior: 0 llamadas. 30 tests OK. | Paso 3: sección "Todos los datos". |
| 2026-12-19 | Preparado para Vercel: login de 2 usuarios, anti-CSRF, cerrado por defecto, Postgres (pg8000) con migraciones automáticas, copia de la base local (0 llamadas), tope diario de 200 llamadas a ML con contador en el menú, CSP/HSTS, puente OAuth con prefijo `p.`. Probado con Postgres 17 real: migraciones, copia idempotente, 4 arranques simultáneos, tope con 60 pedidos concurrentes (pasaron exactamente 25 de 25), y la app compilada por HTTPS en modo producción (login, portada, rubro, cierre de sesión; 0 errores de consola; 0 llamadas a ML). Se detectó y corrigió: `scope` del token > 255 caracteres (pasa a texto), hash con `$` mal interpretado por el shell, `queryClient.clear()` que trababa el login. 43 tests OK. | 👤 Crear proyecto y base en Vercel (DOCUMENTACION §10). |
| 2026-12-19 | Primer deploy en Vercel dio 500 sin mensaje en `/api/v1/session`: sin `DATABASE_URL` el backend intentaba crear `data/` en el disco de sólo lectura y se caía al importar. Corregido: el arranque ya no depende de ese directorio, `/session` y `/session/login` responden "Falta configurar… DATABASE_URL" (cerrado por defecto) y las migraciones también corren en el primer pedido si la plataforma no ejecuta el lifespan. 45 tests OK. | Conectar Neon en Vercel y redeploy. |
| 2026-12-20 | **Publicado en Vercel** (`evaluaciondemercado.vercel.app`): variables cargadas, Neon conectada, base local copiada (0 llamadas), local y producción comparten la base. Verificado login de `goliva`, "Lo más pedido" con 59 productos, ML conectado, 0/200 llamadas. Puente OAuth apuntado al dominio real. Tareas viejas de Fase 0/1 marcadas como cumplidas. | Repaso completo del roadmap con el usuario. |
| 2026-12-20 | Sacada la tarjeta "Foco" de la portada. 5 mockups de frontend con productos reales (0 llamadas a ML; 1 llamada al renovar tendencias vencidas). Hallazgo: 7 de las 20 búsquedas traen productos que no corresponden y hay fichas con datos imposibles. | 👤 Elegir dirección de diseño y responder las 3 decisiones del repaso. |
| 2026-12-20 | Estilo "Grafito y naranja" aplicado a toda la app y guardado en la skill (`ESTILO.md`). Portada = tablero con vista rápida; ficha nueva; pantalla Comparar; sección Rubros. Backend: `match_warning` (coincidencia dudosa) con tests. Verificado: 46 tests, build, lint, capturas de las 4 pantallas sin errores de consola y **0 llamadas a ML**. | Repaso completo del roadmap y decisiones de próximos pasos. |
| 2026-12-20 | **Candidatos** (Fase 6.0): tabla `candidates` + migración, API `/candidates` (listar, marcar, editar estado/nota/precio, quitar) con anti-CSRF, pantalla *Candidatos* con filtros por estado, botón ☆ en vista rápida y ficha, precio manual en la ficha y en Comparar, edición optimista. La ficha también se arma con la copia guardada del candidato (0 llamadas). Verificado: 49 tests, build, lint y prueba de punta a punta en el navegador (marcar → estado → precio → nota → ficha → quitar) sin errores de consola y **0 llamadas a ML**. Migración aplicada en Neon (tabla nueva, no toca datos). | 👤 Pedir accesos de AliExpress y eBay; 🤖 calculadora de margen. |
| 2026-12-20 | Guía `ACCESOS_EBAY_ALIEXPRESS.md`: paso a paso para eBay (Browse API) y AliExpress (Affiliate API), dónde guardar cada clave, textos para formularios, planilla de avance y problemas frecuentes. Hallazgo: eBay deja el keyset de producción desactivado hasta suscribirse a las notificaciones de borrado de cuentas; como vamos a guardar publicaciones, no corresponde la excepción → hace falta un endpoint nuestro. | 👤 Empezar los trámites; 🤖 endpoint de eBay cuando lo pida el usuario. |
| 2026-12-20 | Ajustes pedidos pantalla por pantalla. *Lo más pedido*: vista rápida más grande (≈38 % del ancho, foto de 250 px, acciones debajo del nombre, entera en pantalla). *Ficha*: rehecha con estructura fija y componentes `Panel`/`KV` (sin tarjetas sueltas), reglas guardadas en `ESTILO.md`. Corregido: al abrir una ficha desde abajo de la tabla quedaba scrolleada. Build, lint y capturas a 1440 y 1100 px sin errores; 0 llamadas a ML. | Seguir con la próxima pantalla que indique el usuario. |
| 2026-12-20 | Ficha de producto rehecha con la distribución de Mercado Libre: 3 mockups con el 1.º de lo más pedido (mesa plegable), elegida la **C** (caja de decisión en grafito + pestañas). Nuevo `knowHighlights()` (medidas en una línea), `CandidateButton` con textos configurables, reglas en `ESTILO.md › Ficha`. Verificado: build, lint, ruff, 49 tests y capturas a 1440, 900 y 420 px (corregidos: foto que tapaba el texto en celular y similares apilados en ancho medio); **0 llamadas a ML**. | Seguir con la próxima pantalla que indique el usuario. |
| 2026-12-20 | *Lo más pedido* rehecho como **vidriera** estilo ML (elegida la versión 2 de 2 mockups con las 20 búsquedas reales): banda con números del día, chips de búsquedas que filtran, "uno por búsqueda", orden y tarjetas con cartel de puesto, aviso de dudoso, barra de demanda y botones de comparar/candidato. Se quitaron la tabla y la vista rápida. Verificado: build, lint, ruff, 49 tests; en el navegador a 1440, 900 y 420 px: filtrar por chip, mostrar los 59 productos y abrir la ficha, sin errores de consola y **0 llamadas a ML**. Hallazgo: `overview` tarda ~78 s desde local contra Neon (pendiente). | Optimizar `overview`; seguir con la próxima pantalla. |
| 2026-12-20 | Corregida la ficha: quedaba un hueco grande entre las fotos y las pestañas cuando la columna lateral (decisión + similares) era más alta que el bloque principal (la grilla repartía ese alto entre las dos filas). Ahora el sobrante va a la fila de las pestañas. Verificado con la caja navideña a 1874 y 1440 px (hueco de 16 px). | Mockups de "Lo más buscado". |
| 2026-12-21 | *Lo más buscado* como pantalla única (elegida la propuesta 3 de 3 mockups): índice de rubros (con datos / sin descargar, descarga individual o de todos) y detalle con banda, top de búsquedas que filtra la vidriera, cifras de la demanda y más vendidos. Se borraron `RubrosPage`, `RubroPage`, `TrendsPage`, `RubroCard` y `useCountUp`; se quitaron la lista de subrubros (queda en Categorías) y el ranking completo de más vendidos de la vieja pantalla de rubro. Verificado: build, lint, ruff, tests; en el navegador: redirecciones, filtro por término, Todo Argentina, rubro pendiente y celular a 420 px, sin errores de consola y **0 llamadas a ML**. El índice depende de `overview` (lento desde local). | Optimizar `overview`; seguir con la próxima pantalla. |
| 2026-12-21 | Revisado a pedido del usuario si "lo más buscado" era real: los datos venían de ML, pero se interpretaban mal. Según la doc oficial `/trends` trae 3 bloques y tomábamos los primeros (el de **mayor crecimiento**: picos como "ajolote" o "caja navideña") como "N.º más buscado". Ahora se usa el bloque **más deseadas** (mayor volumen; general: notebook, aire acondicionado, celulares…), los otros bloques van con su nombre, los términos se curan (descartados: buscar, tiendas oficiales, "mecado libre chile", criaderos…) y se muestra la fecha. El histórico sigue guardando la lista cruda. Verificado: ruff, 57 tests (8 nuevos), build, lint y lectura con datos reales de Neon (0 llamadas). | Completar los productos de los términos nuevos (botón de la portada). |
| 2026-12-21 | Nuevo foco acordado con el usuario: **1) más vendidos, 2) tendencias (qué sube/baja), 3) margen ML vs. afuera**; se descartan visitas y competencia. Prueba real (1 llamada, sin caché): `/highlights` sigue en 403 aunque el token ya tiene *Métricas del negocio* y *Publicación y sincronización* → bloqueo de política de ML, no de permisos. | 👤 Consulta a soporte de developers de ML. 🤖 Calculadora de margen y tendencias semanales (no dependen del bloqueo). |
| 2026-12-21 | Intento de ticket a soporte de developers: *Accesos* no tiene opciones aplicables y *Productos → Métricas* es "canal exclusivo para integradores certificados del Developer Partner Program". Conclusión: más vendidos por API no está al alcance de la app. | 👤 Decidir plan B para la señal de ventas (carga manual asistida / AliExpress). 🤖 Calculadora de margen. |
| 2026-12-21 | **Ficha de producto sin perder la navegación.** Desde Lo más pedido la ficha abre en `/producto/:id?cat=` (el menú sigue en *Lo más pedido* y el volver dice *← Volver a Lo más pedido · {categoría}*); desde Catálogo/Comparar/Candidatos sigue en `/catalogo/:id` con *← Volver*. Nueva sección **Este puesto lo comparten N productos** (los de la misma búsqueda, elegibles sin salir de la ficha; marca *Estás viendo*). *Similares* pasa a *Del mismo tipo, en otras búsquedas* (mismo dominio, otra búsqueda). La etiqueta "Calidad pobre" pasa a "Ficha de ML · pocos datos (N)". Verificado: build, lint, recorrido con 0 llamadas. | — |
| 2026-12-21 | **Vuelta atrás de las tarjetas de categoría** (pedido del usuario: no le gustaron). Las búsquedas genéricas (notebook, celulares…) vuelven a mostrar productos con foto como las demás. Se mantienen *Ver los N productos* + *← Volver a todas las búsquedas* y se muestra **una tarjeta por búsqueda en todas las vistas** (antes, en categorías, se repetían hasta 3 por búsqueda en la grilla). Verificado: 81 tests, build, lint, recorrido con 0 llamadas. | — |
| 2026-12-21 | **Búsquedas genéricas y navegación más clara.** El usuario notó "Celulares LG" como producto de «celulares»: el buscador de catálogo sólo trae fichas con esa palabra en el nombre (marcas chicas, sin precio ni ventas) y ML no permite buscar un tipo de producto sin texto (probado: error). Ahora las búsquedas que nombran el tipo de producto sin marca ni modelo (`is_generic`: notebook, celulares, heladera, lavarropas, microondas, aire acondicionado) se muestran como **tarjeta de categoría** con acceso a sus modelos, sin gastar la búsqueda; las que nombran modelo siguen con productos. "Ver los N productos" abre los de una búsqueda con un botón visible *← Volver a todas las búsquedas*. Niveles de arriba del árbol como filas (‹ Todo Argentina) en vez de links subrayados. Verificado: 83 tests, build, lint, recorrido con 0 llamadas. | — |
| 2026-12-21 | **Ajustes pedidos sobre Lo más pedido y Tendencias.** 1) Árbol en tres bloques separados (migas → categoría elegida en grafito → subcategorías con sangría y línea). 2) **Nunca se gasta sin preguntar**: abrir lee lo guardado aunque sea viejo, muestra "Actualizado el … · hace N días" y ofrece *Descargar listado* / *Actualizar* / *Completar* con el costo en llamadas y lo usado hoy (`calls_to_complete`, `calls_to_refresh`; modo `stale_ok` del cliente HTTP: completar no repide lo vencido). 3) Fuera los chips de *Búsquedas del momento*. 4) **Tendencias rediseñada** como "qué se mueve" (en alza en tarjetas, oportunidades, movimientos entraron/suben/bajan/salieron, ranking en dos columnas), sin vidriera de productos y con el mismo árbol; lee sólo la captura guardada (`/trends?saved=true`). 5) Categorías con muchas subcategorías: una consulta en vez de una por fila (Computación de 14 s a ~3 s en local). Verificado: 81 tests, build, lint, recorrido sin errores y **0 llamadas** al entrar a categorías sin datos o cancelar *Actualizar*. | 👤 Probar en producción. |
| 2026-12-21 | **Portada rehecha tras la devolución del usuario** ("quiero verlo acá"): vuelve *Lo más pedido* como portada con árbol de categorías → subcategorías y vidriera automática; los relevamientos a mano pasan a *Datos*. **Arreglo de fondo de la búsqueda de productos**: `/products/search` filtrado por `domain_id` elegido con `/sites/MLA/domain_discovery/search` (reglas en `services/domain_match.py`: nombre del dominio que contiene la búsqueda → dominio de una búsqueda relacionada → primera predicción si nombra un modelo → texto prefiriendo dominios predichos); en categorías, sólo búsquedas cuyo dominio cae dentro (camino de la categoría, caché 7 días); una ficha por modelo (`parent_id`). Verificado con datos reales: general (notebook → notebooks, aire acondicionado → equipos, iphone 17 → iPhones, PS5 → consolas), Celulares y Teléfonos (omitió "mate pro x2") y Celulares y Smartphones; 79 tests, build, lint, recorrido en navegador sin errores. | 👤 Recorrer categorías de interés. 🤖 Precios: el catálogo casi nunca los trae. |
| 2026-12-21 | **Nuevo foco implementado** (3 partes): 1) **Calculadora de margen** por candidato con valores generales compartidos; 2) **Más vendidos cargados a mano** como portada (relevamientos con movimientos, semanas en el top y ventas aprox.; enlace a la página pública de ML); 3) **Tendencias semana a semana** (sube/baja/nueva/cambió de bloque, oportunidades tempranas, aviso de captura vieja). Menú: Demanda (Más vendidos, Tendencias) y Negocio (Candidatos y margen, Comparar, Catálogo). Se quitó la pantalla de más vendidos por API y la vidriera de portada (sigue dentro de Tendencias); *Actualizar* ya no pide más vendidos (403 seguro). Dos migraciones nuevas (`business_params` + costos en `candidates`; `manual_surveys`/`manual_survey_entries`). Verificado: ruff, 75 tests (+18), build, lint y recorrido en navegador con base de prueba (corregidos: "1.200" leído como 1,2 y mismo producto con/sin enlace tomado como nuevo). | 👤 Cargar el dólar y relevar las primeras categorías; 👤 tramitar AliExpress. |

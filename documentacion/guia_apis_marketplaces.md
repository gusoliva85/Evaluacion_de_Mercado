# Guía de APIs para una plataforma privada de análisis de productos
**Proyecto:** detectar productos con demanda en Argentina, comparar abastecimiento internacional y estimar rentabilidad  
**Ámbito:** uso interno de dos personas; no se ofrecerá la información a terceros.  
**Fecha de investigación:** 5 de diciembre de 2026.

> **Alcance de esta guía.** “Todas las APIs” de una plataforma puede abarcar cientos de recursos y permisos. Este documento enumera los recursos y métodos relevantes para el caso de uso descrito, más los procesos de autenticación y alta. No presenta como disponibles endpoints que la plataforma no documenta públicamente o que requieren aprobación privada. Antes de implementar, verificar en cada consola la versión vigente, permisos, límites y términos.

---

## 1. Resumen ejecutivo

La arquitectura viable para empezar es:

1. **Mercado Libre Argentina (MLA):** fuente principal para rankings de más vendidos, tendencias, categorías, publicaciones y precios.
2. **AliExpress:** primera fuente internacional para explorar catálogo y precios minoristas, sujeto a que habiliten los permisos de producto/afiliados correspondientes.
3. **Alibaba.com:** fuente prioritaria para proveedores mayoristas, MOQ y cotizaciones. La API pública no debe darse por garantizada; solicitar acceso y, mientras tanto, contemplar cotización manual o exportaciones autorizadas.
4. **Temu:** integración opcional. Su Research API requiere presentar un proyecto y obtener aprobación.
5. **eBay:** fuente complementaria con Browse API de búsqueda de publicaciones.
6. **Amazon:** no priorizar para el MVP. Sus APIs oficiales de catálogo/afiliados tienen requisitos de programa y no equivalen a una API pública de ventas de competidores.

**Importante:** ninguna API general garantiza el número exacto de unidades vendidas por cada vendedor competidor. Mercado Libre sí ofrece rankings y tendencias. Los datos de `sold_quantity` que aparezcan en ciertos productos o publicaciones tienen alcance y disponibilidad específicos; no deben confundirse con el total de ventas del marketplace ni interpretarse como una serie completa de ventas por vendedor.

---

# PARTE A — MERCADO LIBRE ARGENTINA

## 2. Alta de la aplicación y permisos

### 2.1 Enlaces oficiales

- Portal de desarrolladores: <https://developers.mercadolibre.com.ar/>
- Crear una aplicación / DevCenter: <https://developers.mercadolivre.com.br/en_us/register-your-application>
- Permisos funcionales: <https://developers.mercadolibre.com.ar/permisos-funcionales>
- Autenticación y autorización: <https://developers.mercadolibre.com.ar/es_ar/que-es-mensajeria/autenticacion-y-autorizacion>
- Primeros pasos In-House: <https://developers.mercadolibre.com.ar/es_ar/administra-proyectos-aplicaciones/primeros-pasos-in-house>
- Recomendaciones de autorización y tokens: <https://developers.mercadolibre.com.ar/es_ar/registra-tu-aplicacion/recomendaciones-de-autorizacion-y-token>
- Términos y condiciones: <https://developers.mercadolibre.com.ar/es-ar-terminos-y-condiciones>

### 2.2 Qué solicitar y cómo describirlo

Crear una aplicación propia desde **Mis aplicaciones / DevCenter**. Usar una cuenta controlada por el titular del proyecto, completar los datos reales y configurar una URL HTTPS de redirección. Habilitar PKCE si el flujo elegido lo soporta; mantener el intercambio de credenciales en backend.

Para el caso de uso descrito, solicitar/configurar:

- **Scope de lectura (`read`)**: sí.
- **Scope de escritura (`write`)**: no, no van a publicar ni modificar artículos.
- **Acceso offline (`offline_access`)**: sí, si necesitan ejecutar consultas programadas sin que una persona vuelva a autorizar cada vez.
- **Permisos funcionales:** habilitar únicamente las áreas de lectura que la consola exija para los recursos concretos. No pedir Publicidad, Mensajería, Ventas/Envíos ni gestión de publicaciones si no se usarán.
- Si la consola presenta el permiso **Métricas del negocio**, revisar si el recurso específico lo requiere. No asumir que el permiso amplía el acceso a estadísticas privadas de otros vendedores.

**Texto sugerido para la descripción de la aplicación (ajustar a los límites del formulario):**

> “Herramienta privada de investigación interna para dos usuarios. Consulta información pública y recursos autorizados de catálogo, categorías, tendencias, rankings y publicaciones de Mercado Libre Argentina para comparar demanda y precios de productos con opciones de abastecimiento internacional. No publica artículos, no gestiona ventas, no automatiza compras y no redistribuye datos a terceros.”

No hay que afirmar que Mercado Libre aprobó un uso hasta que la aplicación esté registrada y los permisos estén concedidos. Si un recurso devuelve 401/403 o requiere un permiso adicional, revisar la documentación y solicitar el permiso correspondiente por el canal oficial; no intentar eludir la restricción.

### 2.3 ¿Hace falta ser vendedor?

No para empezar con recursos públicos de consulta que estén habilitados para la aplicación. Los recursos privados de una cuenta (órdenes, ventas, mensajes, datos de vendedor, etc.) requieren autorización de esa cuenta y permisos adecuados. Para este proyecto no se recomienda pedir acceso a datos privados de vendedores competidores.

### 2.4 OAuth 2.0: flujo recomendado

Mercado Libre usa Authorization Code del lado servidor para recursos autorizados.

1. Registrar `redirect_uri` HTTPS.
2. Enviar al usuario a la URL de autorización de Mercado Libre con `client_id`, `response_type=code`, `redirect_uri` y `state`; incorporar PKCE si se habilitó.
3. Recibir `code` en el callback y validar `state`.
4. Intercambiar el código por tokens con `POST /oauth/token`.
5. Guardar de forma segura `access_token` y `refresh_token`.
6. Renovar cuando corresponda. El refresh token es rotativo y de un solo uso: guardar inmediatamente el nuevo token devuelto y dejar de usar el anterior.

**Ejemplo de intercambio de código:**

```bash
curl -X POST 'https://api.mercadolibre.com/oauth/token' \
  -H 'accept: application/json' \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data-urlencode 'grant_type=authorization_code' \
  --data-urlencode 'client_id=APP_ID' \
  --data-urlencode 'client_secret=APP_SECRET' \
  --data-urlencode 'code=AUTHORIZATION_CODE' \
  --data-urlencode 'redirect_uri=https://tu-dominio.example/oauth/callback'
```

**Ejemplo de renovación:**

```bash
curl -X POST 'https://api.mercadolibre.com/oauth/token' \
  -H 'accept: application/json' \
  -H 'content-type: application/x-www-form-urlencoded' \
  --data-urlencode 'grant_type=refresh_token' \
  --data-urlencode 'client_id=APP_ID' \
  --data-urlencode 'client_secret=APP_SECRET' \
  --data-urlencode 'refresh_token=ULTIMO_REFRESH_TOKEN'
```

La duración del token debe leerse de `expires_in` en la respuesta; no codificar una duración fija. La documentación consultada describe access tokens de seis horas y refresh tokens de un solo uso/rotativos, pero la respuesta real de la API es la fuente operativa.

**Todas las llamadas autenticadas llevan:**

```http
Authorization: Bearer ACCESS_TOKEN
```

Nunca poner `client_secret`, access token o refresh token en el frontend, en repositorios Git ni en logs.

---

## 3. Endpoints de Mercado Libre que sirven para el proyecto

Base URL:

```text
https://api.mercadolibre.com
```

Sitio argentino:

```text
MLA
```

### 3.1 Rankings de más vendidos — prioridad máxima

Documentación:  
<https://developers.mercadolibre.com.ar/es_ar/api-docs-es/mas-vendidos-en-mercado-libre>

| Método | Endpoint | Para qué sirve |
|---|---|---|
| GET | `/highlights/MLA/category/{CATEGORY_ID}` | Top 20 productos/ítems de una categoría |
| GET | `/highlights/MLA/category/{CATEGORY_ID}?attribute={ATTRIBUTE_ID}&attributeValue={VALUE_ID}` | Top de categoría filtrado por atributo, por ejemplo marca |
| GET | `/highlights/MLA/product/{PRODUCT_ID}` | Posición de un producto de catálogo en el ranking |
| GET | `/highlights/MLA/item/{ITEM_ID}` | Posición de una publicación específica en el ranking |

Ejemplo:

```bash
curl -H "Authorization: Bearer $ML_ACCESS_TOKEN" \
  "https://api.mercadolibre.com/highlights/MLA/category/MLA1055"
```

El resultado incluye `query_data` y `content`. Cada elemento del contenido puede incluir `id`, `position` y `type`. Según `type`, el identificador puede representar un producto de catálogo o una publicación.

**Límite funcional:** el endpoint entrega un Top 20, no un universo completo ni unidades vendidas. Conviene guardar cada captura con fecha y categoría para construir evolución histórica.

### 3.2 Tendencias de búsqueda

Documentación:  
<https://developers.mercadolivre.com.br/en_us/en_us/trends>

| Método | Endpoint | Para qué sirve |
|---|---|---|
| GET | `/trends/MLA` | Tendencias generales de Argentina |
| GET | `/trends/MLA/{CATEGORY_ID}` | Tendencias de una categoría |

Ejemplo:

```bash
curl -H "Authorization: Bearer $ML_ACCESS_TOKEN" \
  "https://api.mercadolibre.com/trends/MLA"
```

La documentación describe listas de hasta 50 tendencias, actualización semanal y criterios de popularidad/búsqueda/crecimiento. La respuesta puede incluir `keyword` y `url`. No asumir que el ranking representa ventas: representa tendencias de búsqueda.

### 3.3 Búsqueda de publicaciones y precios

Documentación:  
<https://developers.mercadolibre.com.ar/api-docs/items-y-busquedas>

| Método | Endpoint | Uso |
|---|---|---|
| GET | `/sites/MLA/search?q={QUERY}` | Buscar publicaciones por texto |
| GET | `/sites/MLA/search?category={CATEGORY_ID}` | Buscar dentro de una categoría |
| GET | `/sites/MLA/search?q={QUERY}&category={CATEGORY_ID}` | Combinar término y categoría |
| GET | `/sites/MLA/search?seller_id={SELLER_ID}` | Consultar publicaciones activas de un vendedor |
| GET | `/sites/MLA/search?nickname={NICKNAME}` | Consultar por nickname |
| GET | `/users/{USER_ID}/items/search` | Listar IDs de publicaciones de un vendedor |
| GET | `/users/{USER_ID}/items/search?status=active` | Filtrar publicaciones por estado |
| GET | `/users/{USER_ID}/items/search?include_filters=true` | Solicitar filtros disponibles |
| GET | `/users/{USER_ID}/items/search?search_type=scan` | Recorrido de grandes listados del vendedor, siguiendo `scroll_id` |

Ejemplo de búsqueda:

```bash
curl -G \
  -H "Authorization: Bearer $ML_ACCESS_TOKEN" \
  --data-urlencode "q=freidora de aire 5 litros" \
  "https://api.mercadolibre.com/sites/MLA/search"
```

Parámetros útiles de búsqueda, sujetos a los filtros disponibles que devuelva la propia consulta:

- `q`: texto de búsqueda.
- `category`: categoría.
- `seller_id`: vendedor.
- `sort`: orden disponible (por ejemplo, `price_asc` si aparece entre los soportados).
- `limit` y `offset`: paginación.
- `shipping_cost=free`: ejemplo de filtro de envío gratis documentado en búsquedas.
- `condition`: condición, si está disponible como filtro para la consulta.

**Regla:** no inventar filtros ni valores. Consultar `available_filters` y `available_sorts` de la respuesta y usar los IDs que devuelve Mercado Libre. La búsqueda puede tener límites de paginación y de resultados; no tratarla como descarga ilimitada del marketplace.

### 3.4 Detalle de publicaciones

| Método | Endpoint | Uso |
|---|---|---|
| GET | `/items/{ITEM_ID}` | Detalle de publicación: título, precio, moneda, categoría, vendedor, condición, permalink, atributos, disponibilidad referencial, etc. |
| GET | `/items/{ITEM_ID}/description` | Descripción del artículo |
| GET | `/items/{ITEM_ID}/prices` | Información de precios de la publicación, cuando esté habilitada para el recurso |
| GET | `/items/{ITEM_ID}/sale_terms` | Condiciones de venta asociadas, si se requieren |
| GET | `/items/{ITEM_ID}/shipping` | Información logística del artículo, cuando esté disponible para el recurso |

Ejemplo:

```bash
curl -H "Authorization: Bearer $ML_ACCESS_TOKEN" \
  "https://api.mercadolibre.com/items/MLA123456789"
```

No todos los campos están disponibles para todos los artículos. La cantidad disponible puede estar presentada en rangos/referencias, no como inventario exacto. No inferir unidades vendidas a partir del stock publicado.

### 3.5 Consulta masiva de publicaciones — usar el endpoint actual

La documentación más reciente consultada indica migrar las consultas múltiples antiguas a `/items/bulk`.

| Método | Endpoint | Uso |
|---|---|---|
| GET | `/items/bulk?ids={ID1},{ID2}` | Obtener varios artículos en una llamada |
| GET | `/items/bulk?ids={ID1},{ID2}&attributes=body.id,body.title,body.price,body.category_id` | Seleccionar campos concretos |

Ejemplo:

```bash
curl -H "Authorization: Bearer $ML_ACCESS_TOKEN" \
  "https://api.mercadolibre.com/items/bulk?ids=MLA123456789,MLA987654321&attributes=body.id,body.title,body.price,body.currency_id,body.category_id"
```

La documentación señala que los endpoints `/items?ids=` y `/users?ids=` están en proceso de deprecación y deben reemplazarse por `/items/bulk?ids=` y `/users/bulk?ids=`. Para una implementación nueva, usar `/items/bulk`.

### 3.6 Catálogo de productos

Documentación:  
<https://developers.mercadolibre.com.ar/en_us/api-docs/products-search>

| Método | Endpoint | Uso |
|---|---|---|
| GET | `/products/search?site_id=MLA&q={QUERY}` | Buscar productos de catálogo, sujeto a filtros y permisos |
| GET | `/products/{PRODUCT_ID}` | Detalle de producto de catálogo |
| GET | `/products/{PRODUCT_ID}/items` | Publicaciones asociadas a un producto, si el recurso está habilitado |

Ejemplo de búsqueda documentado para un caso de catálogo:

```bash
curl -H "Authorization: Bearer $ML_ACCESS_TOKEN" \
  "https://api.mercadolibre.com/products/search?status=active&site_id=MLA&q=freidora%20de%20aire"
```

Ejemplo de detalle:

```bash
curl -H "Authorization: Bearer $ML_ACCESS_TOKEN" \
  "https://api.mercadolibre.com/products/MLA14719808"
```

La ficha de catálogo ayuda a reconocer modelo, marca, atributos y datos estructurados. En ciertos productos puede aparecer `sold_quantity`; tratarlo como dato del recurso/producto concreto y no como cifra total de ventas de todos los vendedores.

### 3.7 Sitios, categorías, dominios y atributos

Documentación:  
<https://developers.mercadolibre.com.ar/es_ar/dominios-y-categorias>  
<https://developers.mercadolibre.com.ar/es_ar/validador-de-publicaciones/categorias-y-atributos>

| Método | Endpoint | Uso |
|---|---|---|
| GET | `/sites` | Lista de sitios |
| GET | `/sites/MLA` | Datos del sitio argentino |
| GET | `/sites/MLA/categories` | Categorías de Argentina |
| GET | `/categories/{CATEGORY_ID}` | Detalle de categoría |
| GET | `/categories/{CATEGORY_ID}/attributes` | Atributos aplicables a la categoría |
| GET | `/domains/{DOMAIN_ID}` | Información del dominio, si se necesita |
| GET | `/sites/MLA/domain_discovery/search?q={QUERY}` | Descubrir dominio/categoría a partir de texto, sujeto a disponibilidad documentada |

Ejemplo:

```bash
curl "https://api.mercadolibre.com/sites/MLA/categories"
curl "https://api.mercadolibre.com/categories/MLA1055"
curl "https://api.mercadolibre.com/categories/MLA1055/attributes"
```

**Cambio de compatibilidad:** la documentación publicada en noviembre de 2026 informa que desde el 10/12/2026 `GET /sites/{site_id}` dejará de incluir el atributo `categories`. Para el árbol de categorías usar siempre `/sites/MLA/categories`.

### 3.8 Datos de vendedores

Para analizar competencia, basta normalmente con el `seller_id` de las publicaciones y datos públicos que la API permita consultar.

| Método | Endpoint | Uso |
|---|---|---|
| GET | `/users/{USER_ID}` | Perfil/datos públicos del usuario, según campos expuestos |
| GET | `/users/{USER_ID}/items/search` | IDs de publicaciones del vendedor |
| GET | `/users/bulk?ids={USER_ID1},{USER_ID2}` | Consulta masiva de usuarios, si se necesita |

No usar datos privados de cuentas ajenas. No asumir que la reputación o el perfil público permiten conocer las ventas actuales del vendedor.

### 3.9 Recursos que NO hacen falta para el objetivo inicial

No implementar inicialmente:

- `POST/PUT/DELETE /items`: crear o modificar publicaciones.
- Órdenes/ventas privadas (`/orders`, `/orders/search`): son datos de la cuenta autorizada, no ventas completas de competidores.
- Mensajes, preguntas, reclamos y devoluciones.
- Envíos privados de vendedor.
- Publicidad y campañas.
- Gestión de stock o precios de una tienda propia.

Son recursos de operación de vendedores, no necesarios para detectar productos y comparar abastecimiento.

---

## 4. Secuencia de consultas recomendada en Mercado Libre

### Primera carga

1. `GET /sites/MLA/categories` — descargar el árbol de categorías.
2. Seleccionar categorías relevantes (electrodomésticos, informática, hogar, librería, herramientas, etc.).
3. `GET /highlights/MLA/category/{CATEGORY_ID}` — capturar Top 20.
4. `GET /trends/MLA/{CATEGORY_ID}` — capturar tendencias de esa categoría.
5. Para cada ID de tipo publicación: `GET /items/{ITEM_ID}` o agrupar IDs en `/items/bulk`.
6. Para cada ID de tipo producto: `GET /products/{PRODUCT_ID}`.
7. `GET /sites/MLA/search?q={título}` — ampliar el universo de publicaciones comparables.
8. Guardar fecha/hora, endpoint, consulta, respuesta normalizada y fuente.

### Actualización periódica

- Tendencias: semanal, según la periodicidad documentada.
- Rankings: diaria o semanal para construir histórico; respetar límites y términos.
- Precios de publicaciones: una o varias veces al día según el volumen y las cuotas permitidas.
- Categorías y atributos: actualizar cuando sea necesario, no en cada consulta.

### Modelo mínimo de datos

- `source`: marketplace y país.
- `category`: ID y nombre de categoría.
- `product`: producto normalizado, marca, modelo, GTIN/EAN si existe.
- `listing`: ID de publicación, vendedor, URL, estado, moneda.
- `price_snapshot`: precio, moneda, fecha/hora, publicación.
- `ranking_snapshot`: categoría, posición, tipo de entidad, ID, fecha/hora.
- `trend_snapshot`: término, categoría, URL, fecha/hora.
- `supplier_offer`: plataforma, ID/URL, precio, moneda, MOQ, variante, fecha.
- `import_cost_scenario`: flete, seguro, aranceles, tributos, despacho y otros costos ingresados por ustedes.

---

# PARTE B — PLATAFORMAS INTERNACIONALES Y CHINAS

## 5. AliExpress Open Platform

### 5.1 Enlaces

- Portal: <https://developers.aliexpress.com/>
- Documentación/centro de ayuda oficial: <https://developer.alibaba.com/docs/doc.htm?articleId=120688&docType=1&treeId=727>
- Acuerdo de uso de la API: <https://terms.alicdn.com/legal-agreement/terms/suit_bu1_aliexpress/suit_bu1_aliexpress202201220006_10755.html>

La documentación oficial incluye: alta de desarrollador, registro de aplicación, obtención de App Key y App Secret, solicitud de permisos API, autorización de vendedores, endpoints, parámetros y algoritmo de firma.

### 5.2 Qué solicitar

Para el objetivo de investigación de productos y precios, solicitar acceso a los productos/servicios de API de **Affiliate/Portals y Product Search/Product Details** que la consola tenga disponibles para tu cuenta y región. Los nombres y disponibilidad exactos dependen del programa y de los permisos que AliExpress habilite.

No solicitar APIs de gestión de tienda, órdenes o fulfillment: no son necesarias para analizar productos como comprador potencial.

### 5.3 Qué datos intentar obtener

- ID de producto.
- Título y URL.
- Imágenes.
- Precio mostrado y moneda.
- Precio promocional, si se expone.
- Variantes/SKU y atributos, si están disponibles.
- Categoría.
- Valoraciones y cantidad de reseñas, si se exponen.
- Datos de envío estimado y destino, si el API lo permite.
- Enlace de afiliado, si el acceso es por Affiliate API.

### 5.4 Métodos y operaciones

AliExpress Open Platform funciona con un gateway HTTP y firma de parámetros. La documentación pública consultada describe el proceso general de llamada, firma y respuesta, pero no garantiza que todas las operaciones de búsqueda de catálogo estén habilitadas para cualquier cuenta.

Por eso, **no conviene inventar rutas REST como `/products/search`**. Una vez aprobada la aplicación, usar los nombres exactos de los métodos publicados en la consola/API Explorer. Buscar las operaciones de:
- búsqueda de productos;
- detalle de producto;
- búsqueda por categoría;
- consulta de categorías;
- información de precios/variantes;
- enlaces de afiliado, si el programa habilitado es Affiliate.

La integración suele consistir en construir parámetros requeridos, firmarlos con el algoritmo oficial, enviar la solicitud al endpoint indicado por la plataforma y procesar JSON/XML según la operación.

### 5.5 Solicitud sugerida

> “We are building a private internal product-research tool for two users based in Argentina. We want to evaluate products available on AliExpress as potential sourcing options for resale in Argentina. We need read-only access to product search, product details, categories, prices, variants, images and, if available, shipping estimates to Argentina. We will not create listings, manage orders, automate purchases, or redistribute API data to third parties. Please advise which APIs/program (Open Platform or Affiliate API) and permissions are appropriate for this internal use.”

---

## 6. Alibaba.com Open Platform (mayorista)

### 6.1 Enlaces

- Open Platform: <https://openapi.alibaba.com/>
- Portal de documentación Alibaba/ICBU: <https://developer.alibaba.com/>
- Portal de proveedores: <https://www.alibaba.com/>

### 6.2 Qué solicitar

Solicitar acceso a APIs de búsqueda/catálogo de productos y datos de proveedores que estén disponibles para una aplicación de comprador/investigación. Alibaba Open Platform tiene distintos productos y permisos; no asumir que la cuenta recibe acceso automático a un endpoint general de búsqueda de todo el marketplace.

Para el proyecto, pedir explícitamente:
- búsqueda de productos/proveedores;
- detalle de producto;
- precio por cantidad o rangos de precio;
- MOQ (minimum order quantity);
- variantes y especificaciones;
- información de proveedor y verificación, cuando sea accesible;
- cotización/RFQ si el programa lo soporta;
- opciones de envío o datos necesarios para cotizar.

### 6.3 Métodos HTTP

Los métodos exactos dependen del producto API aprobado. No se debe asumir que Alibaba ofrece una API REST pública y uniforme para todos los catálogos. En la solicitud, pedir el catálogo de métodos y el entorno de prueba para los recursos de Product Search/Product Detail/Supplier.

No implementar scraping de páginas como sustituto automático: revisar términos de uso y obtener autorización para la vía elegida.

### 6.4 Solicitud sugerida

> “We are two Argentina-based users developing a private internal sourcing-research application. We want to compare wholesale products and suppliers on Alibaba.com with retail demand and prices in Argentina. We need read-only product search, product details, supplier information, MOQ, tiered pricing, variants/specifications and shipping quotation capabilities where available. We will not redistribute data, operate a marketplace, publish listings or automate orders. Please confirm whether an Alibaba Open Platform application can be approved for this buyer-side internal research use and identify the relevant APIs, permissions, quotas and fees.”

**Punto comercial:** el precio listado no es necesariamente el precio final. Guardar por separado precio unitario, tramo de cantidad, MOQ, personalización, Incoterm, flete, seguro y vigencia de cotización.

---

## 7. Temu Partner Platform — Research API

### 7.1 Enlaces

- Partner Platform: <https://partner-eu.temu.com/>
- Documentación Research API: <https://partner-eu.temu.com/documentation?menu_code=98501210a0cc465695e6d94e364bb83c>

### 7.2 Acceso

Temu documenta una **Research API**. Para usarla, el investigador debe presentar un proyecto; una vez aprobado, Temu genera un research project. La configuración de llamada requiere `App Key`, `App Secret` y `App Token`.

La documentación consultada muestra el gateway:

```text
https://openapi-b-eu.temu.com/openapi/router
```

La región y gateway aplicables deben confirmarse en la consola de la cuenta.

### 7.3 Operaciones documentadas

La página de overview enumera áreas de consulta:
- Query Temu SOR.
- Query Temu Mall Info.
- Query Temu Mall Goods.
- Query Temu Goods Reviews.
- Query Temu Advertisement.

El nombre exacto de cada método, parámetros y firma debe tomarse de la documentación habilitada para el proyecto aprobado. No inventar nombres de métodos ni asumir que “Mall Goods” equivale a búsqueda irrestricta de todo el catálogo.

### 7.4 Firma y solicitud

Temu usa solicitudes HTTPS con parámetros comunes y firma. Implementar exactamente el método de firma indicado por su documentación para el proyecto aprobado. No reutilizar la firma de AliExpress: son integraciones distintas.

### 7.5 Solicitud sugerida para el Research Project

> “We are conducting private internal market and sourcing research for two users in Argentina. The project compares product availability and prices on Temu with demand and retail prices in Argentina. We request read-only research access to product/goods information, product details, categories or search capabilities, reviews and price information available under the Research API. We will not resell Temu data, redistribute it, create listings, automate purchases or provide a service to third parties. Please confirm the permitted scope, data fields, rate limits and retention requirements.”

---

## 8. eBay Buy Browse API (fuente complementaria)

Aunque no es una plataforma china, sirve como comparador internacional.

### Enlaces

- Developer Program: <https://developer.ebay.com/>
- Browse API: <https://developer.ebay.com/api-docs/buy/browse_api>
- Search method: <https://developer.ebay.com/develop/api/buy/browse_api/item/search>

### Alta

1. Crear cuenta de eBay Developers.
2. Crear una aplicación.
3. Obtener credenciales OAuth.
4. Solicitar/confirmar acceso a Buy APIs y requisitos de producción.
5. Usar Sandbox para pruebas cuando corresponda.

### Métodos relevantes

| Método | Endpoint | Uso |
|---|---|---|
| GET | `/buy/browse/v1/item_summary/search?q={QUERY}` | Buscar publicaciones por palabra |
| GET | `/buy/browse/v1/item_summary/search?category_ids={ID}` | Buscar por categoría |
| GET | `/buy/browse/v1/item/{ITEM_ID}` | Detalle de una publicación |
| GET | `/buy/browse/v1/item/get_item_by_legacy_id` | Resolver identificadores legacy |
| GET | `/buy/browse/v1/item/get_items_by_item_group` | Artículos de un grupo/variantes |

La Browse API usa Application access token (OAuth Client Credentials). Ejemplo:

```bash
curl -G \
  -H "Authorization: Bearer $EBAY_APP_TOKEN" \
  -H "X-EBAY-C-MARKETPLACE-ID: EBAY_US" \
  --data-urlencode "q=air fryer 5 liter" \
  "https://api.ebay.com/buy/browse/v1/item_summary/search"
```

Parámetros útiles: `q`, `category_ids`, `gtin`, `filter`, `sort`, `limit`, `offset`, `fieldgroups`. Respetar los límites y requisitos de Buy API.

---

## 9. Amazon — no priorizar para el MVP

### Enlaces

- Amazon Associates: <https://affiliate-program.amazon.com/>
- Creators API: <https://affiliate-program.amazon.com/creatorsapi/docs/en-us/introduction>
- Selling Partner API: <https://developer-docs.amazon.com/sp-api/>

Amazon tiene APIs oficiales, pero sus programas están orientados a afiliados o vendedores autorizados. No asumir que permiten consultar libremente precios, ventas o rankings de competidores para cualquier aplicación privada.

- **Creators API / Associates:** acceso sujeto a los requisitos del programa de afiliados.
- **Selling Partner API (SP-API):** principalmente para vendedores, proveedores y partners autorizados; no es un buscador general de todo Amazon.

Para comparar precios/historial de Amazon, Keepa ofrece una API comercial de terceros: <https://keepa.com/#!api>. Evaluar precio, créditos, cobertura y términos antes de contratar. No es una API oficial de Amazon.

---

# PARTE C — INTEGRACIÓN TÉCNICA

## 10. Estructura recomendada del backend

No colocar credenciales ni llamadas privadas a marketplaces en el frontend. El frontend debe llamar a una API propia.

```text
Frontend
   |
   v
Backend propio
   |
   +-- connector_mercadolibre
   +-- connector_aliexpress
   +-- connector_alibaba
   +-- connector_temu
   +-- connector_ebay
   |
   v
Normalizador de productos y ofertas
   |
   v
PostgreSQL
   |
   +-- productos
   +-- publicaciones
   +-- rankings
   +-- tendencias
   +-- snapshots_precios
   +-- ofertas_proveedores
   +-- escenarios_importacion
```

Stack sugerido:
- Backend: Python + FastAPI.
- HTTP: `httpx`.
- Persistencia: PostgreSQL.
- Migraciones: Alembic.
- Tareas programadas: cron al principio; Celery/RQ si el volumen crece.
- Secretos: variables de entorno en desarrollo y gestor de secretos en producción.

## 11. Ejemplo mínimo de integración con Mercado Libre (Python)

Instalar:

```bash
pip install httpx python-dotenv
```

Variables de entorno:

```dotenv
ML_ACCESS_TOKEN=token_guardado_en_backend
```

Cliente de consulta:

```python
import os
import httpx

BASE_URL = "https://api.mercadolibre.com"
ACCESS_TOKEN = os.environ["ML_ACCESS_TOKEN"]

def ml_get(path: str, params: dict | None = None):
    headers = {"Authorization": f"Bearer {ACCESS_TOKEN}"}
    response = httpx.get(
        f"{BASE_URL}{path}",
        headers=headers,
        params=params,
        timeout=30.0,
    )
    response.raise_for_status()
    return response.json()

# Top 20 de una categoría MLA:
ranking = ml_get("/highlights/MLA/category/MLA1055")

# Tendencias de Argentina:
trends = ml_get("/trends/MLA")

# Búsqueda de publicaciones:
results = ml_get(
    "/sites/MLA/search",
    {"q": "freidora de aire 5 litros", "limit": 50},
)

# Detalle de publicación:
item = ml_get("/items/MLA123456789")
```

Este ejemplo supone que el token ya fue obtenido y renovado por el backend. En producción, encapsular la renovación OAuth, los reintentos, el control de cuota y el registro de errores.

## 12. Cómo normalizar coincidencias entre marketplaces

No comparar únicamente por título. Crear una ficha normalizada con:

- marca;
- modelo;
- GTIN/EAN/UPC cuando exista;
- capacidad, tamaño o dimensiones;
- potencia;
- material;
- color;
- cantidad de unidades;
- variante;
- estado (nuevo/usado);
- accesorios incluidos.

Asignar un nivel de coincidencia:
- **Exacta:** mismo GTIN o modelo y atributos principales.
- **Alta:** misma marca/modelo y especificaciones equivalentes.
- **Aproximada:** título parecido, pero faltan atributos.
- **No comparable:** producto o variante diferente.

Las ofertas aproximadas no deben entrar automáticamente en el cálculo de rentabilidad.

## 13. Seguridad y uso de datos

- Mantener secretos y tokens en backend.
- Cifrar credenciales/tokens en reposo y restringir quién puede leerlos.
- Usar HTTPS/TLS.
- No registrar tokens en logs.
- Separar credenciales de sandbox y producción.
- Respetar cuotas, límites, caché y condiciones de cada plataforma.
- Guardar procedencia y fecha de cada dato.
- No redistribuir datos de marketplaces ni ofrecer un servicio a terceros sin revisar expresamente los términos.
- El uso privado no elimina automáticamente las condiciones contractuales de cada API.
- No hacer scraping ni automatizar navegación para sustituir una API sin comprobar que los términos lo permiten.

## 14. Importación a Argentina: dato necesario para el cálculo

El precio chino no equivale al costo puesto en Argentina. Para cada escenario guardar:

- precio por unidad y tramo de cantidad;
- MOQ;
- moneda y tipo de cambio aplicado;
- Incoterm;
- flete internacional;
- seguro;
- aranceles y tributos aplicables;
- gastos de despacho/terminal;
- certificaciones y homologaciones si corresponden;
- transporte local;
- comisión del marketplace argentino;
- costo de envío al comprador;
- devoluciones, garantía y publicidad.

No asumir que el régimen de pequeños envíos personales sirve para importar mercadería con finalidad comercial. Antes de comprar stock, validar con despachante/contador la vía de importación comercial aplicable y los requisitos del producto.

---

# PARTE D — PLAN DE IMPLEMENTACIÓN

## 15. Orden recomendado

### Fase 1 — validar Mercado Libre

1. Crear aplicación.
2. Configurar OAuth de lectura y `offline_access` si hace falta.
3. Probar `/sites/MLA/categories`.
4. Probar `/highlights/MLA/category/{CATEGORY_ID}`.
5. Probar `/trends/MLA/{CATEGORY_ID}`.
6. Probar `/sites/MLA/search`.
7. Obtener detalles con `/items/{ITEM_ID}` y `/products/{PRODUCT_ID}`.
8. Persistir rankings y precios con fecha de captura.

### Fase 2 — AliExpress

1. Crear cuenta de desarrollador.
2. Registrar aplicación.
3. Solicitar permisos de búsqueda/detalle de producto o Affiliate API.
4. Obtener credenciales y documentación de métodos habilitados.
5. Hacer una prueba de búsqueda y otra de detalle.
6. Verificar precio, variante y destino Argentina.

### Fase 3 — Alibaba

1. Solicitar acceso buyer-side a Open Platform.
2. Preguntar expresamente por Product Search, Product Detail, Supplier, MOQ y tiered pricing.
3. Confirmar si el acceso está disponible para una aplicación privada de dos usuarios.
4. Si no existe API de búsqueda aprobable, comenzar con cotizaciones manuales y guardar sus datos en la misma base.

### Fase 4 — Temu y eBay

1. Solicitar Research Project a Temu.
2. Implementar Temu solo si aprueban y habilitan las operaciones relevantes.
3. Crear aplicación eBay y probar Browse API.
4. Comparar calidad/cobertura de los datos con AliExpress.

### Fase 5 — rentabilidad

Implementar escenarios con costos de importación reales, comisión de venta, logística nacional, impuestos y margen. No decidir compras solo por diferencia entre precio de publicación argentino y precio de catálogo chino.

---

# Fuentes oficiales consultadas

## Mercado Libre
- <https://developers.mercadolibre.com.ar/>
- <https://developers.mercadolivre.com.br/en_us/register-your-application>
- <https://developers.mercadolibre.com.ar/permisos-funcionales>
- <https://developers.mercadolibre.com.ar/es_ar/que-es-mensajeria/autenticacion-y-autorizacion>
- <https://developers.mercadolibre.com.ar/es_ar/administra-proyectos-aplicaciones/primeros-pasos-in-house>
- <https://developers.mercadolibre.com.ar/es_ar/registra-tu-aplicacion/recomendaciones-de-autorizacion-y-token>
- <https://developers.mercadolibre.com.ar/es_ar/api-docs-es/mas-vendidos-en-mercado-libre>
- <https://developers.mercadolivre.com.br/en_us/en_us/trends>
- <https://developers.mercadolibre.com.ar/api-docs/items-y-busquedas>
- <https://developers.mercadolibre.com.ar/en_us/api-docs/products-search>
- <https://developers.mercadolibre.com.ar/es_ar/dominios-y-categorias>
- <https://developers.mercadolibre.com.ar/es_ar/validador-de-publicaciones/categorias-y-atributos>
- <https://developers.mercadolibre.com.ar/es-ar-terminos-y-condiciones>

## AliExpress
- <https://developers.aliexpress.com/>
- <https://developer.alibaba.com/docs/doc.htm?articleId=120688&docType=1&treeId=727>
- <https://terms.alicdn.com/legal-agreement/terms/suit_bu1_aliexpress/suit_bu1_aliexpress202201220006_10755.html>

## Alibaba.com
- <https://openapi.alibaba.com/>
- <https://developer.alibaba.com/>
- <https://www.alibaba.com/>

## Temu
- <https://partner-eu.temu.com/>
- <https://partner-eu.temu.com/documentation?menu_code=98501210a0cc465695e6d94e364bb83c>

## eBay
- <https://developer.ebay.com/>
- <https://developer.ebay.com/api-docs/buy/browse_api>
- <https://developer.ebay.com/develop/api/buy/browse_api/item/search>

## Amazon / Keepa
- <https://affiliate-program.amazon.com/creatorsapi/docs/en-us/introduction>
- <https://developer-docs.amazon.com/sp-api/>
- <https://keepa.com/#!api>

---

**Criterio final:** desarrollar primero el conector de Mercado Libre y validar que los rankings, tendencias y publicaciones devuelvan información suficiente. En paralelo, solicitar AliExpress y Alibaba. No basar el diseño en supuestos de APIs privadas: integrar cada plataforma únicamente después de confirmar por escrito qué métodos, campos, cuotas y usos permite la cuenta.

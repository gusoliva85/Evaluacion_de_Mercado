# Accesos a eBay y AliExpress — guía paso a paso

Guía para pedir las credenciales de las dos plataformas internacionales elegidas (Fase 3 del roadmap). Se puede hacer de a partes: cada paso tiene su casilla para ir marcando, y al final hay una planilla para anotar fechas y respuestas.

> Revisado el 2026-12-20. Los portales cambian menús y nombres seguido: si algo no coincide, buscá la opción equivalente o avisá y lo revisamos juntos.

---

## 0. Antes de empezar

**Qué vas a necesitar**

- Un email que revises seguido (te van a llegar los avisos de aprobación).
- Documento de identidad: AliExpress puede pedirlo al registrarte como desarrollador.
- Una cuenta de eBay y una de AliExpress. Si no tenés, se crean en el momento y son gratis.
- Unos 30–45 minutos por plataforma. Después hay que esperar la revisión: eBay puede ser inmediato y AliExpress tarda unos días.

**Reglas de seguridad (importante)**

- 🔒 **Las claves no se pegan en el chat, ni en mails ni en el repo** (que es público). Se guardan sólo en `backend/.env` y, para producción, en Vercel. Los nombres exactos de cada clave están en cada sección.
- Lo que sí podés pasar por el chat: "ya tengo las claves de X", capturas **sin** las claves visibles, mensajes de error y respuestas de las plataformas.
- Siempre que pregunten para qué es el uso, la respuesta honesta es: **herramienta interna de investigación de productos, 2 usuarios, sólo lectura, sin publicar, sin comprar automáticamente, sin revender los datos.**

**Qué obtenemos de cada una**

| | eBay | AliExpress |
|---|---|---|
| API | Buy → **Browse API** | **Affiliate API** (Open Platform) |
| Para qué | Precio de referencia internacional de un producto (publicaciones de eBay) | Precio de proveedor, variantes, fotos y, si lo informa, envío a Argentina |
| Costo | Gratis | Gratis |
| Credenciales | Client ID + Client Secret | App Key + App Secret + Tracking ID |
| Tiempo típico | Minutos u horas (ver paso 1.4) | 1 a 3 días hábiles por cada revisión |

---

## 1. eBay — Browse API

Enlaces oficiales:

- Programa de desarrolladores: <https://developer.ebay.com/>
- Browse API: <https://developer.ebay.com/api-docs/buy/browse/overview.html>
- Requisito de borrado de cuentas: <https://developer.ebay.com/marketplace-account-deletion>

### 1.1 Crear la cuenta de desarrollador

- [ ] Entrá a <https://developer.ebay.com/> → **Register** (arriba a la derecha).
- [ ] Completá los datos. Si te pregunta el tipo de cuenta, elegí la **individual**: no tenemos empresa registrada en eBay.
- [ ] Confirmá el email.
- [ ] Si te pide aceptar el *API License Agreement*, leelo y aceptalo.

### 1.2 Crear la aplicación y el keyset de producción

- [ ] Ya con sesión iniciada, andá a **Hi \<usuario\> → Application Keys** (o *My Account → Application Keys*).
- [ ] Si te pide un nombre de aplicación, usá `EvaluacionMercado` (sin espacios ni tildes).
- [ ] Vas a ver dos columnas: **Sandbox** (pruebas) y **Production** (datos reales). Creá el keyset de **Production** con **Create a keyset**. El de Sandbox también puede servir para pruebas, pero el que importa es Production.
- [ ] Al crearlo aparecen tres valores. Sólo usamos dos:
  - **App ID (Client ID)**
  - **Cert ID (Client Secret)** ← es secreto
  - *Dev ID* (no lo usamos, no hace falta guardarlo)

Lo más probable es que el keyset de Production diga **"Your keyset is currently disabled"**. Es normal: se activa con el paso 1.4.

### 1.3 Guardar las claves

- [ ] Abrí `backend/.env` y agregá al final:

```
EBAY_CLIENT_ID=<App ID de Production>
EBAY_CLIENT_SECRET=<Cert ID de Production>
EBAY_MARKETPLACE_ID=EBAY_US
```

- [ ] Guardá el archivo. No hace falta reiniciar nada todavía: el conector se programa después.

### 1.4 Activar el keyset: notificaciones de borrado de cuentas (obligatorio)

eBay exige que toda aplicación elija una de dos opciones **antes de la primera llamada en producción**. Hasta entonces, el keyset queda desactivado.

- **Opción A — Suscribirse (la que corresponde a nosotros).** Damos una dirección HTTPS nuestra. Cuando un usuario de eBay cierra su cuenta, eBay avisa a esa dirección para que borremos sus datos.
- **Opción B — Excepción ("Not persisting eBay data").** Sólo vale si **no guardamos ningún dato de eBay**. Nosotros sí vamos a guardar publicaciones para el histórico y la comparación, así que **no corresponde marcarla**. Dar información falsa puede terminar en la suspensión de la cuenta.

**Cómo se hace la opción A (dos partes):**

1. 🤖 **Primero lo preparo yo.** Hay que publicar en la plataforma una dirección que responda a eBay. Va a ser:
   `https://evaluaciondemercado.vercel.app/api/v1/ebay/account-deletion`
   Más un **token de verificación** (de 32 a 80 caracteres: letras, números, `_` o `-`) que genero y guardo como `EBAY_VERIFICATION_TOKEN` en `backend/.env` y en Vercel.
   → **Antes de este paso, pedime "armá el endpoint de eBay"** y avisame cuando esté publicado.
2. 👤 **Después lo cargás vos en eBay:**
   - [ ] **Application Keys** → link **Notifications**, al lado del App ID de Production.
   - [ ] Elegí **Marketplace Account Deletion**.
   - [ ] **Email de alertas:** tu email. Sólo se usa para avisarte si la dirección deja de responder.
   - [ ] **Notification Endpoint:** la dirección de arriba, exacta, sin barra al final.
   - [ ] **Verification token:** copialo de `backend/.env` (`EBAY_VERIFICATION_TOKEN`).
   - [ ] **Save**. eBay le manda un desafío a nuestra dirección y la plataforma responde sola.
   - [ ] Tocá **Send Test Notification**: tiene que salir OK.
   - [ ] Volvé a **Application Keys**: el keyset de Production ya no debería decir *disabled*.

Si queda en *Non compliant* o no guarda la configuración, sacá una captura (sin claves) y pasámela. Hay casos conocidos que sólo resuelve el soporte de eBay (*Developer Support*, desde el mismo portal).

### 1.5 Confirmar el acceso a la Browse API

- [ ] En el portal, buscá **Application Growth Check / API Call Limits** (suele estar en *Application Keys* o en *Analytics*). La Browse API tiene un cupo diario por defecto (miles de llamadas), que alcanza de sobra para 2 usuarios.
- [ ] Si te piden completar un formulario o una revisión para usar Buy APIs en producción, completalo con el texto del punto 1.6.
- [ ] Avisame "ya tengo eBay activo". Yo hago la primera prueba con **una sola** llamada de búsqueda y la anoto en la bitácora.

### 1.6 Texto para formularios de eBay (si lo piden)

> We are building a private, internal product-research tool used by two people in Argentina. We use the Browse API (application token, client credentials) to search public listings and read item details to compare international reference prices with the Argentine market. The tool is read-only: we do not create listings, place orders, or bid, and we do not share or resell eBay data. We store listing data for historical comparison and are subscribed to Marketplace Account Deletion notifications.

---

## 2. AliExpress — Affiliate API (Open Platform)

Son **dos registros distintos**, en este orden:

1. **Programa de afiliados (Portals):** te da el **Tracking ID**.
2. **Open Platform (desarrolladores):** te da la **App Key** y el **App Secret**.

Enlaces:

- Portals (afiliados): <https://portals.aliexpress.com/>
- Open Platform: <https://openservice.aliexpress.com/>
- Ayuda oficial de la Open Platform: <https://developer.alibaba.com/docs/doc.htm?articleId=120688&docType=1&treeId=727>

### 2.1 Alta en el programa de afiliados (Portals)

- [ ] Entrá a <https://portals.aliexpress.com/> con tu cuenta de AliExpress (o creá una).
- [ ] Completá la solicitud de afiliado. Va a pedir un **sitio web o canal**:
  - No inventes un sitio ni una red social que no existe.
  - Poné que es para investigación interna de productos (texto del punto 2.6).
  - Si el formulario **obliga** a dar un canal público, pará ahí y avisame. Lo vemos juntos, y no se carga nada falso.
- [ ] Enviá la solicitud. La revisión tarda **unos 2 días hábiles**.
- [ ] Cuando la aprueben, entrá de nuevo y buscá tu **Tracking ID** (en *Account* / *Tracking ID*, o en *Tools*). Copialo **respetando mayúsculas y minúsculas**.

### 2.2 Registro como desarrollador (Open Platform)

Es un registro aparte, aunque ya seas afiliado.

- [ ] Entrá a <https://openservice.aliexpress.com/> → **Create Account** / **Sign in**.
- [ ] En tu perfil, elegí el tipo de desarrollador:
  - Si aparece la opción grande, **"Dropshipping / Affiliates Developer"**.
  - Dentro de esa, **Affiliate (individual)**.
  - ⚠️ No elijas *Seller* ni *ISV/Commercial*: elegir mal el tipo complica crear la app después.
- [ ] Completá los datos y, si lo pide, subí el documento de identidad.
- [ ] Esperá la aprobación del perfil, que llega por email.

### 2.3 Crear la aplicación

- [ ] Ya aprobado, entrá a **App Console** (menú superior).
- [ ] **Create** → **Create App**, en la categoría **Affiliate / Affiliates API**. Sólo se puede crear una app por categoría.
- [ ] **Nombre:** `EvaluacionMercado`. **Descripción:** el texto del punto 2.6.
- [ ] Si pide **Callback URL**, poné `https://evaluaciondemercado.vercel.app/`. La Affiliate API no la usa, pero el formulario la puede exigir.
- [ ] Creada la app, en su página (*Overview*) vas a ver:
  - **App Key**
  - **App Secret** (botón *View*) ← es secreto

### 2.4 Pasar la app de prueba a producción

- [ ] La app arranca en estado **Test**, con un cupo chico de llamadas. Eso alcanza para la primera prueba.
- [ ] Cuando esté lista, tocá **Apply Online** (o *Go live*) en la consola. La revisión tarda **1 a 3 días hábiles**.
- [ ] Si te preguntan qué métodos vas a usar, son éstos (todos de sólo lectura):
  - `aliexpress.affiliate.product.query`: búsqueda de productos
  - `aliexpress.affiliate.productdetail.get`: detalle de producto
  - `aliexpress.affiliate.category.get`: categorías
  - `aliexpress.affiliate.hotproduct.query`: productos destacados (opcional)
- [ ] **No pidas** permisos de tienda, órdenes, logística ni dropshipping. No los necesitamos y complican la aprobación.

### 2.5 Guardar las claves

- [ ] Abrí `backend/.env` y agregá:

```
ALIEXPRESS_APP_KEY=<App Key>
ALIEXPRESS_APP_SECRET=<App Secret>
ALIEXPRESS_TRACKING_ID=<Tracking ID, con las mayúsculas exactas>
ALIEXPRESS_SHIP_TO_COUNTRY=AR
ALIEXPRESS_TARGET_CURRENCY=USD
```

- [ ] Avisame "ya tengo AliExpress". Yo hago una sola búsqueda de prueba y la anoto en la bitácora.
- [ ] Si la prueba devuelve **resultados vacíos**, lo más común es que la Affiliate API todavía no esté aprobada (sigue en *Test* sin permisos) o que el Tracking ID esté mal copiado.

### 2.6 Texto para formularios de AliExpress

> We are building a private internal product-research tool for two users based in Argentina. We want to evaluate products available on AliExpress as potential sourcing options for resale in Argentina. We need read-only access to product search, product details, categories, prices, variants, images and, if available, shipping estimates to Argentina. We will not create listings, manage orders, automate purchases, or redistribute API data to third parties.

---

## 3. Después de tener las claves (lo hago yo 🤖)

1. Cargar las variables en `backend/.env.example` (sólo los nombres, sin valores) y en `core/config.py`.
2. 👤 Vos cargás los mismos valores en **Vercel → Settings → Environment Variables** (Production) y hacés **Redeploy**, como con Mercado Libre.
3. Conectores `connectors/ebay/` y `connectors/aliexpress/`, con caché y tope diario de llamadas igual que en ML (receta 3.2 de la skill).
4. Búsqueda por **GTIN o modelo** de cada candidato, para llenar la columna "afuera" de la ficha y de Comparar.
5. Anotar en `DOCUMENTACION.md` §4 y en el roadmap qué métodos quedaron habilitados y qué devolvió la primera prueba.

---

## 4. Registro de avance

Completalo a medida que avances; con esto retomamos sin perder el hilo.

| Paso | Plataforma | Fecha | Estado | Notas |
|---|---|---|---|---|
| Cuenta de desarrollador | eBay | | | |
| Keyset de Production creado | eBay | | | |
| Endpoint de borrado listo (🤖) | eBay | | | |
| Notificaciones configuradas / keyset activo | eBay | | | |
| Claves en `backend/.env` | eBay | | | |
| Solicitud de afiliado enviada | AliExpress | | | |
| Afiliado aprobado + Tracking ID | AliExpress | | | |
| Perfil de desarrollador aprobado | AliExpress | | | |
| App creada (App Key / Secret) | AliExpress | | | |
| App en producción (*Apply Online* aprobado) | AliExpress | | | |
| Claves en `backend/.env` | AliExpress | | | |

## 5. Problemas frecuentes

| Problema | Qué hacer |
|---|---|
| eBay: "Your keyset is currently disabled" | Es normal hasta completar el paso 1.4 |
| eBay: "Non compliant" o no guarda las notificaciones | Verificar que la dirección responda (te lo confirmo yo) y reintentar; si sigue, abrir un caso en *Developer Support* |
| eBay: el test de notificación falla | Revisar que el token sea idéntico al de `.env` y la URL exacta, sin barra final. Pasame el mensaje de error |
| AliExpress: el formulario de afiliado exige un sitio público | No cargar nada falso; avisame y vemos la alternativa |
| AliExpress: no aparece "Create App" para Affiliate | Probablemente se eligió otro tipo de desarrollador; revisar el perfil (paso 2.2) |
| AliExpress: búsquedas vacías | App sin permisos de afiliado aprobados o Tracking ID mal copiado (respetar mayúsculas) |
| Se filtró una clave (chat, captura, commit) | Regenerarla en el portal (eBay: *Reset* del Cert ID; AliExpress: *Reset* del App Secret) y actualizar `.env` y Vercel |

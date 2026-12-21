# Guía de estilo — "Grafito y naranja"

Elegido por el usuario el 2026-12-20, entre 5 propuestas y 3 variantes de estilo (lienzo de
diseño "Evaluación de Mercado — 5 propuestas de frontend", página *Mezcla · Grafito y
naranja*). El proyecto sigue en exploración: el estilo puede ajustarse, pero todo cambio pasa
por `frontend/src/styles/tokens.css` y se anota acá.

## Idea

Herramienta de trabajo para decidir qué importar:
- **Datos densos y legibles:** tablas, números grandes, poco adorno.
- **Siempre honesta:** lo dudoso se marca y lo que falta se muestra como `[—]`.
- **El naranja guía la vista:** se usa sólo para la acción principal, las barras de datos y el estado activo.

## Colores (tokens en `frontend/src/styles/tokens.css`)

| Uso | Token | Valor |
|---|---|---|
| Fondo de la app | `--c-bg` / `--stone-100` | `#EEEBE6` |
| Tarjetas, tablas, controles | `--c-surface` | `#FFFFFF` + línea `--c-border` `#E4DFD8` |
| Rellenos (miniaturas, hover) | `--stone-50` | `#F5F3F0` |
| Menú lateral | `--jet-900` | `#161616` (ítem activo `--jet-600` `#2A2A2A`) |
| Paneles de detalle (vista rápida, "¿Conviene traerlo?") | `--jet-800` | `#1B1B1B`, celdas `--jet-700` |
| Acento: botón principal, barras, marca | `--rocket` | `#FF5A1F` (texto encima: `--jet-900`) |
| Texto naranja sobre claro | `--rocket-data` | `#C2410C` (≥ 4.5:1) |
| Acento sobre grafito | `--rocket-hot` | `#FF7A45` |
| Fila elegida / diferencia en comparación | `--rocket-soft` | `#FFF1E9` |
| Texto / secundario | `--c-text` / `--c-text-muted` | `#1B1B1B` / `#6B655C` |
| Dudoso / advertencia | `--c-warning` | `#B45309` (sobre grafito: `#FBBF24`) |
| Bueno (ficha completa) | `--c-success` | `#15803D` |

Reglas:
- Nunca hardcodear colores en componentes; usar tokens.
- No usar degradados, brillos ni neumorphism. Es un estilo **plano**: una línea fina de 1 px y, como mucho, una sombra suave al pasar el mouse.
- El naranja es ~10 % de la pantalla. Si todo es naranja, nada se destaca.

## Tipografía

- **Sora** para todo; **JetBrains Mono** para números de posición, IDs, montos y placeholders de cálculo (`[ARS —]`).
- Títulos de página: 30 px / 700.
- Secciones: 18 px.
- Texto: 13–14 px.
- Etiquetas: 11–12 px.
- *Eyebrow:* 11 px, mayúsculas, espaciado .14em, en `--rocket-data` (p. ej. `MERCADO LIBRE ARGENTINA · 20 DIC 2026`).

## Forma y espacio

- **Radios:** 10 px en controles y miniaturas, 14 px en tarjetas y paneles.
- **Grillas:** 20 px de separación entre paneles, siempre alineados en columnas fijas (nada de `flex-wrap` con anchos distintos para bloques de contenido).
- **Controles:** 40 px de alto (44 px en el panel oscuro). Botón secundario blanco con borde; principal naranja sólido.
- **Espaciado** de la escala `--space-*`: 20 px entre bloques, 12 px dentro de grupos.
- **Movimiento:** corto y sobrio (≤ 360 ms). Se respeta `prefers-reduced-motion`.

## Bloques estándar (obligatorios)

Toda información de detalle se muestra con dos componentes de `components/Panel.tsx`. Nada de tarjetas sueltas con estilos propios.

- **`Panel`** (`.panel`): encabezado fijo (`h2` de 15 px + dato chico gris + acción opcional a la derecha, separado por una línea) y cuerpo con padding de 16/20 px. Variante `tone="dark"` (grafito) **sólo** para el bloque de decisión.
- **`KV`** (`.kv`): filas etiqueta/valor con línea divisoria. La etiqueta va en gris (44 %) y el valor en peso 500. `cols={2}` reparte en dos columnas (una sola en pantallas chicas). Los datos faltantes van en `.ph`, en gris, y dicen qué falta ("sin dato · cargalo en Candidatos").
- Subgrupos dentro de un panel: `h3` de 11 px en mayúsculas, subrayado con una línea de 2 px oscura.
- Las etiquetas son cortas (una línea en la columna lateral de 300 px de la ficha).
- Al cambiar de pantalla, el scroll vuelve arriba (`ScrollRestoration` en `Layout`).

## Patrones de pantalla

1. **Lo más pedido: vidriera** (`DemandSection`, clases `.vt-*`): grilla de tarjetas al estilo de Mercado Libre (elegida entre 2 mockups el 2026-12-20, "versión 2"). La usan la portada y el detalle de *Lo más buscado* (ahí con `hero={false}` y `showTerms={false}`: sin banda ni chips, porque el ranking de la izquierda cumple ese papel y filtra por `term`/`onTermChange`). Orden fijo:
   - **Banda en grafito** (`.vt-hero`): *eyebrow* naranja, título (h1 en la portada, h2 dentro de un rubro), bajada con "según lo más buscado, no son ventas", acciones (*Ver por rubro* / *Armar lista*) y, a la derecha, **4 números** en celdas `--jet-700`: búsquedas · productos · dudosos (en amarillo) · con precio (gris si es 0). Bajo 960 px los números pasan abajo.
   - **Búsquedas del momento** (`.vt-chips`): un chip por búsqueda con su puesto en mono naranja; *Todas* + cada término. Un chip **filtra** la grilla a esa búsqueda (todos sus resultados); el activo va en grafito. Bajo 760 px es una sola fila con desplazamiento lateral. En la general, enlace *Ver los 50 →* a Lo más buscado.
   - **Barra de filtros** (`.vt-filters`, con línea arriba): segmentado de público con cantidades · *Uno por búsqueda* (prendido por defecto: el mejor resultado de cada búsqueda) · *Ocultar dudosos* · *Ordenar por* (Más buscado / Búsqueda A–Z).
   - **Grilla** (`.vt-grid`, columnas de mín. 240 px → 4 en escritorio). **Tarjeta** (`.vt-card`): foto de 210 px con el cartel **"N.º MÁS BUSCADO"** (o "N.º EN ALZA" si el término es de otro bloque: `trendBadge()` de `lib/trends.ts`) arriba a la izquierda (naranja para el top 3, grafito el resto) → «búsqueda» · público → nombre en 2 líneas → precio grande en peso 300 ("$ —" si falta) → aviso de dudoso (`.vt-warn`) → barra de demanda de 4 px (gris si es dudoso) → *Ver los N* (filtra a esa búsqueda) y botones de ícono **+** comparar y **☆** candidato. Clic en la foto o el nombre abre la ficha (pasa el producto: 0 llamadas).
   - **Pie** (`.vt-foot`): cuántos se muestran y el atajo inverso (*Mostrar los N productos* / *Uno por búsqueda* / *Ver todas las búsquedas*).
   - No hay vista rápida: la ficha cumple ese papel.
2. **Ficha de producto** (`.pd`): **distribución de Mercado Libre** adaptada a nuestro estilo (elegida entre 3 mockups el 2026-12-20, "propuesta C"). Estructura fija:
   - **Migas** (`.crumbs`): "Volver a Lo más pedido | tipo de producto". No hay encabezado aparte: el título va dentro del bloque principal, como en ML.
   - **Grilla** (`.pd-grid`, áreas `hero`/`tabs`/`side`): columna principal flexible + **columna lateral de 300 px** fija al hacer scroll, que ocupa el alto de las dos filas.
   - **Bloque principal** (`.pd-hero`, tarjeta blanca, 2 columnas iguales):
     - Izquierda: galería con **miniaturas verticales** de 50 px (la elegida con borde naranja de 2 px; cambia al pasar el mouse) y foto de 440 px de alto, sin marco.
     - Derecha (`.pd-info`), en este orden: línea chica "Catálogo ML · Calidad X" + *Ver en ML ↗* → **cartel naranja** `.pd-badge` "N.º MÁS BUSCADO en «término»" (el equivalente de "MÁS VENDIDO"; sólo si viene de lo más pedido) → título de 21 px → aviso de dudoso → "Marca · Modelo" → **precio** grande de 32 px en peso 300 (si falta: "$ —" + "cargalo en Candidatos") → "Color: X" → **"Lo que tenés que saber de este producto"** con tildes naranjas (los `main_features` de ML; si no hay, `knowHighlights()`: medidas en una línea + atributos clave sin repetir) → enlace *Ver características*, que abre la pestaña y baja hasta ella.
   - **Pestañas** (`.pd-tabs`, debajo del bloque principal): **Características (N)** · **Descripción** · **Datos del registro**. Pestaña activa con subrayado naranja de 3 px; se recorren con las flechas del teclado.
     - Características: los grupos de `groupAttributes()` en **2 columnas** (CSS `columns`), cada uno con título de 15 px y tabla `.pd-spec` con filas alternadas en `--stone-50` (etiqueta en negrita a la izquierda, valor a la derecha), como las tablas de ML.
     - Datos del registro: `KV` con calidad, GTIN, ID y fecha de alta.
   - **Columna lateral** (`.pd-side`), en el lugar de la caja de compra de ML:
     1. **Caja "¿Conviene traerlo?"** en grafito (`.pd-decide`): demanda (puesto + barra naranja + término, orden, público y "no son ventas") → cifras en celdas `--jet-700` (precio de venta, precio afuera, puesto en AR, margen; lo que falta en gris) → "Falta AliExpress…" → estado de candidato → botón principal **Agregar a candidatos** (donde ML pone "Comprar ahora") → **+ Comparar** (donde ML pone "Agregar al carrito") → enlace *Actualizar datos (1 llamada)*.
     2. **Similares** (`.pd-similar`): tarjetas con foto de 130 px, nombre y "«término» · N.º resultado" (máx. 3) → hueco punteado para AliExpress → *Ver comparación (n) →*.
   - **Bajo 1100 px**: una columna en el orden bloque principal → decisión → pestañas → similares (en grilla). **Bajo 760 px**: el bloque principal también pasa a una columna (foto de 300 px).
   - Un dato nuevo va en uno de estos lugares (cifra de la caja de decisión, punto de "Lo que tenés que saber", fila de una pestaña); no se agregan bloques sueltos.
- **Nunca gastar llamadas sin preguntar** (decisión del usuario, 2026-12-21): abrir una pantalla sólo lee lo guardado y dice de cuándo es. Descargar va en una `.ask-card` (qué trae y cuántas llamadas); Actualizar/Completar usan `SpendConfirm` (botón con el costo → pregunta en línea con lo usado hoy → *Sí* / *Cancelar*).
0. **Lo más pedido (portada)** (`LoMasPedidoPage`, `/?cat=`; índice + detalle `.lb-*`): a la izquierda `CategoryTree` (`.tree`): *Todo Argentina* → camino de la categoría elegida (▾ naranja, sangría por nivel) → separador *Subcategorías* (o *En la misma categoría* si es la última del árbol) → lista con ›; filtro arriba. Nada de selects ni texto suelto al costado. Árbol en tres bloques: niveles de arriba como filas (`.tree-up`, "‹ Todo Argentina", nunca links subrayados) → categoría elegida (`.tree-current`, grafito) → *Subcategorías* (`.tree-group`/`.tree-children`, sangría y línea). A la derecha `DemandSection` (sin chips de búsquedas; no baja nada solo), migas en el eyebrow y título = categoría; una tarjeta por búsqueda en todas las vistas; la meta de cada tarjeta dice «búsqueda» · tipo de producto. El precio sólo se muestra si existe (sin "$ —"). En la general cada tarjeta es **una búsqueda** (su mejor resultado); *Ver los N productos* abre los de esa búsqueda con la barra `.vt-term-bar` y el botón *← Volver a todas las búsquedas*. La tarjeta abre la ficha en `/producto/:id?cat=` (menú y *volver* quedan en Lo más pedido); la ficha muestra **Este puesto lo comparten N productos** (`.pd-shared`, misma búsqueda, *Estás viendo* en grafito) y, en la lateral, *Del mismo tipo, en otras búsquedas*. Todas las búsquedas se muestran igual, con foto (el usuario descartó las tarjetas de categoría para búsquedas genéricas). Siempre una tarjeta por búsqueda en la grilla, también en categorías: no repetir productos de la misma búsqueda.
0b. **Relevamientos a mano** (`MasVendidosPage`, `/relevamientos?cat=`, menú Datos; reutiliza el índice + detalle `.lb-*`): índice con las categorías relevadas (cantidad de productos, o días en naranja si el último relevamiento tiene ≥ 7) y, abajo, *Relevar otra categoría* con `CategoryPicker`. Detalle: banda grafito (fecha, quién, contra qué fecha compara, *Abrir en ML ↗*, *Nuevo relevamiento*) → aviso si está viejo → formulario (`SurveyForm`: pasos, textarea "una línea por producto", *Pasar a filas*, tabla editable con ↑ ↓ ×) → 4 cifras (`.bs-stats`: entraron, subieron, bajaron, salieron) → tabla `.bs-table` (puesto grande, top 3 en naranja; movimiento `.mv` NUEVO grafito / ▲ verde / ▼ rojo / = gris; producto con ↗ si hay enlace; precio; vendidos aprox. con "antes +N" en verde si creció; semanas en el top `n/4`; ☆ Candidato) → *Salieron del top* → historial con *Borrar*.
   - **Margen** (Candidatos): panel `.params-panel` con los valores generales (campos `NumField`: aceptan "1.234,56" y "1.200" = mil doscientos; el que falta, borde naranja `.needs`). Columna *Margen* (`.margin-cell`: % y ganancia por unidad, o "Cargar costos") que abre una fila `.margin-row` con costos editables y desglose `.margin-break` (renglones restando, total en negrita). Semáforo `.tone-*`: < 0 rojo, < 20 % ámbar, ≥ 20 % verde (orientativo).
3. **Tendencias** (`BuscadoPage`, rutas `/buscado` y `/buscado/:id`, clases `.tr-*`; rediseñada el 2026-12-21). Muestra **qué se mueve**, nunca productos (eso es Lo más pedido: no repetir la vidriera acá). `/rubros`, `/rubros/:id` y `/tendencias?cat=` redirigen acá.
   - Izquierda: el mismo `CategoryTree` que Lo más pedido.
   - Banda `.vt-hero`: eyebrow con migas, nombre, fecha de la captura (`.vt-updated`, naranja si tiene ≥ 7 días), *Actualizar* con `SpendConfirm` (1 llamada) y *Ver sus productos*; cifras: en alza, nuevas, suben (verde), bajan (rojo); "—" con una sola captura.
   - Orden fijo: **Lo que está creciendo** (grilla `.tr-grid` de tarjetas `.tr-card`: puesto grande, término, NUEVA o racha en alza; top 3 con borde naranja) → **Oportunidades tempranas** (`.tr-opps`, borde naranja cuando hay) → **Movimientos de la semana** (`.tr-moves`: 4 columnas Entraron / Suben / Bajan / Salieron, color arriba de cada una) → **Lo más buscado** (`.tr-rank`, dos columnas con movimiento) + *Ganando búsquedas* en chips + descartadas.
   - Sin captura guardada: `.ask-card` con *Descargar tendencias (1 llamada)*.

4. **Comparar**
   - Tabla lado a lado (`.compare-table`), máximo 4 productos más una columna reservada para AliExpress.
   - Las diferencias se resaltan en `--rocket-soft`. Opciones: "Resaltar diferencias" y "Ocultar iguales".
   - Abajo, KPIs de resumen: más buscado, ficha más completa y mayor margen.
5. **Secciones de datos** (Categorías, Histórico, Datos crudos, Conexión): encabezado `PageHeader` y tarjetas blancas `.card`.

## Honestidad en la interfaz

- Búsquedas no son ventas: decirlo cerca del dato ("según lo más buscado · no son ventas").
- **Coincidencia dudosa** (`match_warning` del backend): línea `.warn-line` "Dudoso: …", la barra de demanda en gris y el filtro "Ocultar dudosos".
- Lo que todavía no existe (precio ML bloqueado, AliExpress, margen) se muestra como `[sin dato]` / `[USD —]` / `[pendiente]`; nunca se inventa.
- Toda acción que llama a ML dice cuántas llamadas cuesta y pide confirmación.

## Accesibilidad

- Contraste ≥ 4.5:1 en texto; el naranja de texto sobre claro es `--rocket-data`, nunca `--rocket`.
- Elementos clicables reales (`<button>`, `<a>`). Las filas de tabla se seleccionan además con un botón en el nombre.
- Foco visible: contorno naranja de 2 px.

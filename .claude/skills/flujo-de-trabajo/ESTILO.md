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
- Las etiquetas son cortas (una línea en la columna lateral de 360 px).
- Al cambiar de pantalla, el scroll vuelve arriba (`ScrollRestoration` en `Layout`).

## Patrones de pantalla

1. **Tablero ("Lo más pedido")**
   - Arriba, *eyebrow* + título + filtros (segmentado de público, "Ocultar dudosos").
   - Debajo, fila de 4 KPIs.
   - Tabla (`.table-card` + `.table`) con miniatura, nombre, búsqueda que lo trae, público y barra de "señal de demanda".
   - A la derecha, **vista rápida** en grafito (`.quick`, ~38 % del ancho, mínimo 400 px, fija al hacer scroll y siempre entera en pantalla). Orden fijo: foto grande → nombre (+ aviso de dudoso) → 3 acciones en una fila (*Abrir ficha* principal, *+ Comparar*, *☆ Candidato*) → `KV` oscuro (búsqueda, precio en ML, costo importado) → 6 atributos clave. Bajo 1180 px pasa debajo de la tabla.
2. **Ficha de producto** (`.pd`), estructura fija:
   - **Encabezado** (`.pd-head`): migas, *eyebrow* con la marca, título de 28 px y, a la derecha, las acciones *☆ Candidato* y *+ Comparar*. Lo cierra una línea.
   - **Grilla** (`.pd-grid`): columna principal flexible y columna lateral de 360 px, fija al hacer scroll. Bajo 1100 px queda en una sola columna.
   - **Columna principal**, en este orden: `Panel` Fotos (miniaturas a la izquierda, foto de 340 px) → `Panel` Características (grupos Identificación / Medidas y capacidad / Características, cada uno en `KV cols={2}`) → `Panel` Descripción (6 líneas + "Ver descripción completa") → `Panel` Similares (filas con miniatura y un hueco punteado para AliExpress).
   - **Columna lateral**, en este orden: `Panel` oscuro **"¿Conviene traerlo?"** (precio de venta, precio afuera, puesto en AR, margen y estado de candidato) → `Panel` Demanda (barra de señal + búsqueda, puesto, orden, público) → `Panel` Datos del registro (calidad, GTIN, ID, alta; botones *Ver en ML* y *Actualizar (1 llamada)*).
   - Una ficha nueva o un dato nuevo se ubica en uno de estos paneles; no se agregan bloques sueltos.
3. **Comparar**
   - Tabla lado a lado (`.compare-table`), máximo 4 productos más una columna reservada para AliExpress.
   - Las diferencias se resaltan en `--rocket-soft`. Opciones: "Resaltar diferencias" y "Ocultar iguales".
   - Abajo, KPIs de resumen: más buscado, ficha más completa y mayor margen.
4. **Secciones de datos** (Rubros, Categorías, Histórico, Datos crudos, Conexión): encabezado `PageHeader` y tarjetas blancas `.card`.

## Honestidad en la interfaz

- Búsquedas no son ventas: decirlo cerca del dato ("según lo más buscado · no son ventas").
- **Coincidencia dudosa** (`match_warning` del backend): línea `.warn-line` "Dudoso: …", la barra de demanda en gris y el filtro "Ocultar dudosos".
- Lo que todavía no existe (precio ML bloqueado, AliExpress, margen) se muestra como `[sin dato]` / `[USD —]` / `[pendiente]`; nunca se inventa.
- Toda acción que llama a ML dice cuántas llamadas cuesta y pide confirmación.

## Accesibilidad

- Contraste ≥ 4.5:1 en texto; el naranja de texto sobre claro es `--rocket-data`, nunca `--rocket`.
- Elementos clicables reales (`<button>`, `<a>`). Las filas de tabla se seleccionan además con un botón en el nombre.
- Foco visible: contorno naranja de 2 px.

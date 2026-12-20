# Evaluación de Mercado

**Herramienta privada de investigación de mercado. Uso interno de 2 personas, en Argentina.**

Ayuda a analizar la demanda y los precios de productos en **Mercado Libre Argentina**. A futuro, va a comparar esos precios con los de proveedores internacionales.

## Qué hace

| Pantalla | Para qué sirve |
|---|---|
| **Más vendidos** | Muestra el Top 20 de cada categoría, con precio, imagen y estadísticas |
| **Tendencias** | Muestra los términos más buscados y los que más crecen, por categoría o generales |
| **Búsqueda y precios** | Calcula el rango de precios de un producto: mínimo, percentiles, mediana, promedio y máximo |
| **Histórico** | Guarda capturas fechadas para ver cómo evolucionan rankings y precios |

## Qué NO hace

- No publica ni modifica artículos.
- No gestiona ventas, envíos, mensajes ni publicidad.
- No automatiza compras.
- No comparte ni revende datos a terceros. No es un servicio abierto al público.

## Cómo usa la API de Mercado Libre

- Usa **OAuth 2.0 + PKCE** con permisos de **solo lectura** (`read` y `offline_access`, sin `write`).
- Los tokens se guardan **cifrados** en el servidor; el navegador nunca los ve.
- Para **minimizar llamadas**, reutiliza capturas recientes (rankings 6 h, tendencias 24 h, categorías 24 h). Las consultas se hacen sólo a pedido del usuario, y ante límites de uso reintenta de forma espaciada (backoff).
- Recursos que consulta: categorías, tendencias, más vendidos (highlights), búsqueda, ítems y productos de catálogo.
- Sólo usa APIs oficiales y permisos concedidos. Nada de scraping.

---

## Para desarrolladores

| Documento | Para qué |
|---|---|
| [documentacion/ROADMAP.md](documentacion/ROADMAP.md) | Fases, tareas y estado (**empezar acá**) |
| [documentacion/DOCUMENTACION.md](documentacion/DOCUMENTACION.md) | Instalación, alta en Mercado Libre, uso, API, problemas comunes |
| [documentacion/ARQUITECTURA.md](documentacion/ARQUITECTURA.md) | Diseño del sistema y decisiones |
| [documentacion/guia_apis_marketplaces.md](documentacion/guia_apis_marketplaces.md) | Investigación de APIs de cada marketplace |
| [.claude/skills/flujo-de-trabajo/SKILL.md](.claude/skills/flujo-de-trabajo/SKILL.md) | Cómo se trabaja (reglas, recetas, verificación) |

### Arranque rápido

```bash
# Backend (Python + FastAPI)
cd backend && uv sync && uv run alembic upgrade head
uv run uvicorn app.main:app --reload --port 8000

# Frontend (React + TypeScript + Vite), en otra terminal
cd frontend && npm install && npm run dev   # http://localhost:5173
```

Requiere registrar una aplicación en Mercado Libre y completar `backend/.env` (ver `backend/.env.example` y [DOCUMENTACION.md §3](documentacion/DOCUMENTACION.md)).

**Producción:** se publica en Vercel (frontend + API en el mismo dominio, base Postgres en Neon), con acceso privado por usuario y contraseña y un tope diario de llamadas a Mercado Libre. Pasos en [DOCUMENTACION.md §10](documentacion/DOCUMENTACION.md).

### Estructura

```
backend/        API FastAPI: conectores a marketplaces, servicios, BD, migraciones, tests
frontend/       React + TypeScript + Vite
vercel.json     publicación en Vercel (servicios, rutas y cabeceras de seguridad)
documentacion/  arquitectura, documentación, roadmap, investigación
```

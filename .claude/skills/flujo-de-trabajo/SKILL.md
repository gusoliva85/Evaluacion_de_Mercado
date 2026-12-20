---
name: flujo-de-trabajo
description: Cómo se trabaja en el proyecto Evaluación de Mercado (FastAPI + React). Usar SIEMPRE antes de implementar cualquier tarea del roadmap, agregar un endpoint, un conector de marketplace (Mercado Libre, AliExpress, Alibaba, eBay, Temu), una tabla/migración, una pantalla del frontend, o al cerrar una tarea y actualizar ROADMAP.md.
---

# Flujo de trabajo del proyecto

Documentos de referencia (leer el que aplique antes de tocar código):
- `documentacion/ROADMAP.md` — qué toca hacer y en qué estado está.
- `documentacion/ARQUITECTURA.md` — capas, reglas de dependencias, ADRs.
- `documentacion/DOCUMENTACION.md` — instalación, API, problemas comunes.
- `documentacion/guia_apis_marketplaces.md` — endpoints y reglas de cada marketplace.
- `.claude/skills/flujo-de-trabajo/ESTILO.md` — **guía de estilo "Grafito y naranja"**: leerla antes de tocar cualquier pantalla.

## 1. Ciclo de cada tarea

1. **Ubicar la tarea** en `ROADMAP.md` (si no existe, agregarla en la fase correcta).
2. **Marcarla `[-]`** si va a quedar a medias.
3. **Implementar** respetando las capas (§2) y la receta que corresponda (§3).
4. **Verificar** (§4). Sin verificación no se marca `[x]`.
5. **Documentar**: `ROADMAP.md` (marca + bitácora), `DOCUMENTACION.md` si cambia uso/API/config, `ARQUITECTURA.md` + ADR si cambia una decisión estructural.
6. **Contarle al usuario** qué se hizo, qué se verificó y qué queda pendiente (incluyendo tareas 👤 manuales).

## 2. Reglas no negociables

- **Capas del backend:** `api → services → (connectors | repositories) → (schemas | models | core)`. Nunca al revés.
  - Rutas finas: validan y delegan. Servicios sin conceptos HTTP. Conectores sin BD. Repositorios sin APIs externas.
- **Sólo APIs oficiales y permisos concedidos.** Nada de scraping ni de eludir 401/403. Si falta un permiso, se documenta y se pide por el canal oficial.
- **Secretos sólo en `backend/.env`** (vía `core/config.py`). Nunca en el frontend, en logs ni en el repo. Tokens cifrados en BD.
- **El navegador sólo habla con nuestro backend** (`frontend/src/api/client.ts`).
- **Dinero:** `Decimal`/`Numeric`, nunca `float` para persistir. Moneda siempre junto al precio.
- **Fechas:** UTC en backend; el frontend formatea a hora local.
- **No inventar endpoints, filtros ni campos** de una API externa: tomar de la documentación oficial o de la respuesta real (`available_filters`, etc.).
- **Interpretación honesta:** ranking ≠ unidades vendidas; tendencia ≠ ventas. La UI debe decirlo cuando corresponda.
- **Errores:** lanzar subclases de `AppError` (`core/errors.py`); nunca `HTTPException` desde servicios.
- **Idioma:** UI, docs y mensajes de error en español rioplatense. Identificadores de código en inglés.

## 3. Recetas

### 3.1 Nuevo endpoint sobre un conector existente
1. `connectors/<fuente>/connector.py`: método que llama a la API y **normaliza** a un DTO de `schemas/` (crear DTO si hace falta).
2. `services/…`: caso de uso (persistir snapshot si el dato sirve para histórico).
3. `api/v1/routes/…`: ruta con `response_model`, validación con `Query(...)` (patrones para IDs).
4. Test en `backend/tests/` usando el fixture `ml_api` (mock de la API; registrar respuesta con `ml_api.add(path, json)`).
5. Frontend: tipo en `api/types.ts`, función + clave `qk` en `api/endpoints.ts`.
6. Documentar en `DOCUMENTACION.md` §6.

### 3.2 Nuevo conector de marketplace (AliExpress, eBay, …)
1. Confirmar acceso aprobado y métodos habilitados (Fase 3 del roadmap). Sin aprobación, no se implementa contra supuestos.
2. Crear `connectors/<fuente>/` con: `http.py` (auth/firma, reintentos, mapeo de errores a `AppError`), `connector.py` (métodos → DTOs de dominio), `__init__.py` con `SOURCE`.
3. Credenciales en `Settings` (`<fuente>_...`) + `.env.example` documentado.
4. Ensamblado en `api/deps.py`. Servicio propio o extensión del existente.
5. Tests con `httpx.MockTransport` (nunca llamar a la API real en tests).
6. ADR si introduce algo estructural (p. ej. cola de trabajos).

### 3.3 Cambio en la base de datos
1. Modificar/crear modelo en `backend/app/models/` y exportarlo en `models/__init__.py`.
2. `uv run alembic revision --autogenerate -m "descripcion"` → **revisar** el archivo generado.
3. `uv run alembic upgrade head`.
4. Repositorio en `repositories/` para las consultas.

### 3.4 Nueva pantalla del frontend
1. Carpeta `frontend/src/features/<feature>/` con `<Feature>Page.tsx` (y subcomponentes propios).
2. Datos con `useQuery`/`useMutation` usando `mlApi`/`qk`; nunca `fetch` directo.
3. Estado navegable (filtros, categoría, término) en la URL con `useSearchParams`.
4. Seguir `ESTILO.md` (patrones: tablero con vista rápida, ficha, comparar). Reutilizar `components/` (`PageHeader`, `ErrorBox`, `Spinner`…) y las clases de `global.css` (`.kpis`, `.table-card`, `.quick`, `.spec`, `.compare-table`…) con valores de `tokens.css`; no hardcodear colores.
   - Productos: helpers de `lib/product.ts` (agrupar atributos, GTIN, señal de demanda). Lista para comparar: `lib/compare.ts` (guarda la ficha; 0 llamadas).
   - Si un estilo cambia, actualizar `tokens.css` **y** `ESTILO.md`.
5. Ruta en `app/router.tsx` y entrada en `NAV` de `components/Layout.tsx`.

## 4. Verificación obligatoria

```bash
cd backend  && uv run ruff check . && uv run ruff format --check . && uv run pytest -q
cd frontend && npm run build && npm run lint
```

Si la tarea toca una API externa real, además validar con la cuenta conectada (Swagger en `/docs` o la pantalla) y anotar en la bitácora qué devolvió.

## 5. Actualizar el roadmap

- `[x]` hecho y verificado · `[-]` parcial/bloqueado (con motivo) · `[ ]` sin tocar.
- Actualizar la tabla *Resumen de estado* si cambia el estado de una fase.
- Agregar una fila a la **Bitácora**: fecha (YYYY-MM-DD), qué se hizo, próximo paso.
- No borrar tareas hechas; se pueden reformular o mover las pendientes.

# Evaluación de Mercado — instrucciones para el asistente

Proyecto privado (2 usuarios) de análisis de mercado: Mercado Libre Argentina vs. abastecimiento internacional.

- Antes de cualquier tarea de desarrollo, usar la skill `flujo-de-trabajo` (`.claude/skills/flujo-de-trabajo/SKILL.md`).
- El estado y las próximas tareas están en `documentacion/ROADMAP.md`; mantenerlo actualizado (marcas + bitácora) al cerrar cada tarea.
- Arquitectura y reglas de capas: `documentacion/ARQUITECTURA.md`.
- Sólo APIs oficiales y permisos concedidos; nada de scraping ni de eludir restricciones.
- Comunicación con el usuario en español rioplatense.

Verificación:
- Backend (`backend/`): `uv run ruff check . && uv run pytest -q`
- Frontend (`frontend/`): `npm run build && npm run lint`

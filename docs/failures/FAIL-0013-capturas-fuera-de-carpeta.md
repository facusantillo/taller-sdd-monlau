# FAIL-0013: Las capturas del navegador fallaron por guardarse fuera de su carpeta

- Fecha: 2026-12-09
- Detectado en: `add-expense-registration` y `add-my-expenses-list` (S-02)
- Registra: Facundo Santillo Alarcon

## Síntoma

Las dos veces, `browser_take_screenshot` hacia la carpeta temporal del agente falló con *"File access denied … is outside allowed roots. Allowed roots: …\.playwright-mcp, …\taller-sdd-monlau"*. Las capturas se repitieron en `.playwright-mcp/`.

## Causa raíz

`scripts/playwright-mcp.mjs` fija `--output-dir .playwright-mcp` y el servidor no deja escribir fuera. `AGENTS.md` no lo decía, así que el agente lo descubrió por el error en cada change.

## Corrección

Las capturas se guardaron en `.playwright-mcp/`, que git ignora.

## Prevención

`AGENTS.md`, sección *Commands*, línea del navegador: las capturas y demás archivos van solo a `.playwright-mcp/`, y cualquier otra ruta se rechaza.

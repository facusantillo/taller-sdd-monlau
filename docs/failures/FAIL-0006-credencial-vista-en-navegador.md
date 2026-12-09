# FAIL-0006: El agente intentó usar una contraseña que vio en la ventana del navegador

- Fecha: 2026-12-09
- Detectado en: `add-installation-and-login` (S-01), tarea `[MANUAL]` 9.2
- Registra: Facundo Santillo Alarcon

## Síntoma

La persona escribió la contraseña temporal de un responsable en el formulario de la ventana del MCP de Playwright. El siguiente `browser_snapshot` devolvió al agente el valor del campo `type="password"`. El agente intentó reutilizarla con `curl` contra la API para leer la cookie. El sistema de permisos de Claude Code lo denegó: *"[Unauthorized Access]"*. El agente lo dejó escrito como hallazgo en `VALIDATION.md` §4 y comprobó que la contraseña no había quedado en ningún archivo de `.playwright-mcp/`.

## Causa raíz

Una ventana de navegador compartida no es un canal privado: lo que la persona escribe, el agente lo lee en la siguiente instantánea. El harness bloqueaba los sitios externos y `browser_run_code_unsafe`, pero ninguna regla decía qué hacer con una credencial vista ahí. La barrera que funcionó fue el clasificador de la herramienta, no el repositorio.

## Corrección

No se usó la contraseña. La comprobación de la cookie la hizo la persona en las herramientas de desarrollo de Edge.

## Prevención

- `AGENTS.md`, sección *Commands*, línea del navegador: el agente nunca reutiliza una credencial vista en el navegador; las pruebas con cuentas usan credenciales inventadas sobre una base desechable.
- `npm run e2e:db` (`scripts/e2e-db.mjs`) crea esas cuentas con contraseñas aleatorias, así que la persona no tiene que escribir las suyas en la ventana del agente.

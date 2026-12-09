# FAIL-0017: El agente llamó a un formateador que el repositorio no tiene, con un `npx` que podía descargarlo

- Fecha: 2026-12-09
- Detectado en: `add-pending-review-list` (S-04), tarea 4.4
- Registra: Facundo Santillo Alarcon

## Síntoma

Para revisar el formato de `src/backend/api/app.ts`, el agente ejecutó `npx prettier --check src/backend/api/app.ts`, que respondió *"[warn] Code style issues found in the above file"*. Prettier no está en ningún `package.json` ni en `lefthook.yml`. El agente lo comprobó con `grep` justo después, dejó de usarlo y corrigió el formato a mano.

## Causa raíz

`AGENTS.md` dice «Do not invent commands that are not listed here», pero nada lo hacía cumplir. `npx` sin `--no-install` descarga y ejecuta cualquier paquete que no esté instalado: es la misma puerta que FAIL-0001 cerró solo para OpenSpec, con una regla escrita para esa herramienta.

## Corrección

Ninguna en el repositorio: el agente no dejó cambios. Se valoró añadir Prettier al stack, pero reformatea 67 de 153 archivos de `src/` y el SDD gate exige un change archivado para tocarlos. La persona decidió no añadir formateador.

## Prevención

- `scripts/hooks/guard-bash.mjs` bloquea `npx`, `npx.cmd`, `npm exec` y `npm x` sin `--no-install` (o `--no`), en Bash, PowerShell y `cmd /c`, con tests en `scripts/hooks/hooks.test.mjs`. El mensaje remite a los scripts de `AGENTS.md` y a preguntar a la persona si falta una herramienta.

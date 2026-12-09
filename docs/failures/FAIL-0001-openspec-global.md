# FAIL-0001: El agente llamó al OpenSpec global, de otra versión, en lugar del fijado en el proyecto

- Fecha: 2026-12-09
- Detectado en: `add-project-bootstrap` (S-01), al proponer
- Registra: Facundo Santillo Alarcon

## Síntoma

El proyecto fija `@fission-ai/openspec` 2.3.0, pero en la máquina había un `openspec` global 1.4.1 en el `PATH`. Con el global, `openspec instructions create --json`, que usa el skill de propose, fallaba con *"No changes found"*. Con `./node_modules/.bin/openspec` respondía bien. El agente tuvo que encontrar el motivo y cambiar de binario a mano.

## Causa raíz

`AGENTS.md` y los skills de OpenSpec escriben los comandos como `openspec …`, y eso resuelve al primer `openspec` del `PATH`. Los scripts de npm (`npm run check:specs`) usan el binario del proyecto, pero el agente llama a la CLI directamente. El hook de inicio de sesión (`scripts/hooks/session-context.mjs`) también lanzaba `openspec list` del `PATH`. Fijar la versión en `package.json` no sirve si la invocación no pasa por el proyecto. Con codegraph ya estaba resuelto ("nunca vía `npx` o global"), pero no con OpenSpec.

## Corrección

La persona actualizó su OpenSpec global a 2.3.0 para seguir trabajando. En el repositorio, `harness-v1.2.0`.

## Prevención

- `AGENTS.md`, sección *Commands*: OpenSpec se invoca siempre como `npx --no-install openspec …`, también cuando un skill escribe `openspec …`.
- `scripts/hooks/session-context.mjs` usa el binario del proyecto, y avisa al agente al empezar la sesión si hay un `openspec` global con otra versión. Lo cubren sus tests en `scripts/hooks/session-context.test.mjs`.

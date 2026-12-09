# FAIL-0004: Un change se archivó sin pasar por el verify, y nada lo detectó

- Fecha: 2026-12-09
- Detectado en: `add-password-change` (S-01), al revisar la bitácora después del merge (PR #36)
- Registra: Facundo Santillo Alarcon

## Síntoma

El orden fue: apply (24/25), firma, commit `e8738af`, `/openspec-archive-change` y PR #36. No hubo ningún `/openspec-verify-change`: no aparece en la sesión del agente ni en el `VALIDATION.md` archivado. La PR pasó el SDD gate y se mergeó.

En el change anterior, `add-installation-and-login`, el verify sí se ejecutó y dejó una sugerencia abierta (D-58 dice `Max-Age=0` y Express 5 usa `Expires`). La persona la archivó así a sabiendas, pero esa decisión no quedó escrita en ningún sitio.

## Causa raíz

`AGENTS.md` pone el verify en el ciclo («apply → verify → signed `VALIDATION.md` → archive»), pero ningún paso lo exigía. Ni `tasks.md` tenía una tarea de verify, ni la plantilla de `VALIDATION.md` pedía su resultado, ni la guía del archivado lo comprobaba. Un paso que solo vive en una frase del ciclo se salta en cuanto el flujo va rápido.

## Corrección

`add-password-change` ya está archivado y los archivados no se modifican. Su verify no se va a recuperar. Queda registrado aquí.

## Prevención

- `openspec/config.yaml`, `rules.tasks`: la antepenúltima tarea ejecuta `/openspec-verify-change` sobre el estado final del change y anota el resultado en `VALIDATION.md`.
- `docs/templates/VALIDATION.md`, sección «Verify»: críticos, avisos y sugerencias, y la decisión de la persona sobre cada uno que quede abierto.
- `openspec/config.yaml`, `operations.archive.guidance`: no se archiva sin la sección «Verify» rellena, y antes de archivar se enseñan a la persona los hallazgos abiertos.

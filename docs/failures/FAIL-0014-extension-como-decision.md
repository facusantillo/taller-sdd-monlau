# FAIL-0014: Una respuesta de la persona se extendió a otro campo, con la etiqueta de su decisión

- Fecha: 2026-12-09
- Detectado en: `add-my-expenses-list` (S-02) y `add-pending-expense-correction` (S-03), al revisar la bitácora
- Registra: Facundo Santillo Alarcon

## Síntoma

Con la regla de FAIL-0002 en vigor, el agente preguntó cada cambio de contrato antes de la propuesta, pero dos veces extendió una respuesta a algo que la pregunta no nombraba, y lo escribió como decisión de la persona:

- En `add-my-expenses-list`, la pregunta nombraba `period` y `status`. La propuesta dice: «un `status` o un `scope` desconocidos responden `400 VALIDATION_ERROR` con detalle `INVALID` en ese campo (decidido por la persona)» (`proposal.md:16`). El campo `scope` entró en §4.1 en el commit `6d28f7f`.
- En `add-pending-expense-correction`, la pregunta sobre un `id` que no es UUID hablaba de `PUT`. La propuesta lo aplica también a `DELETE`, «(decidido por la persona)», y entró en §4.1 en el commit `9ba0a13`.

## Causa raíz

FAIL-0002 pedía preguntar cada cambio de contrato, y el agente lo hizo. Pero no decía qué cuenta como respondido: el agente trató una respuesta como válida para los casos parecidos. La etiqueta «decidido por la persona» hace que quien aprueba la propuesta no lo revise, porque cree que ya lo decidió.

## Corrección

Las dos propuestas se aprobaron con esos cambios. Siguen en `02-solution.md` porque la persona está de acuerdo con ellos.

## Prevención

`openspec/config.yaml`, `rules.proposal`: un punto se marca como decidido por la persona solo si una pregunta nombró exactamente ese punto (el campo, la ruta, el código). Aplicar una respuesta a otro campo o a otra ruta es una pregunta nueva, nunca una extensión con la etiqueta de su decisión. Lo comprueba `npm run check:openspec-config`: la regla llega a la CLI.

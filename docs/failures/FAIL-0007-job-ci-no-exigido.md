# FAIL-0007: Un job del CI no estaba entre los checks exigidos, y una PR se mergeó sin esperarlo

- Fecha: 2026-12-09
- Detectado en: PR #36 (`add-password-change`), al revisar la bitácora
- Registra: Facundo Santillo Alarcon

## Síntoma

La PR #36 se mergeó a las 22:46:03. El job «Product build and tests» de su ejecución (48179760894) terminó a las 22:46:16. Pasó, pero el merge no lo esperó. El ruleset «main protegida» exigía solo «Harness checks» y «SDD gate». Con el auto-merge activado, una PR con los tests del producto en rojo se habría mergeado igual.

## Causa raíz

«Product build and tests» nació con el bootstrap (`fab03bd`, PR #33), cuando el ruleset ya existía, y nadie lo añadió a la lista. «Dependency review» tampoco estaba. El workflow es código del repositorio, pero los checks exigidos son una configuración de GitHub que vive fuera de él y no evoluciona sola.

## Corrección

El 2026-12-08 se añadieron «Product build and tests» y «Dependency review» a los checks exigidos del ruleset «main protegida».

## Prevención

- `.github/workflows/ci.yml`: un comentario al principio dice que todo job nuevo se añade también a los checks exigidos del ruleset de `main`, con su nombre exacto.
- `AGENTS.md`, sección *Rules you never break*: lo mismo, para cualquier agente que toque el workflow.

Comprobarlo con un check automático necesitaría leer el ruleset desde el CI. Queda como mejora posible.

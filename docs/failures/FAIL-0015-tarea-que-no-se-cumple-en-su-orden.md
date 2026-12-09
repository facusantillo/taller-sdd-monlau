# FAIL-0015: El agente escribió tareas cuya comprobación solo se cumplía con una tarea posterior

- Fecha: 2026-12-09
- Detectado en: `add-expense-registration` (S-02) y `add-pending-expense-correction` (S-03), durante el apply
- Registra: Facundo Santillo Alarcon

## Síntoma

- En `add-expense-registration`, una tarea decía «Los tests actuales de `HomeScreen` y `App` siguen sin cambios». No se podía cumplir: `src/frontend/tsconfig.json` incluye `test/` en el typecheck, y la nueva prop obligatoria de `HomeScreen` obligaba a pasarla en el `setup` de sus tests. Lo marcó el verify como aviso.
- En `add-pending-expense-correction`, la tarea 8.2 pedía `npm run typecheck -w src/frontend` sin errores, pero el único error, en `App.tsx`, solo se cerraba al pasar las props nuevas del detalle en la 9.2. Quedó una línea de «Estado» en `tasks.md` y una nota en `VALIDATION.md` §4.

## Causa raíz

Al escribir `tasks.md`, el agente redacta la comprobación de cada tarea por separado, sin recorrer el orden en que se cumplirán. Ninguna regla de `rules.tasks` pedía que cada comprobación pudiera pasar al terminar su tarea.

## Corrección

En los dos changes se dejó escrito: una nota del verify en el primero, y una línea de «Estado» y una nota en `VALIDATION.md` en el segundo.

## Prevención

`openspec/config.yaml`, `rules.tasks`: la comprobación de cada tarea tiene que poder pasar cuando esa tarea termina, en el orden de la lista. Si depende de una tarea posterior, se mueve a esa tarea. Lo comprueba `npm run check:openspec-config`: la regla llega a la CLI.

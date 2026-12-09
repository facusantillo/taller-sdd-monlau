# FAIL-0018: Tests escritos sin mirar los vecinos, y un test roto por las comillas de la shell

- Fecha: 2026-12-09
- Detectado en: `add-expense-decisions` (S-04), tarea 7.1, y `add-pending-review-list` (S-04), RED de la lista
- Registra: Facundo Santillo Alarcon

## Síntoma

- En `add-expense-decisions`, los tests de `RejectExpenseForm` usaban *matchers* de jest-dom (`toBeInTheDocument`, `toBeEnabled`, `toHaveValue`, `toHaveAttribute`) que el repositorio no instala. El RED falló por el motivo esperado (el componente no existía) y tapó el otro fallo, que salió en el GREEN: 8 de 11 tests en rojo y `TS2339` en `npm run typecheck`.
- En `add-pending-review-list`, el agente escribió el test de aplicación de la lista con `node -e "…"`. Unas comillas dobles anidadas dejaron `toEqual([Rechazado])`, un identificador que no existe. El agente lo vio al leer el RED y lo corrigió antes del GREEN.

## Causa raíz

La regla de tareas «Follow the patterns already in the repository» no dice cuándo mirar los patrones: el agente escribió el test sin abrir antes uno vecino. Y nada impedía escribir archivos de código desde la shell, donde las comillas cambian el texto sin avisar.

## Corrección

Los tests de `RejectExpenseForm` se pasaron al patrón de los vecinos (`.disabled`, `getAttribute`, `.value`, `toBeTruthy`), sin añadir dependencias. El test de la lista se corrigió a `toEqual(["Rechazado"])`.

## Prevención

- `openspec/config.yaml`, guía de `apply`: antes de escribir un archivo de test, abrir un test vecino del mismo tipo y usar sus imports, sus helpers y sus *matchers*, nunca una biblioteca que el workspace no instala.
- `openspec/config.yaml`, guía de `apply`: crear y editar archivos con la herramienta de edición, nunca con `node -e`, `echo` ni redirecciones de la shell.

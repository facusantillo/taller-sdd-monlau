# FAIL-0019: Un slice partido en changes que no se pueden recorrer, y un escenario provisional que no se puede retirar

- Fecha: 2026-12-09
- Detectado en: `add-expense-decisions` y `add-pending-review-list` (S-04)
- Registra: Facundo Santillo Alarcon

## Síntoma

- `03-slices.md` repartió S-04 en dos changes, y la lista que lleva al responsable al gasto ajeno cayó en el segundo. Con el primero solo, «Aprobar» y «Rechazar» existían sin camino en la interfaz. El agente lo descubrió al proponer el primer change y la persona tuvo que decidir a mitad qué parte del gate cerraba cada uno.
- La spec de `expenses` tenía un escenario provisional («Un responsable pide todos los gastos antes de tener su lista: 403»). Para retirarlo, `openspec validate --strict` rechazó el MODIFIED sin ese escenario, y OpenSpec no permite retirar un escenario suelto. Hubo que hacer un REMOVED del requisito entero y un ADDED con otro nombre.

## Causa raíz

- `/create-slices` pedía nombrar los changes de cada slice, pero no ordenarlos para que cada uno se pudiera recorrer, ni decir qué parte del gate cierra cada uno.
- Las reglas de `specs` no decían dónde escribir un comportamiento que solo vale hasta que llega otro change.

## Corrección

- S-04: el primer change entregó los botones con tests de componente y llevó la prueba manual al segundo, escrito en su «Out of scope», en la §8 de su `VALIDATION.md` y en una tarea del segundo change.
- `expenses`: REMOVED de «Permisos de la lista de gastos» con su *Reason* y su *Migration*, y ADDED de «Permisos de la lista propia y la del equipo».

## Prevención

- `/create-slices` (las dos copias): los changes de un slice se ordenan para que cada uno se pueda recorrer de punta a punta en la interfaz. Si no se puede, la sección del slice dice qué comprobaciones del gate cierra cada uno. Hay una casilla más en la lista final.
- `openspec/config.yaml`, `rules.specs`: un comportamiento que solo vale hasta que llega otro change («hasta que exista…») va en un requisito propio, para que el change que lo termina lo retire con un REMOVED.

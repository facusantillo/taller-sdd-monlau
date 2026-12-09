# Proposal

## Why

Avanza el slice **S-04: Aprobar y rechazar gastos** (issue #11) de [`03-slices.md`](../../../docs/initiatives/expense-tracker-mvp/03-slices.md). Su sub-issue es #26. Es el segundo y último change del slice: `add-expense-decisions` (#25) ya trajo aprobar y rechazar desde el detalle. Esta PR cierra el slice. Cubre RF-11 y la parte de RF-12 de la nueva operación de responsable llamada por un miembro. Su `VALIDATION.md` cubre el gate entero del slice: S-04-G1 (también el contador), S-04-G2 (ya probado en #25) y S-04-G3.

Hoy un responsable puede aprobar o rechazar un gasto, pero no tiene forma de llegar a él desde la aplicación. Solo ve sus propios gastos, no sabe cuántos esperan su decisión y no puede repasar lo que ha gastado el equipo en un mes. Un Pendiente olvidado se queda ahí hasta que alguien lo menciona, y bloqueará el cierre del mes cuando llegue S-07 (RK-03). El PRD pide que los responsables vean todos los gastos y, en todo momento, cuántos esperan su decisión, sin avisos fuera de la aplicación (D-05, D-21, R-08).

## What Changes

- **Lista de todos los gastos para responsables** (RF-11, D-21, D-41): `GET /api/v1/expenses` con `scope=all` devuelve a un responsable los gastos de todo el equipo, también los suyos. Usa la misma forma, el mismo orden y los mismos filtros `period` y `status` que la lista propia, y sigue sin paginar. Con `status=PENDING` y sin `period` devuelve todos los Pendientes del equipo. Un miembro sigue recibiendo `403 FORBIDDEN`.
- **Filtrar por persona con `authorId`** (RF-11; reglas decididas por la persona):
  - `authorId` sin `scope`, o con `scope=all`, filtra la lista del equipo por esa persona. Un responsable también puede pedir la suya.
  - `scope=mine` con `authorId` responde `400 VALIDATION_ERROR` con `{ field: "authorId", code: "INVALID" }`.
  - Un `authorId` que no es un UUID responde `400` con el mismo detalle.
  - Un UUID que no es de ninguna cuenta responde `200 { "expenses": [] }`.
  - A un miembro con `authorId` se le sigue respondiendo `403 FORBIDDEN`.
- **Cuántos gastos esperan decisión** (RF-11, D-05, D-20, gate S-04-G1; ruta decidida por la persona): una ruta nueva, `GET /api/v1/expenses/pending-count`, responde `200 { "count": N }`. N es el número de gastos Pendientes de otras personas, de cualquier periodo; nunca cuenta los del propio responsable. Es solo para responsables: a un miembro le responde `403 FORBIDDEN`.
- **Contador en la pantalla de inicio** (decidido por la persona):
  - La pantalla de inicio de un responsable muestra «N gastos esperan tu decisión» o «Ningún gasto espera tu decisión».
  - Pide el recuento cada vez que se muestra el inicio, sin refresco automático.
  - Un botón abre «Gastos del equipo» con los Pendientes.
  - Un miembro no ve ni el contador ni el botón, y la interfaz no pide el recuento.
- **Pantalla «Gastos del equipo»** (RF-11, RF-24):
  - Desde el contador se abre en el modo «Pendientes de todos los meses» (decidido por la persona): pide `scope=all&status=PENDING` sin `period`, no tiene navegación de mes y cada gasto muestra su periodo. Al elegir otro estado, la pantalla pasa al mes en curso con ese estado.
  - En el modo por mes tiene la misma navegación de meses y el mismo filtro «Estado» que «Mis gastos». Además ofrece un botón para volver a «Pendientes de todos los meses».
  - Cada gasto muestra, además de lo que muestra «Mis gastos», quién lo apuntó.
  - Los gastos del propio responsable aparecen en todas las vistas con la marca «Tuyo» (decidido por la persona). Así se ve por qué el contador puede ser menor que la lista. Al abrirlos, el detalle ofrece «Editar» y «Borrar», no «Aprobar» ni «Rechazar», como ya hace hoy.
  - Filtro «Persona» (decidido por la persona): ofrece «Todas» y los autores de la lista cargada sin filtro de persona, por nombre. Al elegir una persona, la interfaz pide la lista con su `authorId`.
  - Tocar un gasto abre su detalle, donde ya se puede aprobar o rechazar. «Volver a la lista» vuelve a «Gastos del equipo» en el mismo sitio.
  - Funciona igual en un móvil de 360 px y en el escritorio.
- **Prueba manual del flujo completo de decidir en la app** (S-04-G3, G-06), que `add-expense-decisions` dejó para este change. Se hace con las cuentas inventadas de `npm run e2e:db`: un responsable ve el contador, abre los Pendientes, aprueba un gasto y rechaza otro con motivo desde el móvil, y quien lo apuntó ve el nuevo estado y el motivo.
- **Propuesto por el agente, para revisar** (ninguna pregunta nombró estos puntos):
  - Si el recuento falla con `5xx` o sin respuesta, el inicio dice «No se ha podido saber cuántos gastos esperan tu decisión.» y el botón sigue disponible. Con `401`, la interfaz vuelve a la pantalla de acceso.
  - Al cambiar de mes o de estado, el filtro «Persona» vuelve a «Todas», porque sus opciones salen de la lista sin filtro de persona.
  - `pending-count` ignora los parámetros de la consulta.
- **Documentos de la iniciativa** (se aprueban con esta propuesta):
  - `02-solution.md`, sección 4.1, fila de `GET /api/v1/expenses?period=&status=&authorId=&scope=mine|all`:
    - «Qué hace» añade que `authorId` sin `scope` equivale a `scope=all`, y que un `authorId` que no es de ninguna cuenta da una lista vacía.
    - Errores: `400 VALIDATION_ERROR` (`REQUIRED` en `period`; `INVALID` en `period`, `status`, `scope` o `authorId`, que debe ser un UUID y no se combina con `scope=mine`) y `403 FORBIDDEN` (miembro con `scope=all` o con `authorId`).
  - Misma sección, fila nueva en **Gastos**: `GET /api/v1/expenses/pending-count`, que responde `200 { count }` con los gastos Pendientes de otras personas de cualquier periodo, solo para responsables. Errores: `403 FORBIDDEN` (miembro). RF-11.
  - `02-solution.md`, campo *Fecha*: anota la actualización en `add-pending-review-list`.
  - `03-slices.md` no cambia ahora. Al archivar, la fila de S-04 de la tabla de progreso anota `add-pending-review-list` en la columna *Archivado* y pasa a «Cerrado», y el campo *Fecha* lo recoge.
  - `01-prd.md` no cambia.

### Endpoints `/api/v1`

| Método | Ruta | Cambio | Quién puede llamarla |
|---|---|---|---|
| GET | `/api/v1/expenses?period=&status=&authorId=&scope=mine\|all` | Cambia: `scope=all` y `authorId` dejan de responder `403` a un responsable y devuelven los gastos del equipo, o los de esa persona. `authorId` sin `scope` equivale a `scope=all`. Nuevo `400 VALIDATION_ERROR` con `{ field: "authorId", code: "INVALID" }` si `authorId` no es un UUID o va con `scope=mine`. Lo demás no cambia. | Cualquier persona con sesión y sin contraseña temporal. `scope=all` y `authorId`, solo responsables (miembro: `403 FORBIDDEN`). |
| GET | `/api/v1/expenses/pending-count` | Nuevo. Responde `200 { count }`: los gastos Pendientes de otras personas, de cualquier periodo. Errores: `401 UNAUTHENTICATED`, `403 PASSWORD_CHANGE_REQUIRED` y `403 FORBIDDEN` (miembro). | Un responsable, con sesión y sin contraseña temporal. |

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `expenses`:
  - La lista de gastos se abre a los responsables con `scope=all` y `authorId`. Cambia el requisito «Validación de la consulta de la lista» (`authorId`).
  - «Permisos de la lista de gastos» se retira y lo sustituye «Permisos de la lista propia y la del equipo», donde un responsable ya no recibe `403`. Se sustituye porque un requisito modificado no puede quitar el escenario provisional «Un responsable pide todos los gastos antes de tener su lista».
  - Se añaden la lista de todos los gastos para responsables y, en la interfaz, la pantalla «Gastos del equipo» con sus modos, su filtro «Persona» y su detalle.
- `approvals`: se añaden cuántos gastos esperan decisión (`pending-count`), sus permisos y el contador en la pantalla de inicio de un responsable.

`accounts`, `periods` y `platform` no cambian.

## Out of scope

- `GET /api/v1/users` y elegir en el filtro «Persona» a alguien sin gastos en la lista: llega con la gestión de cuentas, `add-account-management` (#27), S-05.
- Refresco automático del contador y avisos fuera de la app (D-05).
- Decidir varios gastos a la vez desde la lista.
- Paginación de las listas (D-41).
- `updatedAt` en la lista: solo lo lleva el detalle, como decidió `add-expense-decisions`.
- Revertir una decisión: `add-decision-reversal` (#29), S-06. Cerrar meses y `409 PERIOD_CLOSED`: `add-period-close` (#30), S-07.
- Totales del equipo por categoría y persona: `add-period-totals` (#32), S-09.
- Direcciones propias para las pantallas: recargar la página vuelve al inicio, como en `add-my-expenses-list`.

## Impact

- **Código nuevo o cambiado:**
  - `src/backend/`:
    - `domain/expenses.ts`: `authorId` opcional en el filtro de la lista y el recuento en el puerto `ExpenseRepository`.
    - `application/list-expenses.ts` y un servicio nuevo de recuento.
    - `PrismaExpenseRepository` e `InMemoryExpenseRepository`.
    - `api/expenses.ts`: la consulta de la lista con `authorId` y la ruta `pending-count`.
    - `createApp` y `main.ts`.
  - `src/frontend/app/`: el cliente de la API, `HomeScreen`, una pantalla nueva `TeamExpensesScreen`, `App` (estado y navegación entre pantallas) y los estilos.
- **Base de datos:** sin cambios de esquema ni migraciones. Los índices `(authorId, period)` y `(period, status)` ya existen.
- **Dependencias nuevas:** ninguna.
- **Documentación y fuentes de verdad:**
  - `02-solution.md`: la fila de la lista, la fila nueva de `pending-count` y el campo *Fecha*.
  - Al archivar, la fila de S-04 y el campo *Fecha* de `03-slices.md`.
- **PR:** `Closes #26` y `Closes #11`. El `VALIDATION.md` cubre el gate del slice S-04 entero.

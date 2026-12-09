# Proposal

## Why

Avanza el slice **S-04: Aprobar y rechazar gastos** (issue #11) de [`03-slices.md`](../../../docs/initiatives/expense-tracker-mvp/03-slices.md). Su sub-issue es #25. Es el primero de los dos changes del slice: el segundo, `add-pending-review-list` (#26), trae la lista de todos los gastos, el contador de Pendientes y la prueba manual del flujo completo, así que esta PR no cierra el slice. Cubre RF-06, RF-07 (el rechazo por periodo cerrado de los dos llega en S-07), la parte de RF-09 de las decisiones en el historial y la parte de RF-12 de las operaciones de responsable llamadas por un miembro.

Hoy un gasto apuntado se queda Pendiente para siempre: nadie puede aprobarlo ni rechazarlo, y quien lo apuntó no sabe si se lo van a pagar ni por qué no. El ciclo de un gasto está a medias. Un responsable tiene que poder aprobar el gasto de otra persona o rechazarlo con un motivo, y tiene que quedar constancia de quién decidió y cuándo (D-12, D-16, D-33). Nadie decide sobre sus propios gastos (D-20). Si dos responsables deciden a la vez, solo vale una decisión (D-36). Un responsable tampoco puede acabar aprobando un importe distinto del que ha revisado porque el autor lo editó entre medias.

## What Changes

- **Aprobar un gasto Pendiente de otra persona** (RF-06, D-12, D-33): `POST /api/v1/expenses/{id}/approve` con `{ updatedAt }`, el `updatedAt` del detalle que el responsable ha revisado. El gasto pasa a Aprobado y su historial gana el evento `APPROVED`, con el responsable como autor, la fecha y hora y sin motivo.
- **Rechazar un gasto Pendiente de otra persona con motivo** (RF-07, D-12, D-33): `POST /api/v1/expenses/{id}/reject` con `{ reason, updatedAt }`. El gasto pasa a Rechazado y su historial gana el evento `REJECTED` con el motivo.
- **Respuesta** (decidido por la persona): las dos responden `200` con el detalle del gasto en la forma de `GET /api/v1/expenses/{id}`: el gasto con su nuevo estado y `history`, que ya incluye el evento nuevo.
- **El detalle incluye `updatedAt`** (decidido por la persona): `GET /api/v1/expenses/{id}` añade `updatedAt`, el instante de la última edición o decisión. Así el cliente sabe qué versión del gasto está mostrando.
- **Se decide sobre lo que se ha visto** (D-36, decidido por la persona): si el gasto ha cambiado desde el `updatedAt` enviado, por ejemplo porque el autor lo editó, la decisión responde `409 EXPENSE_CHANGED` y no se escribe nada.
- **Validación del motivo** (decidido por la persona): se guarda sin espacios al principio ni al final. `REQUIRED` si falta, está vacío o solo tiene espacios; `INVALID` si no es texto; `REASON_LENGTH` si pasa de 500 caracteres después de recortarlo. Es el mismo patrón que el concepto.
- **Validación de `updatedAt`** (decidido por la persona): `REQUIRED` si falta e `INVALID` si no es un instante ISO 8601.
- **Quién puede decidir y en qué estado** (D-20, D-21, D-37, gate S-04-G1 en su parte de decisiones):
  - Un miembro recibe `403 FORBIDDEN` antes de que se mire el gasto: exista o no, sea propio o ajeno (decidido por la persona; RF-12).
  - Un responsable recibe `403 OWN_EXPENSE` sobre un gasto propio.
  - Un gasto que no existe o un `id` que no es un UUID dan `404 NOT_FOUND` (decidido por la persona).
  - Un gasto que no está Pendiente da `409 INVALID_STATE`.
- **Orden de los errores** (decidido por la persona):
  1. La sesión: `401` y `403 PASSWORD_CHANGE_REQUIRED`.
  2. El rol: `403 FORBIDDEN`.
  3. Un `id` mal formado: `404`.
  4. La forma del cuerpo: `400`, en `updatedAt` y, al rechazar, en `reason`.
  5. El gasto: `404 NOT_FOUND`, `403 OWN_EXPENSE`, `409 INVALID_STATE` y, por último, `409 EXPENSE_CHANGED`. Un gasto que otra persona ya decidió da `409 INVALID_STATE` aunque su `updatedAt` también haya cambiado.
- **Decisiones simultáneas** (D-36, gate S-04-G2): si dos responsables deciden a la vez sobre el mismo gasto, gana una decisión y la otra recibe `409 INVALID_STATE`. El estado guardado coincide siempre con el último evento del historial (D-33, G-07).
- **Decidir desde el detalle** (RF-24; botones en el detalle decididos por la persona):
  - El detalle de un gasto Pendiente de otra persona, visto por un responsable, ofrece «Aprobar» y «Rechazar».
  - «Aprobar» decide al momento, con el botón desactivado mientras espera (decidido por la persona).
  - «Rechazar» abre en la propia página el campo «Motivo del rechazo», con «Confirmar rechazo» y «Cancelar».
  - Tras decidir, el detalle se pinta con la respuesta y muestra el aviso «Gasto aprobado.» o «Gasto rechazado.».
  - Con `409 INVALID_STATE`, `409 EXPENSE_CHANGED` o `404`, la interfaz vuelve a cargar el detalle y explica el motivo.
  - Funciona igual en un móvil de 360 px y en el escritorio.
  - Hasta que llegue la lista de #26, un responsable no puede llegar desde la interfaz al gasto de otra persona. Estos botones se prueban con tests de componentes, y la prueba manual del flujo de decidir (S-04-G3 y G-06) se hace en #26 (decidido por la persona). En este change, la prueba manual decide por la API con las cuentas inventadas de `npm run e2e:db` y comprueba en la interfaz que quien apuntó el gasto ve el nuevo estado y el motivo.
- **Documentos de la iniciativa** (se aprueban con esta propuesta):
  - `02-solution.md`, sección 4.1, fila de `GET /api/v1/expenses/{id}`: el detalle incluye `updatedAt`.
  - Misma sección, fila de `POST /api/v1/expenses/{id}/approve`:
    - «Qué hace» pasa a: aprueba un gasto Pendiente de otra persona (solo responsables) con `{ updatedAt }`, el `updatedAt` del detalle revisado, y responde `200` con el detalle en la forma de `GET /api/v1/expenses/{id}`.
    - Errores: `400 VALIDATION_ERROR` (`updatedAt`: `REQUIRED`, `INVALID`), `403 FORBIDDEN` (miembro), `403 OWN_EXPENSE`, `404 NOT_FOUND` (inexistente o `id` que no es un UUID), `409 INVALID_STATE`, `409 EXPENSE_CHANGED` (el gasto cambió después de ese `updatedAt`) y `409 PERIOD_CLOSED`.
  - Misma sección, fila de `POST /api/v1/expenses/{id}/reject`: lo mismo con `{ reason, updatedAt }`. El motivo se guarda recortado, y en el `400` también lleva `reason`: `REQUIRED`, `INVALID` y `REASON_LENGTH`.
  - La fila de `POST /api/v1/expenses/{id}/revert` no cambia: la decide `add-decision-reversal` (S-06).
  - `02-solution.md`, campo *Fecha*: anota la actualización en `add-expense-decisions`.
  - `03-slices.md` no cambia ahora. Al archivar, se anota `add-expense-decisions` en la columna *Archivado* de la fila de S-04 de la tabla de progreso, y el slice sigue Pendiente hasta #26.
  - `01-prd.md` no cambia.

### Endpoints `/api/v1`

| Método | Ruta | Cambio | Quién puede llamarla |
|---|---|---|---|
| POST | `/api/v1/expenses/{id}/approve` | Nuevo. Cuerpo `{ updatedAt }`; responde `200` con el detalle del gasto Aprobado. Errores: `400 VALIDATION_ERROR` (`updatedAt`: `REQUIRED`, `INVALID`), `401 UNAUTHENTICATED`, `403 PASSWORD_CHANGE_REQUIRED`, `403 FORBIDDEN` (miembro), `403 OWN_EXPENSE`, `404 NOT_FOUND` (inexistente o `id` que no es un UUID), `409 INVALID_STATE` y `409 EXPENSE_CHANGED`. | Un responsable, sobre un gasto de otra persona, con sesión y sin contraseña temporal. |
| POST | `/api/v1/expenses/{id}/reject` | Nuevo. Cuerpo `{ reason, updatedAt }`; responde `200` con el detalle del gasto Rechazado. Errores: los mismos que `approve`, y en el `400` también `reason`: `REQUIRED`, `INVALID` y `REASON_LENGTH`. | Un responsable, sobre un gasto de otra persona, con sesión y sin contraseña temporal. |
| GET | `/api/v1/expenses/{id}` | Cambia: la respuesta añade `updatedAt`. Lo demás no cambia. | Sin cambios. |

## Capabilities

### New Capabilities

- `approvals`: decidir sobre los gastos de otras personas y el rastro de esas decisiones. Recoge aprobar y rechazar con motivo, sus validaciones, quién puede decidir y en qué estado, el orden de los errores, la comprobación de que se decide sobre lo que se ha visto, las decisiones simultáneas, los eventos en el historial y, en la interfaz, «Aprobar» y «Rechazar» en el detalle. Es la capacidad `approvals` de la regla 6.4 de `02-solution.md`, que todavía no existe en `openspec/specs/`. Después la ampliará la reversión (S-06).

### Modified Capabilities

- `expenses`: el requisito «Detalle de un gasto con su historial» añade `updatedAt` a la respuesta del detalle.

`accounts`, `periods` y `platform` no cambian.

## Out of scope

- La lista de todos los gastos para responsables (`scope=all`, `authorId`), el contador de Pendientes de otras personas (RF-11, segunda parte de S-04-G1) y la prueba manual del flujo de decidir en la app (S-04-G3, G-06): llegan en `add-pending-review-list` (#26). Hasta entonces, la API sigue respondiendo `403` a un responsable con `scope=all` o `authorId`.
- `409 PERIOD_CLOSED` al aprobar o rechazar: llega con el cierre, en `add-period-close` (#30), S-07. Hoy ningún mes se cierra.
- Revertir una decisión y si la reversión comprueba `updatedAt`: `add-decision-reversal` (#29), S-06.
- Que la edición (`PUT /api/v1/expenses/{id}`) compruebe la versión: la persona decidió en `add-pending-expense-correction` que entre ediciones del autor gane la última, y eso no cambia.
- `updatedAt` en la lista, en el alta y en la respuesta de la edición: solo lo lleva el detalle.
- Avisos fuera de la app al decidir (D-05) y decidir varios gastos a la vez.
- Direcciones propias para el detalle (recargar la página vuelve al inicio, como en `add-my-expenses-list`).

## Impact

- **Código nuevo o cambiado:**
  - `src/backend/`: `domain/expenses.ts` (la regla de decisión, el motivo, `updatedAt` en el detalle y el puerto), un servicio nuevo en `application`, `PrismaExpenseRepository` y `InMemoryExpenseRepository`, `api/expenses.ts`, `api/errors.ts` (códigos `OWN_EXPENSE` y `EXPENSE_CHANGED`), `api/validation.ts` (código `REASON_LENGTH`), un middleware de rol en `api`, `createApp` y `main.ts`.
  - `src/frontend/app/`: cliente de la API, `ExpenseDetailScreen`, el formulario nuevo `RejectExpenseForm`, `App` y estilos.
- **Base de datos:** sin cambios de esquema ni migraciones. `expenses.updatedAt` (milisegundos), `expense_events.reason` (`VARCHAR(500)`) y el tipo de evento `APPROVED`/`REJECTED` ya existen.
- **Dependencias nuevas:** ninguna.
- **Documentación y fuentes de verdad:**
  - `02-solution.md`: tres filas de la sección 4.1 y el campo *Fecha*.
  - Al archivar, la fila de S-04 de `03-slices.md`.
- **PR:** cierra #25, no #11. El gate del slice lo cubre el `VALIDATION.md` de #26. Este change deja probados con tests S-04-G1 (en su parte de decisiones) y S-04-G2.

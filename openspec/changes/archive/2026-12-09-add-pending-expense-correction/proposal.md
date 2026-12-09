# Proposal

## Why

Avanza el slice **S-03: Corregir o borrar un gasto Pendiente** (issue #10) de [`03-slices.md`](../../../docs/initiatives/expense-tracker-mvp/03-slices.md). Su sub-issue es #24 y es el único change del slice, así que cierra su gate. Cubre RF-04 y RF-05 (el rechazo por periodo cerrado de los dos llega en S-07) y la parte de RF-24 de sus pantallas.

Hoy quien apunta un gasto ya no puede tocarlo: si se equivoca en el importe, elige la categoría que no era o lo apunta dos veces, lo único que puede hacer es pedir a un responsable que lo rechace y volver a apuntarlo. Es justo el ruido que se quería quitar: un error de dedo se convierte en una conversación y en un gasto Rechazado que no debería existir. Mientras nadie ha decidido sobre un gasto, quien lo apuntó tiene que poder corregirlo o retirarlo él solo (D-13), y esto tiene que existir antes de que lleguen las decisiones (S-04) y el cierre del mes (S-07).

## What Changes

- **Editar un gasto Pendiente propio** (RF-04, D-11, D-13, D-16): `PUT /api/v1/expenses/{id}` con los cuatro datos del gasto, `{ date, amountCents, category, concept }`, todos obligatorios: es un reemplazo completo, con las mismas validaciones y los mismos códigos `400` que el alta (decidido por la persona).
  - Responde `200` con el gasto en la forma del alta (decidido por la persona): el periodo, recalculado; el mismo autor, el mismo `createdAt` y estado Pendiente.
  - «Hoy» es el día de la edición en la zona de la instalación, así que un gasto Pendiente cuya fecha ya tiene más de 90 días solo se puede guardar si se cambia la fecha (D-11, gate S-03-G1).
  - La edición no se anota en el historial (D-16).
  - Dos ediciones del mismo gasto a la vez: gana la última (decidido por la persona).
- **Periodo recalculado al editar** (RF-03, D-11): se aplica la misma regla que al apuntar sobre la fecha nueva; la fecha real se conserva.
- **Borrar un gasto Pendiente propio** (RF-05, D-13, D-34): `DELETE /api/v1/expenses/{id}` responde `204`. El gasto desaparece con su historial y no vuelve a salir en ninguna lista ni detalle (gate S-03-G3).
- **Quién puede y en qué estado** (D-13, D-21, D-37, gate S-03-G2), igual para editar y borrar:
  - Un miembro que lo intenta sobre un gasto ajeno recibe `404 NOT_FOUND`, como si no existiera, igual que en el detalle; un responsable, que sí puede verlo, recibe `403 NOT_AUTHOR` (decidido por la persona: resuelve la contradicción entre el contrato y D-37).
  - Un gasto que no está Pendiente responde `409 INVALID_STATE`.
  - Un `id` que no es un UUID responde `404` (decidido por la persona).
  - Si el gasto se borró o dejó de estar Pendiente justo antes, la escritura lo detecta y responde `404` o `409` (D-36).
- **Orden de los errores de la edición** (decidido por la persona): primero la sesión; después un `id` mal formado (`404`) y la forma del cuerpo (`400` `REQUIRED` o `INVALID`); después el gasto (`404`, `403 NOT_AUTHOR`, `409 INVALID_STATE`); y por último las reglas del gasto contadas desde hoy (`400`).
- **Editar y borrar desde el detalle** (RF-24, decidido por la persona):
  - El detalle de un gasto Pendiente propio ofrece «Editar» y «Borrar»; los de otros estados, no. La lista no cambia.
  - «Editar» abre el formulario del alta con los datos del gasto, el título «Editar gasto» y el botón «Guardar cambios». «Cancelar» vuelve al detalle. Al guardar, vuelve al detalle actualizado con el aviso «Cambios guardados.», que añade el periodo nuevo si ha cambiado.
  - «Borrar» pide confirmación en la propia página («¿Borrar este gasto? No se puede deshacer.»). Tras borrar, vuelve a «Mis gastos» con el mismo mes y filtro y el aviso «Gasto borrado: 12,50 € en Dietas.»
  - Si el gasto ya no está Pendiente o ya no existe, la interfaz lo explica y vuelve a cargar el detalle (D-36).
  - Se usan igual en un móvil de 360 px y en el escritorio.
- **Documentos de la iniciativa** (se aprueban con esta propuesta):
  - `02-solution.md`, sección 4.1, fila de `PUT /api/v1/expenses/{id}`: «Qué hace» precisa el cuerpo `{ date, amountCents, category, concept }`, los cuatro obligatorios con las validaciones del alta, y la respuesta `200` con la forma del alta, el periodo recalculado y el mismo `createdAt`. En los errores, `403 NOT_AUTHOR` pasa a ser «responsable que no es el autor» y `404` pasa a `404 NOT_FOUND` (inexistente, `id` que no es un UUID, o ajeno para un miembro). `409 PERIOD_CLOSED` se queda: llega con S-07.
  - Misma sección, fila de `DELETE /api/v1/expenses/{id}`: los mismos cambios en `403 NOT_AUTHOR` y `404 NOT_FOUND`.
  - `02-solution.md`, campo *Fecha*: anota la actualización en `add-pending-expense-correction`.
  - `03-slices.md`, gate S-03-G2: «Editar o borrar un gasto ajeno responde `403 NOT_AUTHOR` a un responsable y `404` a un miembro (D-37), y uno que no está Pendiente, `409 INVALID_STATE`.» También su campo *Fecha*.
  - Al archivar, se actualiza la fila de S-03 en la tabla de progreso de `03-slices.md` (slice cerrado).
  - `01-prd.md` no cambia.

### Endpoints `/api/v1`

| Método | Ruta | Cambio | Quién puede llamarla |
|---|---|---|---|
| PUT | `/api/v1/expenses/{id}` | Nuevo. Cuerpo `{ date, amountCents, category, concept }`; responde `200` con el gasto editado y el periodo recalculado. Errores: `400 VALIDATION_ERROR` (los mismos códigos que el alta), `401 UNAUTHENTICATED`, `403 PASSWORD_CHANGE_REQUIRED`, `403 NOT_AUTHOR` (responsable que no es el autor), `404 NOT_FOUND` (inexistente, `id` que no es un UUID, o ajeno para un miembro) y `409 INVALID_STATE`. | Quien apuntó el gasto, con sesión y sin contraseña temporal. |
| DELETE | `/api/v1/expenses/{id}` | Nuevo. Responde `204` sin cuerpo. Errores: `401 UNAUTHENTICATED`, `403 PASSWORD_CHANGE_REQUIRED`, `403 NOT_AUTHOR` (responsable que no es el autor), `404 NOT_FOUND` (inexistente, `id` que no es un UUID, o ajeno para un miembro) y `409 INVALID_STATE`. | Quien apuntó el gasto, con sesión y sin contraseña temporal. |

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `expenses`: añade editar un gasto Pendiente propio, sus validaciones contadas desde el día de la edición, el orden de sus errores, borrar un gasto Pendiente propio, los permisos y el estado de las dos operaciones, y en la interfaz «Editar» y «Borrar» en el detalle, el formulario de edición y la confirmación del borrado. Los requisitos que ya existen no cambian: el detalle gana los botones en un requisito nuevo.
- `periods`: añade que el periodo contable se recalcula al editar un gasto, con la misma regla que al apuntarlo.

`accounts` y `platform` no cambian.

## Out of scope

- `409 PERIOD_CLOSED` al editar (RF-04) y el rechazo de editar o borrar en un periodo cerrado: llegan con el cierre, en `add-period-close` (#30), S-07. Hoy ningún mes se cierra.
- Aprobar, rechazar y revertir (S-04 y S-06). Que un responsable apruebe justo lo que ha visto y no una versión editada después se decide en `add-expense-decisions` (#25); este change deja actualizado `updatedAt` en cada edición.
- Historial de las ediciones de un gasto Pendiente: no-objetivo del PRD (D-16).
- Borrado lógico o papelera para recuperar un gasto borrado (D-34).
- Editar o borrar desde la lista, o varios gastos a la vez.
- Corregir un gasto Rechazado para que vuelva a Pendiente: se apunta uno nuevo (D-13).
- Direcciones propias para el formulario de edición (recargar la página vuelve al inicio, como en `add-my-expenses-list`).

## Impact

- **Código nuevo o cambiado:** `src/backend/` (`domain/expenses.ts`, dos servicios nuevos en `application`, `PrismaExpenseRepository`, `api/expenses.ts`, `api/errors.ts` (códigos `NOT_AUTHOR` e `INVALID_STATE`), `createApp` y `main.ts`) y `src/frontend/app/` (cliente de la API, `money.ts`, `ExpenseFormScreen`, `ExpenseDetailScreen`, `App` y estilos).
- **Base de datos:** sin cambios de esquema ni migraciones. `expenses.updatedAt` ya existe y la clave de `expense_events` ya borra en cascada (D-34).
- **Dependencias nuevas:** ninguna.
- **Documentación y fuentes de verdad:** `02-solution.md` (dos filas de la sección 4.1 y campo *Fecha*) y `03-slices.md` (S-03-G2 y campo *Fecha*; al archivar, la fila de S-03). La PR cierra #24 y #10, y su `VALIDATION.md` cubre el gate del slice (S-03-G1, S-03-G2 y S-03-G3).

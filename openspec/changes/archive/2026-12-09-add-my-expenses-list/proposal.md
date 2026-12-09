# Proposal

## Why

Avanza el slice **S-02: Apuntar un gasto y ver los míos** (issue #9) de [`03-slices.md`](../../../docs/initiatives/expense-tracker-mvp/03-slices.md). Su sub-issue es #23 y es el segundo y último change del slice, después de `add-expense-registration` (#22, archivado). Cubre RF-09 (quién lo apuntó y cuándo), RF-10, RF-12 (gasto ajeno como `404` para un miembro) y la parte de RF-24 de la lista propia, y cierra el gate del slice.

Hoy cada persona puede apuntar un gasto, pero en cuanto lo guarda lo pierde de vista: solo ve un aviso. No puede comprobar qué ha apuntado este mes, si ya apuntó el taxi del martes, en qué estado está cada gasto ni en qué periodo ha caído. Es justo lo que se quería dejar atrás con las hojas sueltas y los mensajes: sin una lista propia, la gente vuelve a preguntar «¿te llegó mi gasto?» y a apuntar dos veces lo mismo (D-05, D-21). Y antes de que lleguen las decisiones (S-04) tiene que existir el sitio donde cada uno verá su estado.

## What Changes

- **Lista de mis gastos de un periodo** (RF-10, D-21, D-41): cualquier persona con sesión, responsable o miembro, pide sus propios gastos de un periodo y recibe `200 { expenses: [...] }`, cada uno con la misma forma que la respuesta del alta (decidido por la persona). Sin paginación.
  - Puede filtrar por estado (`PENDING`, `APPROVED`, `REJECTED`).
  - `period` es obligatorio, salvo con `status=PENDING`: sin periodo, devuelve todos sus Pendientes de cualquier periodo, como ya dice el contrato. Sin `period` en otro caso, `400 VALIDATION_ERROR` con detalle `REQUIRED` (decidido por la persona).
  - Orden: de la fecha más reciente a la más antigua y, a igual fecha, del último apuntado al primero.
  - Solo `scope=mine` en este change (decidido por la persona). Un miembro con `scope=all` o `authorId` recibe `403 FORBIDDEN` (gate S-02-G2). Un responsable también recibe `403 FORBIDDEN` con `scope=all` o `authorId` hasta que `add-pending-review-list` (#26) abra su lista de todos los gastos.
  - Un `period` mal formado (`2026-13`), un `status` o un `scope` desconocidos responden `400 VALIDATION_ERROR` con detalle `INVALID` en ese campo (decidido por la persona).
- **Detalle de un gasto con su historial** (RF-09, RF-12, D-16, D-21, D-33, D-37): `GET /api/v1/expenses/{id}` devuelve el gasto con la forma del alta y `history: [{ type, actor: { id, name }, at, reason }]` en orden cronológico, con `reason` `null` si no hay motivo (decidido por la persona). Hoy el historial solo tiene el evento `CREATED`; S-04 y S-06 añadirán los demás.
  - Quien apuntó el gasto lo ve; un responsable ve el de cualquier persona (D-21).
  - Un miembro que pide un gasto ajeno recibe `404 NOT_FOUND`, igual que si no existiera (D-37, gate S-02-G2). Un `id` que no es un UUID también responde `404` (decidido por la persona).
- **Pantalla «Mis gastos»** (RF-10, RF-24, decidido por la persona):
  - El inicio gana el botón «Mis gastos», que abre la lista del mes en curso del navegador.
  - Se cambia de mes con «Mes anterior» y «Mes siguiente» (no se pasa del mes en curso) y se filtra por estado.
  - Cada gasto muestra fecha, concepto, categoría, importe y estado; si no hay gastos, lo dice.
  - Ofrece también «Apuntar gasto», y «Cancelar» en el formulario vuelve a la pantalla desde la que se abrió.
  - Tras apuntar un gasto, la interfaz va a la lista del periodo del gasto con el aviso que ya existe, en lugar de volver al inicio (cumple lo que anunciaba `add-expense-registration`).
- **Detalle en la interfaz** (RF-09): tocar un gasto abre su detalle con todos sus datos, «Apuntado por … el …» y el historial; «Volver a la lista» conserva el mes y el filtro.
- Se usan igual en un móvil de 360 px y en el escritorio.
- **Documentos de la iniciativa** (se aprueban con esta propuesta), en `02-solution.md`, sección 4.1, y su campo *Fecha*:
  - Fila de `GET /api/v1/expenses`: la respuesta `200 { expenses: [...] }` con la forma del gasto del alta y su orden; `period` obligatorio salvo con `status=PENDING`; añade `400 VALIDATION_ERROR` (`REQUIRED` en `period`; `INVALID` en `period`, `status` o `scope`) a los errores. El `403` temporal de un responsable con `scope=all` no se escribe en `02-solution.md`: el contrato final no cambia y #26 lo cumple.
  - Fila de `GET /api/v1/expenses/{id}`: la forma del detalle con `history`, que un responsable ve el de cualquier persona y que el `404` incluye un `id` que no es un UUID.
  - Al archivar, se actualiza la fila de S-02 en la tabla de progreso de `03-slices.md` (slice cerrado). `01-prd.md` no cambia.

### Endpoints `/api/v1`

| Método | Ruta | Cambio | Quién puede llamarla |
|---|---|---|---|
| GET | `/api/v1/expenses?period=&status=&scope=mine` | Nuevo, solo `scope=mine` (por defecto). Responde `200 { expenses: [...] }` con los gastos propios del periodo, filtrados por estado si se pide, de la fecha más reciente a la más antigua. Sin `period` y con `status=PENDING`, todos los Pendientes propios. Errores: `400 VALIDATION_ERROR` (`REQUIRED` en `period`; `INVALID` en `period`, `status` o `scope`), `401 UNAUTHENTICATED`, `403 PASSWORD_CHANGE_REQUIRED` y `403 FORBIDDEN` con `scope=all` o `authorId`. | Cualquier persona con sesión y sin contraseña temporal; solo ve sus gastos. `scope=all` y `authorId` (solo responsables) llegan en #26. |
| GET | `/api/v1/expenses/{id}` | Nuevo. Responde `200` con el gasto y su `history`. Errores: `404 NOT_FOUND` (inexistente, `id` que no es un UUID, o ajeno para un miembro), `401 UNAUTHENTICATED` y `403 PASSWORD_CHANGE_REQUIRED`. | Quien apuntó el gasto y cualquier responsable. |

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `expenses`: añade la lista de mis gastos de un periodo, su validación y permisos, el detalle con su historial y sus permisos, y las pantallas «Mis gastos» y de detalle. Modifica «Formulario para apuntar un gasto» (se abre también desde «Mis gastos» y «Cancelar» vuelve a la pantalla de origen) y «Respuesta de la API en el formulario» (tras el `201` va a la lista del periodo del gasto con el aviso).

`accounts` no cambia: su «Pantalla de inicio y salida» sigue igual y el botón «Mis gastos» se describe en `expenses`, como «Apuntar gasto». `periods` tampoco: no cambia la asignación.

## Out of scope

- La lista de todos los gastos para responsables (`scope=all`, `authorId`), su filtro por persona y el contador de Pendientes ajenos (RF-11): van en `add-pending-review-list` (#26), en S-04.
- Editar o borrar un gasto Pendiente (RF-04, RF-05): `add-pending-expense-correction` (#24), en S-03.
- Aprobar, rechazar y revertir, y sus eventos en el historial: S-04 y S-06. La interfaz ya sabe mostrar esos eventos, pero aquí solo existe `CREATED`.
- Los totales de mis gastos por periodo (RF-17): `add-period-totals` (#32), en S-09.
- Paginación (D-41) y búsqueda por texto en la lista.
- Que la interfaz sepa qué meses existen (el mes de inicio, los meses cerrados): «Mes anterior» no tiene tope y un mes sin gastos muestra la lista vacía.
- Direcciones propias para la lista y el detalle (recargar la página vuelve al inicio): se mantiene la máquina de estados de la interfaz, sin router (ver `design.md`).

## Impact

- **Código nuevo o cambiado:** `src/backend/` (`domain/expenses.ts`, dos servicios nuevos en `application`, `PrismaExpenseRepository`, `api/expenses.ts`, `createApp` y `main.ts`) y `src/frontend/app/` (cliente de la API, dos pantallas nuevas, `dates.ts`, `statuses.ts` nuevo, `HomeScreen`, `App` y estilos; `ExpenseFormScreen` no cambia).
- **Base de datos:** sin cambios de esquema ni migraciones; los índices de `add_expenses` (`authorId, period` y `expenseId, at`) ya sirven a las consultas.
- **Dependencias nuevas:** ninguna.
- **Documentación y fuentes de verdad:** `02-solution.md` (dos filas de la sección 4.1 y campo *Fecha*) y, al archivar, la fila de S-02 en `03-slices.md`. La PR cierra #23 y #9, y su `VALIDATION.md` cubre el gate del slice (S-02-G2 aquí; S-02-G1 y S-02-G3 citando `add-expense-registration`).

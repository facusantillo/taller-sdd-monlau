# Design

## Context

El motivo está en `proposal.md` (*Why*) y el comportamiento, en `specs/expenses/spec.md` y `specs/periods/spec.md`. Aquí se explica cómo se construye.

Lo que dejan `add-expense-registration` y `add-my-expenses-list` y da forma a este diseño (rutas relativas a `src/backend/` salvo que se diga otra cosa):

- **Reglas del gasto (D-71, D-72):** `domain/expenses.ts` tiene `checkExpenseData(data, today)`, que comprueba todas las reglas de los cuatro campos a la vez y recorta el concepto, y `canSeeExpense` (D-76). `domain/periods.ts` tiene `assignPeriod(date, state)` y el puerto `PeriodRepository`.
- **Puerto `ExpenseRepository` (D-73, D-76):** `create`, `list` y `findDetail`. La tabla `expenses` ya tiene `updatedAt`, que hoy solo escribe `create`, y la clave de `expense_events` hacia `expenses` es `ON DELETE CASCADE` desde la migración `add_expenses` (D-34).
- **Servicios (D-74, D-78):** `createRegisterExpense({ expenses, periods, clock, timeZone })` y `createGetExpense({ expenses })`, que devuelven resultados con `kind`.
- **API (D-71, D-77, D-79, D-80):** `api/expenses.ts` tiene `expenseBody` (forma del cuerpo con Zod), `SHAPE_MESSAGES`, `RULE_MESSAGES`, `toFieldError`, `toExpenseResponse`, la comprobación `expenseId = z.uuid()`, `viewerOf` y `sendExpenseNotFound`. `api/errors.ts` tiene la unión `ErrorCode`, que cada change amplía.
- **Tests:** `InMemoryStore` con `addExpense` y `addEvent` (para preparar gastos Aprobados o Rechazados con su evento), `InMemoryExpenseRepository`, `FixedClock`, `testApp` con servicios inalcanzables y `authHarness`.
- **Interfaz (D-75, D-81):** `App` elige la pantalla con una máquina de estados y guarda el `place` (mes y filtro) de la lista; `ExpenseFormScreen` hace el alta con `react-hook-form` y Zod; `ExpenseDetailScreen` carga el detalle con `AbortController` y «Reintentar»; `money.ts` es el único sitio que convierte entre euros y céntimos (RK-10).

Decisiones de `02-solution.md` que aplica este change: D-11, D-13, D-16, D-21, D-29, D-34, D-36, D-37, más las reglas 6.5 (reloj inyectado), 6.6 (permisos en cada endpoint) y 6.7 (contrato), G-04, G-05, G-06 y G-07. Las decisiones propias continúan la numeración a partir de D-82.

## Goals / Non-Goals

**Goals:**

- Que la regla de quién puede corregir un gasto y en qué estado viva en `domain`, en una sola función que usen editar y borrar.
- Que la comprobación de estado y la escritura sean una sola operación atómica en la base de datos (D-36), de forma que S-04 pueda escribir sus transiciones con el mismo patrón.
- Que el alta y la edición compartan validación de forma, reglas, mensajes y forma de la respuesta: ningún texto ni esquema duplicado.
- Que el formulario de edición sea el del alta, no una segunda pantalla.

**Non-Goals:**

- Cambios de esquema o índices.
- El control de periodo cerrado en la escritura: llega con S-07, que añadirá la condición a la misma escritura condicional.
- Control de versión entre ediciones simultáneas (decidido por la persona: gana la última).

## Decisions

### D-82: La regla de corrección en el dominio

`domain/expenses.ts` gana:

```ts
export type CorrectionCheck = "allowed" | "not-found" | "not-author" | "not-pending";

/**
 * D-13, D-37: who may edit or delete an expense, and in which state. Someone
 * who may not see it gets not-found (its existence is never revealed); a
 * manager who sees it but did not record it gets not-author.
 */
export function checkCorrection(expense: Pick<Expense, "author" | "status">, actor: { id: string; role: Role }): CorrectionCheck;
```

- El orden dentro de la función es el de la spec: `canSeeExpense` falso → `not-found`; no es el autor → `not-author`; no está `PENDING` → `not-pending`.
- **Motivo:** editar y borrar comparten la regla entera, y es de negocio (D-13, D-21, D-37), no de HTTP. Se prueba en dominio con todas las combinaciones sin levantar nada.
- **Alternativas descartadas:**
  - Repetir las comprobaciones en cada servicio: dos copias de una regla que la persona ha tenido que resolver (404 frente a 403).
  - Un `canEditExpense` booleano: no distingue los tres motivos, y la API necesita los tres códigos.
- **Riesgos:** ninguno nuevo.

### D-83: Escrituras condicionales en el puerto `ExpenseRepository`

El puerto gana dos métodos; la lectura previa reutiliza `findDetail`:

```ts
export type ConditionalWrite<T> = { kind: "done"; value: T } | { kind: "gone" } | { kind: "not-pending" };

export interface ExpenseChange extends ExpenseData {
  period: YearMonth;
  updatedAt: Date;
}

export interface ExpenseRepository {
  // … create, list, findDetail
  /** Replaces the data and period of the expense only if it is still PENDING, in one atomic write (D-36). */
  update(id: string, change: ExpenseChange): Promise<ConditionalWrite<Expense>>;
  /** Deletes the expense and its history only if it is still PENDING, in one atomic write (D-34, D-36). */
  delete(id: string): Promise<ConditionalWrite<void>>;
}
```

- **Prisma:** `update` hace `expense.updateMany({ where: { id, status: "PENDING" }, data })` dentro de `$transaction`; si cambia una fila, lee el gasto con su autor y devuelve `done`; si no, mira si el gasto existe para devolver `not-pending` o `gone`. `delete` hace igual con `expense.deleteMany({ where: { id, status: "PENDING" } })`; los eventos se borran por la clave en cascada. `createdAt`, `authorId` y `status` no se tocan.
- **Por qué es atómico:** en PostgreSQL, un `UPDATE … WHERE status = 'PENDING'` bloquea la fila y, si otra transacción la cambió antes, vuelve a evaluar la condición con el valor ya confirmado. Así, una edición o un borrado que llega después de que el gasto deje de estar Pendiente cambia cero filas y responde `409`, nunca escribe (D-36). Es el patrón que S-04 usará para aprobar y rechazar.
- **En memoria:** `InMemoryExpenseRepository` gana los dos métodos con la misma condición; `delete` quita también los eventos de `store.expenseEvents`.
- **Motivo:** la comprobación de `findDetail` en el servicio decide el error correcto (`404`, `403`, `409`) en el caso normal; la condición de la escritura cubre la carrera entre esa lectura y la escritura, que es lo que pide D-36.
- **Alternativas descartadas:**
  - Un `find` ligero sin historial para la lectura previa: un método más en el puerto para ahorrar una consulta de unos pocos eventos por gasto; se reutiliza `findDetail`.
  - Transacción interactiva con `SELECT … FOR UPDATE` y escritura después: dos consultas más y SQL a mano para lograr lo que la condición en el `WHERE` ya garantiza.
  - Control de versión con `updatedAt`: descartado por la persona para este change; S-04 puede usar `updatedAt`, que `update` deja escrito con el reloj inyectado.
- **Riesgos:** dos ediciones simultáneas del autor se aplican las dos y queda la última (aceptado por la persona).

### D-84: Servicios `updateExpense` y `deleteExpense`

| Servicio | Entrada | Resultado |
|---|---|---|
| `application/update-expense.ts`: `createUpdateExpense({ expenses, periods, clock, timeZone })` | `{ actor: { id, role }, id, data: ExpenseInput }` | `ok` (con el gasto) \| `invalid` (con las violaciones) \| `not-found` \| `not-author` \| `invalid-state` |
| `application/delete-expense.ts`: `createDeleteExpense({ expenses })` | `{ actor: { id, role }, id }` | `ok` \| `not-found` \| `not-author` \| `invalid-state` |

```mermaid
sequenceDiagram
    participant UI as frontend (ExpenseFormScreen)
    participant API as api (expenses.ts)
    participant APP as application (updateExpense)
    participant DOM as domain
    participant REP as ExpenseRepository

    UI->>API: PUT /api/v1/expenses/{id}
    API->>API: requireSession: 401 / 403 PASSWORD_CHANGE_REQUIRED
    API->>API: id no es UUID: 404
    API->>API: forma del cuerpo (expenseBody): 400 REQUIRED / INVALID
    API->>APP: updateExpense({ actor, id, data })
    APP->>REP: findDetail(id)
    APP->>DOM: checkCorrection(gasto, actor)
    alt not-found / not-author / not-pending
        API-->>UI: 404 / 403 NOT_AUTHOR / 409 INVALID_STATE
    end
    APP->>DOM: checkExpenseData(data, hoy en la zona de la instalación)
    alt violaciones
        API-->>UI: 400 VALIDATION_ERROR
    end
    APP->>DOM: assignPeriod(fecha, periods.state())
    APP->>REP: update(id, { ...datos, period, updatedAt: ahora })
    alt gone / not-pending (otra escritura llegó antes)
        API-->>UI: 404 / 409 INVALID_STATE
    else done
        API-->>UI: 200 toExpenseResponse(gasto)
    end
```

- **`updateExpense`:** el orden del diagrama es el de la spec. «Hoy» sale de `localDateOf(clock.now(), timeZone)`, como en el alta (D-29); el mismo instante es el `updatedAt`. `gone` se traduce a `not-found` y `not-pending` a `invalid-state`.
- **`deleteExpense`:** `findDetail` → `checkCorrection` → `expenses.delete(id)`, con la misma traducción.
- **Motivo:** el patrón de `registerExpense` (D-74): el servicio recibe sus puertos y el reloj, y la API solo traduce resultados.
- **Alternativas descartadas:**
  - Un único servicio `correctExpense` con una operación: mezcla dos entradas y dos resultados distintos.
  - Validar las reglas antes de mirar el gasto: descartado por la persona (orden de errores).
- **Riesgos:** ninguno nuevo.

### D-85: Endpoints `PUT` y `DELETE /api/v1/expenses/{id}`

- **`PUT /expenses/:id`:** `requireSession` → `expenseId` (si no es UUID, `sendExpenseNotFound`) → `parseBody(expenseBody, req.body, SHAPE_MESSAGES)` → `updateExpense`. Responde `200` con `toExpenseResponse`; `invalid` con `toFieldError`, como el alta.
- **`DELETE /expenses/:id`:** `requireSession` → `expenseId` → `deleteExpense` → `204` sin cuerpo (`res.status(204).end()`).
- **Códigos y mensajes:** `ErrorCode` gana `NOT_AUTHOR` e `INVALID_STATE`.

| Resultado | Respuesta | Mensaje |
|---|---|---|
| `not-found` | `404 NOT_FOUND` | «El gasto no existe.» (el mismo cuerpo que el detalle) |
| `not-author` al editar / al borrar | `403 NOT_AUTHOR` | «Solo quien apuntó el gasto puede editarlo.» / «Solo quien apuntó el gasto puede borrarlo.» |
| `invalid-state` al editar / al borrar | `409 INVALID_STATE` | «Solo se puede editar un gasto Pendiente.» / «Solo se puede borrar un gasto Pendiente.» |

- **Cableado:** `AppDependencies` y `ExpensesRouterDependencies` reciben `updateExpense` y `deleteExpense`; `main.ts` los crea con el mismo `PrismaExpenseRepository`, `PrismaPeriodRepository`, reloj y zona que el alta; `testApp` gana `unreachableUpdateExpense` y `unreachableDeleteExpense`.
- **Motivo:** una sola forma de validar el cuerpo (D-71) y una sola forma de la respuesta (D-74): el alta y la edición comparten `expenseBody`, los mensajes y `toExpenseResponse`.
- **Alternativas descartadas:** un esquema propio para el `PUT`: duplicaría `expenseBody` sin diferencia, porque la persona eligió un reemplazo completo.
- **Riesgos:** ninguno nuevo; los permisos se prueban en el endpoint (G-04).

### D-86: Cliente de la API y conversión del importe al formulario

| Pieza en `src/frontend/app/` | Qué hace |
|---|---|
| `api/client.ts` | `updateExpense(id, data)` → `ok` (con el gasto), `invalid` (con los errores por campo), `invalid-state`, `not-found`, `unauthenticated` o `unavailable`. `deleteExpense(id)` → `ok`, `invalid-state`, `not-found`, `unauthenticated` o `unavailable`. Un `403` es `unavailable`, como en D-69: la interfaz solo ofrece las dos acciones al autor |
| `money.ts` | `eurosText(1250)` → «12,50»: el importe como se escribe en el formulario, sin « €»; `formatEuros` lo reutiliza. Sigue siendo el único sitio que convierte (RK-10) |

- **Motivo:** el patrón de resultados con tipo de D-64 y D-69; la conversión inversa vive donde vive la directa.
- **Alternativas descartadas:** quitar « €» de `formatEuros` en el formulario: una segunda conversión escondida en una pantalla.
- **Riesgos:** que `eurosText` y `parseEuros` no sean inversas; un test lo comprueba con los importes de la spec.

### D-87: El formulario del alta en modo edición

`ExpenseFormScreen` recibe un modo:

```ts
type FormMode =
  | { kind: "new"; onRegistered: (expense: Expense) => void }
  | { kind: "edit"; expense: Expense; onSaved: (expense: Expense) => void; onStale: (reason: "invalid-state" | "not-found") => void };
```

- **En edición:** título «Editar gasto», botón «Guardar cambios», valores iniciales del gasto (el importe con `eurosText`) y envío con `updateExpense`. El esquema del formulario, los mensajes y `API_ERRORS` son los mismos. Con `unavailable`, el mensaje es «No se han podido guardar los cambios. Inténtalo de nuevo.»
- **Fecha:** el `max` sigue siendo hoy en el navegador; la API decide si la fecha es demasiado antigua contada desde el día de la edición (D-11, D-75).
- **Motivo:** RF-24 y la persona piden el mismo formulario; un modo evita duplicar el esquema, los mensajes y la traducción de errores.
- **Alternativas descartadas:** una pantalla `EditExpenseScreen` nueva: segunda copia del formulario, contra la regla de no duplicar patrones.
- **Riesgos:** los tests actuales del alta deben seguir pasando sin cambios en lo que comprueban; solo cambia cómo se pasa `onRegistered`.

### D-88: Detalle con acciones y navegación

`App` cambia el estado del detalle y añade el de la edición:

```ts
type Message = { tone: "success" | "alert"; text: string };

| { screen: "expense-detail"; profile: Profile; id: string; place: ListPlace; message?: Message }
| { screen: "edit-expense"; profile: Profile; expense: ExpenseDetail; place: ListPlace }
```

```mermaid
stateDiagram-v2
    myExpenses --> expenseDetail: tocar un gasto
    expenseDetail --> editExpense: Editar (Pendiente y propio)
    editExpense --> expenseDetail: Cancelar
    editExpense --> expenseDetail: 200 (aviso «Cambios guardados.»)
    editExpense --> expenseDetail: 409 (aviso de estado) / 404 (no disponible)
    expenseDetail --> expenseDetail: Borrar → confirmar → 409 (recarga y aviso)
    expenseDetail --> myExpenses: Borrar → Sí, borrar → 204 (mismo mes y filtro, aviso)
    expenseDetail --> myExpenses: Volver a la lista
    editExpense --> login: 401
    expenseDetail --> login: 401
```

- **`Message`** se define y se exporta en `ExpenseDetailScreen.tsx`, la pantalla que lo pinta, y `App` lo importa de ahí, como `ListPlace` de `MyExpensesScreen` (anotado tras el verify).
- **`ExpenseDetailScreen`** recibe además `viewerId`, `message`, `onEdit(expense)` y `onDeleted(expense)`. Muestra «Editar» y «Borrar» si `expense.status === "PENDING"` y `expense.author.id === viewerId`. La confirmación es estado local (`confirming`, `deleting`): «Sí, borrar» se desactiva mientras espera. Con `409`, vuelve a pedir el detalle (el mismo `attempt` de «Reintentar») y muestra el aviso de estado; con `404`, el estado «no disponible» que ya existe; con `unavailable`, «No se ha podido borrar el gasto. Inténtalo de nuevo.» en el detalle.
- **Avisos:** `App` construye «Cambios guardados.» y, si el periodo cambió, «Cambios guardados. Ahora cuenta en el periodo noviembre de 2026.» comparando el periodo del gasto antes y después; y «Gasto borrado: 12,50 € en Dietas.» con `formatEuros` y `categoryLabel`, como `expenseRecordedNotice`. Los avisos de estado («Este gasto ya no está Pendiente: no se puede editar.» o «… borrar.») van con el tono `alert` (`role="alert"`); los demás, con `notice--success` (`role="status"`).
- **Al volver al detalle** tras guardar, el detalle se pide de nuevo: es el mismo componente montado otra vez, que carga al montar.
- **Motivo:** el menor cambio sobre D-81: la edición conserva el `place` para que «Volver a la lista» siga llevando al mes y filtro de origen.
- **Alternativas descartadas:**
  - Pasar el gasto ya editado al detalle sin pedirlo de nuevo: el detalle mostraría un historial que no ha vuelto a leer, y la spec pide recargarlo.
  - Confirmación con `window.confirm`: descartada por la persona.
- **Riesgos:** recargar la página en el formulario de edición vuelve al inicio (anotado en la propuesta).

### Puntos de test

| Comportamiento (spec) | Punto de test | Cómo se observa |
|---|---|---|
| Quién corrige y en qué estado (D-13, D-37) | Dominio: `checkCorrection` | Autora miembro con Pendiente: `allowed`; autor responsable: `allowed`; otro miembro: `not-found`; otro responsable: `not-author`; autora con Aprobado y con Rechazado: `not-pending`; otro miembro con Aprobado: `not-found` (el orden) |
| Periodo recalculado (periods) | Dominio: `assignPeriod` ya probado; aplicación: `createUpdateExpense` | Los cuatro escenarios de «Recalcular el periodo contable al editar», con mes de inicio `2026-11` y `2026-12` |
| Edición y orden de sus errores | Aplicación: `createUpdateExpense` con repositorios en memoria y `FixedClock` | `ok` con los datos nuevos, el mismo `createdAt`, `updatedAt` = ahora y el historial sin eventos nuevos; `invalid` con las reglas contadas desde el día de la edición (`DATE_TOO_OLD` con la fecha que valía al apuntar, 90 días justos, mañana); `not-found`, `not-author`, `invalid-state`; con `invalid-state` y datos inválidos, gana `invalid-state` |
| Carreras (D-36, G-07) | Aplicación: `createUpdateExpense` y `createDeleteExpense` con un repositorio en memoria cuyo `update`/`delete` encuentra el gasto ya Aprobado o ya borrado | `invalid-state` y `not-found` sin escribir nada; el estado guardado sigue coincidiendo con el último evento |
| Borrado | Aplicación: `createDeleteExpense` | `ok` y el gasto y sus eventos desaparecen del almacén; los mismos tres errores |
| Edición, borrado, validación y permisos por HTTP | Endpoint: supertest sobre `createApp` con los servicios reales, repositorios en memoria y `FixedClock` | Todos los escenarios de API de la spec, con la forma completa del gasto; cada `400` con `field`, `code` y mensaje; `401`, `403 PASSWORD_CHANGE_REQUIRED`, `403 NOT_AUTHOR`, `404` con el mismo cuerpo para ajeno, inexistente y `abc`, `409 INVALID_STATE`; `204` sin cuerpo; tras borrar, la lista y el detalle (S-03-G2, S-03-G3) |
| Persistencia | Integración: `PrismaExpenseRepository` en su esquema (D-63) | `update` cambia datos, periodo y `updatedAt` y conserva `createdAt`, autor, estado y eventos; los días `2026-11-30` y `2027-01-01` vuelven iguales como texto; `update` y `delete` sobre un gasto con estado `APPROVED` dan `not-pending` sin cambiar nada; sobre un UUID inexistente, `gone`; `delete` borra los eventos; dos `delete` simultáneos con `Promise.all`: uno `done` y otro `gone`; un `update` y un `delete` simultáneos: nunca queda un gasto editado después de borrado |
| Conversión del importe | Unidad: `money.ts` | `eurosText` de `1250`, `10`, `1999`, `123456` y `100`; `parseEuros(eurosText(x))` devuelve `x` |
| Cliente de la API | `app/api/client.ts` con `fetch` simulado | `PUT` y `DELETE` a `/api/v1/expenses/{id}` con el cuerpo de la spec; cada resultado según el código (`200`/`204`, `400`, `409`, `404`, `401`, `403`, `5xx`, `fetch` rechazado) |
| Formulario de edición | Componentes con Testing Library y `fetch` simulado | Abrir con los datos, guardar en un paso con el botón desactivado, cancelar sin llamar, datos no válidos, cada respuesta de la API; los tests del alta siguen pasando sin cambiar lo que comprueban |
| Detalle con acciones | Componentes: `ExpenseDetailScreen` | Botones solo con Pendiente propio; confirmación, conservar, confirmar con un único `DELETE`, y cada error del borrado |
| Navegación y avisos | Componentes: `App` | Detalle → edición → detalle con los dos avisos; `409` y `404` al guardar; borrar → lista con mes, filtro y aviso; `401` al acceso |
| Móvil y escritorio | `[MANUAL]` | A 360 px y en escritorio, sin desplazamiento horizontal, en el detalle con los botones, la confirmación y el formulario de edición |

**Permisos (regla 6.6 y G-04).** Las dos rutas exigen sesión (`401`) y bloquean la contraseña temporal (`403 PASSWORD_CHANGE_REQUIRED`) con `requireSession`. El autor se prueba en las dos con un miembro ajeno (`404`), un responsable ajeno (`403 NOT_AUTHOR`) y un responsable sobre su propio gasto (`200`/`204`).

**Determinismo.** Ningún test lee el reloj real ni sale a la red: el backend usa `FixedClock` y la zona `Europe/Madrid`; la interfaz, `fetch` simulado y la zona fijada por `test/setup-timezone.ts`. Los gastos Aprobados y Rechazados de los tests se preparan con `store.addExpense` y `store.addEvent`, con el evento que corresponde a su estado (G-07), porque hasta S-04 no hay forma de decidir por la API.

### Esquema de datos y dependencias

- **Prisma:** sin cambios en `schema.prisma` ni migraciones nuevas.
- **Dependencias:** ninguna nueva, ni en el backend ni en el frontend.
- **Comandos de producto:** ninguno nuevo.

## Risks / Trade-offs

- [Un gasto Pendiente cuya fecha ya tiene más de 90 días no se puede guardar sin cambiar la fecha] → Es lo que fija D-11 (validaciones contadas desde el día de la edición); la interfaz explica el motivo junto a la fecha y siempre se puede borrar.
- [Dos ediciones simultáneas del autor: la primera se pierde sin aviso] → Aceptado por la persona; solo le puede pasar al propio autor y no cambia el estado.
- [Un responsable podría aprobar en S-04 un gasto editado después de abrirlo] → Fuera de alcance; `updatedAt` queda escrito en cada edición para que `add-expense-decisions` decida si lo usa.
- [S-07 tendrá que comprobar también el periodo en la escritura] → La escritura condicional de D-83 es el sitio: añadirá la condición sobre el periodo cerrado sin cambiar el puerto.
- [Borrar es irreversible y no deja rastro] → D-34 lo acepta; la confirmación en la página evita el toque accidental.
- [Hoy `409 INVALID_STATE` no se puede provocar desde la interfaz: no hay decisiones hasta S-04] → Se prueba en el endpoint y con `fetch` simulado en la interfaz; la prueba manual lo deja anotado.

## Migration Plan

No hay migración ni cambio de datos. Se despliega con la PR; la vuelta atrás es revertirla.

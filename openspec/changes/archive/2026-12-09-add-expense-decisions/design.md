# Design

## Context

El motivo está en `proposal.md` (*Why*) y el comportamiento, en `specs/approvals/spec.md` y `specs/expenses/spec.md`. Aquí se explica cómo se construye.

Lo que dejan los changes anteriores y da forma a este diseño (rutas relativas a `src/backend/` salvo que se diga otra cosa):

- **Dominio (D-71, D-76, D-82, D-83):** `domain/expenses.ts` tiene `checkExpenseData`, `canSeeExpense`, `checkCorrection`, el tipo `ConditionalWrite<T>` (`done` \| `gone` \| `not-pending`) y el puerto `ExpenseRepository` con `create`, `list`, `findDetail`, `update` y `delete`. `ExpenseEventType` ya incluye `APPROVED` y `REJECTED`.
- **Escrituras condicionales (D-83):** `PrismaExpenseRepository.update` y `delete` usan `updateMany`/`deleteMany` con `status: "PENDING"` dentro de `$transaction`, y `missedWrite` distingue `gone` de `not-pending`. D-83 lo dejó como el patrón para las transiciones de S-04.
- **Esquema:** `expenses.updatedAt` es `Timestamptz(3)` (milisegundos) y lo escriben el alta y la edición con el reloj inyectado. `expense_events.reason` es `VARCHAR(500)`. Las tablas ya tienen todo lo que hace falta.
- **API (D-65, D-79, D-80, D-85):** `requireSession` bloquea sin sesión y con contraseña temporal; `api/expenses.ts` tiene `expenseId = z.uuid()`, `viewerOf`, `sendExpenseNotFound` y `toExpenseDetailResponse`; `parseBody` da `REQUIRED` o `INVALID` por campo, en el orden de sus mensajes; `ErrorCode` y el `code` de `FieldError` son uniones que cada change amplía.
- **Tests:** `InMemoryStore` (los gastos guardados ya tienen `updatedAt`), `InMemoryExpenseRepository`, `FixedClock`, `testApp` con servicios inalcanzables y `authHarness`.
- **Interfaz (D-81, D-86, D-88):** `ExpenseDetailScreen` carga el detalle con `AbortController`, vuelve a pedirlo con `attempt` y muestra avisos con `Message`; recibe `viewerId` y ofrece «Editar» y «Borrar» al autor. Los formularios usan `react-hook-form` con el resolver de Zod.

Decisiones de `02-solution.md` que aplica este change: D-12, D-16, D-20, D-21, D-33, D-36, D-37, más las reglas 6.5 (reloj inyectado), 6.6 (permisos en cada endpoint) y 6.7 (contrato), G-04, G-06 (parcial: ver la prueba manual) y G-07. Las decisiones propias continúan la numeración a partir de D-89.

## Goals / Non-Goals

**Goals:**

- Que la regla de quién decide, sobre qué estado y sobre qué versión viva en `domain`, en una sola función para aprobar y rechazar.
- Que el cambio de estado y su evento se escriban en la misma transacción, con la comprobación de estado y versión en la propia escritura (D-33, D-36). Así el estado guardado siempre coincide con el último evento.
- Que la comprobación de rol de responsable sea una pieza reutilizable, porque la necesitan las rutas de S-05, S-07, S-08 y S-09.
- Que aprobar y rechazar compartan servicio, escritura, mensajes y forma de la respuesta.

**Non-Goals:**

- Cambios de esquema o índices.
- La comprobación de periodo cerrado en la escritura: llega con S-07, que añadirá la condición a la misma escritura condicional.
- La reversión (S-06), aunque la escritura de D-91 está pensada para que la reutilice.

## Decisions

### D-89: La regla de decisión y el motivo en el dominio

`domain/expenses.ts` gana:

```ts
export const REASON_MAX_LENGTH = 500;

export type DecisionCheck = "allowed" | "forbidden" | "own-expense" | "not-pending" | "changed";

/**
 * D-12, D-20, D-36: who may approve or reject an expense, in which state and
 * on which version. Only a manager decides, never on their own expense, only
 * on a PENDING one, and only on the version they reviewed (seenUpdatedAt).
 */
export function checkDecision(
  expense: Pick<ExpenseDetail, "author" | "status" | "updatedAt">,
  actor: { id: string; role: Role },
  seenUpdatedAt: Date,
): DecisionCheck;

export type ReasonCheck = { ok: true; value: string } | { ok: false; code: "REQUIRED" | "REASON_LENGTH" };

/** RF-07: the reason, trimmed, from 1 to 500 characters (same pattern as the concept, D-71). */
export function checkReason(reason: string): ReasonCheck;
```

- El orden dentro de `checkDecision` es el de la spec: no es responsable → `forbidden`; es el autor → `own-expense`; no está `PENDING` → `not-pending`; `updatedAt` distinto de `seenUpdatedAt` (comparando milisegundos) → `changed`.
- `ExpenseDetail` gana `updatedAt: Date`; `Expense` no cambia, porque la lista, el alta y la edición no lo devuelven.
- `forbidden` no se alcanza por HTTP, porque D-90 corta antes. Está en la función para que la regla de negocio esté entera en un sitio y se pruebe sin levantar nada.
- **Motivo:** aprobar y rechazar comparten la regla entera, y es de negocio (D-12, D-20, D-36), no de HTTP.
- **Alternativas descartadas:**
  - Reutilizar `checkCorrection`: es la regla contraria (allí solo el autor; aquí nunca el autor).
  - Comparar la versión solo en la escritura: el caso normal (el autor editó hace un rato) daría la misma respuesta, pero la regla quedaría escondida en la infraestructura y sin test de dominio.
- **Riesgos:** un cliente que redondee `updatedAt` a segundos recibiría siempre `409 EXPENSE_CHANGED`. La interfaz reenvía el texto tal como lo recibe, y la API siempre lo da con milisegundos (`toISOString`).

### D-90: Middleware `requireManager`

`api/require-manager.ts` exporta `requireManager: RequestHandler`. Se monta después de `requireSession`, lee el rol de `currentSession(res)` y, si no es `MANAGER`, responde `403 FORBIDDEN` con «Esta operación es solo para responsables.».

- **Motivo:** el orden decidido por la persona pone el rol antes del `id` y del cuerpo. Un middleware lo cumple sin que cada ruta repita la comprobación, y todas las rutas «solo responsables» de la sección 4.1 lo reutilizarán.
- **Alternativas descartadas:**
  - Que el servicio devuelva `forbidden`, como `listExpenses`: obligaría a llamarlo antes de validar el `id` y el cuerpo, o rompería el orden de los errores.
  - Comprobarlo dentro de cada handler: una copia por ruta.
- **Riesgos:** dos sitios saben que solo decide un responsable (el middleware y `checkDecision`). El middleware decide la respuesta HTTP y `checkDecision` deja la regla completa en el dominio; los dos se prueban.

### D-91: La escritura condicional `decide` en el puerto `ExpenseRepository`

```ts
export interface ExpenseDecision {
  type: "APPROVED" | "REJECTED";
  actorId: string;
  /** The instant of the decision: the event's at and the expense's new updatedAt. */
  at: Date;
  reason: string | null;
  /** The version the manager reviewed (D-36). */
  seenUpdatedAt: Date;
}

export type DecisionWrite = ConditionalWrite<ExpenseDetail> | { kind: "changed" };

export interface ExpenseRepository {
  // … create, list, findDetail, update, delete
  /**
   * In one transaction, only if the expense is still PENDING and its updatedAt
   * is still seenUpdatedAt: sets its status and updatedAt and adds the event
   * (D-33, D-36). Returns the expense with its history.
   */
  decide(id: string, decision: ExpenseDecision): Promise<DecisionWrite>;
}
```

- **Prisma:** en una `$transaction` interactiva:
  1. `expense.updateMany({ where: { id, status: "PENDING", updatedAt: seenUpdatedAt }, data: { status: type, updatedAt: at } })`.
  2. Si no cambia ninguna fila, `missedDecision` lee el gasto: si no existe, `gone`; si no está `PENDING`, `not-pending`; si no, `changed`.
  3. Si cambia una fila, `expenseEvent.create({ expenseId: id, type, actorId, at, reason })` y lee el detalle con la misma consulta que `findDetail`, dentro de la transacción.
- **Por qué es atómico:** como en D-83, PostgreSQL bloquea la fila en el `UPDATE … WHERE status = 'PENDING' AND "updatedAt" = $seen` y, si otra transacción la cambió antes, vuelve a evaluar la condición con el valor confirmado.
  - Dos decisiones a la vez: la segunda cambia cero filas y ve el gasto ya no Pendiente, así que da `not-pending` (S-04-G2).
  - Una edición confirmada antes que la decisión: la decisión cambia cero filas y ve el gasto Pendiente con otro `updatedAt`, así que da `changed`.
  - Una decisión confirmada antes que la edición: la edición da `not-pending` (D-83).
  - El estado y el evento se escriben juntos o no se escribe ninguno (D-33, G-07).
- `missedWrite` de D-83 queda como está; `missedDecision` añade el caso `changed`.
- **En memoria:** `InMemoryExpenseRepository.decide` aplica las mismas tres condiciones, en el mismo orden, y añade el evento a `store.expenseEvents`. `findDetail` y el detalle devuelven ya `updatedAt`, también en Prisma.
- **Motivo:** la comprobación previa del servicio da el error correcto en el caso normal; la condición de la escritura cubre la carrera entre esa lectura y la escritura (D-36). Es el mismo reparto que D-83.
- **Alternativas descartadas:**
  - Dos métodos, `approve` y `reject`: solo cambian el tipo y el motivo.
  - Un `SELECT … FOR UPDATE` y después escribir: dos consultas más y SQL a mano para lo que ya garantiza la condición en el `WHERE`.
  - Una columna `version` entera: haría falta una migración, y `updatedAt` ya cambia en cada edición y decisión con precisión de milisegundos.
- **Riesgos:** dos escrituras en el mismo milisegundo darían el mismo `updatedAt`. Solo importa entre una edición y una decisión, y la condición de estado la cubre de todos modos: si la decisión llega primero, la edición da `not-pending`.

### D-92: Servicio `decideExpense`

| Servicio | Entrada | Resultado |
|---|---|---|
| `application/decide-expense.ts`: `createDecideExpense({ expenses, clock })` | `{ actor: { id, role }, id, decision: { kind: "approve" } \| { kind: "reject"; reason: string }, seenUpdatedAt: Date }` | `ok` (con el detalle) \| `invalid` (con `{ field: "reason", code }`) \| `forbidden` \| `not-found` \| `own-expense` \| `invalid-state` \| `changed` |

```mermaid
sequenceDiagram
    participant UI as frontend (ExpenseDetailScreen)
    participant API as api (expenses.ts)
    participant APP as application (decideExpense)
    participant DOM as domain
    participant REP as ExpenseRepository

    UI->>API: POST /api/v1/expenses/{id}/reject { reason, updatedAt }
    API->>API: requireSession: 401 / 403 PASSWORD_CHANGE_REQUIRED
    API->>API: requireManager: 403 FORBIDDEN
    API->>API: id no es UUID: 404
    API->>API: forma del cuerpo: 400 REQUIRED / INVALID
    API->>APP: decideExpense({ actor, id, decision, seenUpdatedAt })
    APP->>DOM: checkReason(reason) (solo al rechazar)
    alt motivo vacío o largo
        API-->>UI: 400 VALIDATION_ERROR (REQUIRED / REASON_LENGTH)
    end
    APP->>REP: findDetail(id)
    APP->>DOM: checkDecision(gasto, actor, seenUpdatedAt)
    alt no existe / propio / no Pendiente / cambiado
        API-->>UI: 404 / 403 OWN_EXPENSE / 409 INVALID_STATE / 409 EXPENSE_CHANGED
    end
    APP->>REP: decide(id, { type, actorId, at: ahora, reason, seenUpdatedAt })
    alt gone / not-pending / changed (otra escritura llegó antes)
        API-->>UI: 404 / 409 INVALID_STATE / 409 EXPENSE_CHANGED
    else done
        API-->>UI: 200 toExpenseDetailResponse(gasto)
    end
```

- El orden del diagrama es el de la spec: el motivo se comprueba antes de mirar el gasto, porque la persona lo puso con la forma del cuerpo. Antes que el motivo, el servicio devuelve `forbidden` si quien decide no es responsable, para mantener el orden de la spec también fuera de HTTP; por HTTP responde antes `requireManager` (D-90). Se anotó tras el verify. «Ahora» sale de `clock.now()`, y es a la vez el `at` del evento y el nuevo `updatedAt`. `gone` se traduce a `not-found` y `not-pending` a `invalid-state`.
- **Motivo:** el patrón de D-74 y D-84: el servicio recibe sus puertos y el reloj, y la API solo traduce resultados. Aprobar y rechazar comparten todo menos el tipo del evento y el motivo.
- **Alternativas descartadas:**
  - Dos servicios `approveExpense` y `rejectExpense`: dos copias del mismo flujo. D-84 separó editar y borrar porque tienen entradas y resultados distintos, y aquí no es el caso.
  - Validar el motivo en la API: la regla del motivo es de negocio (RF-07) y va en el dominio, como la del concepto.
- **Riesgos:** ninguno nuevo.

### D-93: Endpoints `approve` y `reject`, y `updatedAt` en el detalle

- **Cuerpos:** se validan con `parseBody`.

  ```ts
  const decisionBody = z.object({ updatedAt: z.iso.datetime({ offset: true }) });
  const rejectBody = decisionBody.extend({ reason: z.string().min(1) });
  ```

  El `min(1)` hace que un `reason` vacío dé `REQUIRED` en la forma, junto a los demás errores de forma; un motivo solo con espacios llega al dominio, que también da `REQUIRED` (se anotó tras el verify).

  Los mensajes van en el orden `reason`, `updatedAt`, que es el orden de los detalles.
  - `updatedAt`: `REQUIRED` «Indica el updatedAt del gasto que has revisado.»; `INVALID` «updatedAt debe ser un instante ISO 8601.».
  - `reason`: `REQUIRED` «Escribe el motivo del rechazo.»; `INVALID` «El motivo debe ser un texto.»; `REASON_LENGTH` «El motivo no puede tener más de 500 caracteres.».

  Las demás claves se descartan.
- **Rutas:** `POST /expenses/:id/approve` y `POST /expenses/:id/reject` pasan por `requireSession`, `requireManager`, `expenseId` (si no es UUID, `sendExpenseNotFound`), `parseBody` y `decideExpense`. Responden `200` con `toExpenseDetailResponse`, que gana `updatedAt` (también para `GET /expenses/:id`).
- **Códigos:** `ErrorCode` gana `OWN_EXPENSE` y `EXPENSE_CHANGED`, y el `code` de `FieldError` gana `REASON_LENGTH`.

| Resultado | Respuesta | Mensaje |
|---|---|---|
| `not-found` | `404 NOT_FOUND` | «El gasto no existe.» (el mismo cuerpo que el detalle) |
| `own-expense` al aprobar / al rechazar | `403 OWN_EXPENSE` | «No puedes aprobar un gasto tuyo.» / «No puedes rechazar un gasto tuyo.» |
| `invalid-state` al aprobar / al rechazar | `409 INVALID_STATE` | «Solo se puede aprobar un gasto Pendiente.» / «Solo se puede rechazar un gasto Pendiente.» |
| `changed` | `409 EXPENSE_CHANGED` | «El gasto ha cambiado desde que lo revisaste. Vuelve a abrirlo antes de decidir.» |
| `invalid` | `400 VALIDATION_ERROR` | El detalle de `reason` con su mensaje |
| `forbidden` (no se alcanza: D-90) | `403 FORBIDDEN` | El mismo de `requireManager` |

- **Cableado:** `AppDependencies` y `ExpensesRouterDependencies` reciben `decideExpense`. `main.ts` lo crea con el mismo `PrismaExpenseRepository` y reloj que el resto, y `testApp` gana `unreachableDecideExpense`.
- **Motivo:** una sola forma de validar cuerpos (D-56, D-71) y un solo detalle (D-80).
- **Alternativas descartadas:**
  - `z.coerce.date()` para `updatedAt`: aceptaría `2026-12-09` o un número, que la persona quiso como `INVALID`.
  - Un cuerpo propio por ruta sin `extend`: dos copias de `updatedAt`.
- **Riesgos:** ninguno nuevo; los permisos se prueban en el endpoint (G-04).

### D-94: Cliente de la API

| Pieza en `src/frontend/app/api/client.ts` | Qué hace |
|---|---|
| `ExpenseDetail` | Gana `updatedAt: string` |
| `approveExpense(id, updatedAt)` | `POST …/approve` con `{ updatedAt }` |
| `rejectExpense(id, { reason, updatedAt })` | `POST …/reject` con `{ reason, updatedAt }` |
| `DecisionResult` | `ok` (con el detalle) \| `invalid` (con los errores por campo) \| `invalid-state` \| `changed` \| `not-found` \| `unauthenticated` \| `unavailable` |

- Un `409` se distingue leyendo `error.code`: `EXPENSE_CHANGED` da `changed` y cualquier otro, `invalid-state`. Un `403` da `unavailable`, como en D-69 y D-86: la interfaz solo ofrece las decisiones a un responsable sobre un gasto ajeno.
- **Motivo:** el patrón de resultados con tipo de D-64, D-69 y D-86.
- **Alternativas descartadas:** devolver el código de error tal cual a la pantalla: la pantalla dependería de la forma del error de la API.
- **Riesgos:** ninguno nuevo.

### D-95: Decidir desde el detalle

`ExpenseDetailScreen` recibe además `viewerRole`, y `App` le pasa `profile.role`. No hay pantallas ni estados nuevos en `App`.

```mermaid
stateDiagram-v2
    [*] --> idle: detalle cargado (responsable, Pendiente, ajeno)
    idle --> deciding: Aprobar
    idle --> rejecting: Rechazar
    rejecting --> idle: Cancelar
    rejecting --> rejecting: motivo vacío o > 500 (sin llamar a la API)
    rejecting --> deciding: Confirmar rechazo
    deciding --> decided: 200 (detalle recibido y «Gasto aprobado.» / «Gasto rechazado.»)
    deciding --> reloading: 409 INVALID_STATE / EXPENSE_CHANGED (aviso)
    deciding --> rejecting: 400 de reason (mensaje junto al campo)
    deciding --> idle: unavailable (aviso de reintento)
    deciding --> notFound: 404
    deciding --> login: 401
    reloading --> [*]: detalle pedido de nuevo
```

- **`decidable`:** se ofrece la decisión si `viewerRole === "MANAGER"`, el gasto está `PENDING` y `author.id !== viewerId`. Es excluyente con el `correctable` de D-88, que pide que el autor sea quien mira.
- **Rechazo:** el formulario `RejectExpenseForm` (fichero propio en `app/`) usa `react-hook-form` con el resolver de Zod, como el resto de formularios. Su esquema recorta el motivo y exige de 1 a 500 caracteres, con los mismos textos que la API. Un `400` de la API pone el mensaje de su código en el campo con `setError` y conserva el texto. Un `400` sin detalle de `reason` se trata como `unavailable`.
- **Durante la petición:** los botones de decisión se desactivan; una segunda pulsación no envía nada.
- **Avisos:** el éxito se guarda en estado local con el tono `success`, y el detalle pasa a ser el de la respuesta, sin pedirlo otra vez. Los avisos de estado («Otra persona ya ha decidido sobre este gasto.», «El gasto ha cambiado desde que lo abriste. Revísalo antes de decidir.») van con el tono `alert` y vuelven a pedir el detalle con el mismo `attempt` de «Reintentar». El fallo dice «No se ha podido guardar la decisión. Inténtalo de nuevo.». El `message` que llega de `App` deja de mostrarse en cuanto hay un aviso propio de una decisión.
- **Motivo:** el menor cambio sobre D-88: el detalle ya gestiona acciones con confirmación en la página, avisos y recarga.
- **Alternativas descartadas:**
  - Un estado `decide-expense` en `App` con una pantalla propia para el motivo: un salto de pantalla para un solo campo, y se pierde el contexto del gasto.
  - El motivo con `useState` y validación a mano: una segunda forma de hacer formularios, contra la regla de no duplicar patrones.
- **Riesgos:** hasta #26 no se llega a esta pantalla con un gasto ajeno desde la interfaz. Se prueba con componentes y con `App` simulando la API, y la prueba manual de la decisión en la app va en #26 (decidido por la persona).

### Puntos de test

| Comportamiento (spec) | Punto de test | Cómo se observa |
|---|---|---|
| Quién decide, en qué estado y sobre qué versión (D-20, D-36) | Dominio: `checkDecision` | Responsable ajeno con Pendiente y el mismo `updatedAt`: `allowed`; miembro (propio y ajeno): `forbidden`; responsable autor: `own-expense`, también con Aprobado (el orden); responsable ajeno con Aprobado y con Rechazado: `not-pending`; con Aprobado y otro `updatedAt`: `not-pending` (el orden); con Pendiente y `updatedAt` anterior o posterior: `changed` |
| Motivo | Dominio: `checkReason` | «Falta el ticket» y «  Falta el ticket  » dan el texto recortado; `""` y «   », `REQUIRED`; 500 caracteres, `ok`; 501 tras recortar, `REASON_LENGTH`; 500 con espacios alrededor, `ok` |
| Aprobar y rechazar, orden y carreras | Aplicación: `createDecideExpense` con repositorios en memoria y `FixedClock` | `ok` con el estado, `updatedAt` = ahora, los datos sin cambiar y el evento al final del historial (`reason` `null` o recortado); `invalid` antes que `not-found` y `own-expense`; `not-found`, `own-expense`, `invalid-state` y `changed`; `invalid-state` antes que `changed`; un repositorio cuyo `decide` encuentra el gasto ya decidido, editado o borrado da `invalid-state`, `changed` o `not-found` sin eventos nuevos; tras cada caso, el estado guardado coincide con el último evento (G-07) |
| Decisiones y permisos por HTTP | Endpoint: supertest sobre `createApp` con los servicios reales, repositorios en memoria y `FixedClock` | Todos los escenarios de API de las dos specs: forma completa del detalle con `updatedAt`; cada `400` con `field`, `code` y mensaje; `401`, `403 PASSWORD_CHANGE_REQUIRED`, `403 FORBIDDEN` (los cuatro casos del miembro), `403 OWN_EXPENSE`, `404` con el mismo cuerpo para inexistente y `abc`, `409 INVALID_STATE` y `409 EXPENSE_CHANGED` tras una edición real por `PUT`; los cuatro escenarios del orden; después de cada error, el gasto y su historial sin cambiar; `updatedAt` ausente en la lista, el alta y la edición (S-04-G1, en su parte de decisiones) |
| Persistencia y simultaneidad | Integración: `PrismaExpenseRepository` en su esquema (D-63) | `decide` cambia `status` y `updatedAt`, añade el evento con `at` y `reason`, y devuelve el detalle; `findDetail` devuelve `updatedAt` con milisegundos; sobre un gasto Aprobado, `not-pending`; con otro `updatedAt`, `changed`; sobre un UUID inexistente, `gone`; en los tres sin cambiar nada. Simultaneidad con `Promise.all`: dos `decide` dan uno `done` y otro `not-pending`, con un único evento de decisión (S-04-G2); un `decide` y un `update` dan `done` y `not-pending`, o `not-pending`/`changed` y `done`; nunca un gasto Aprobado con datos posteriores a su `seenUpdatedAt` |
| Cliente de la API | `app/api/client.ts` con `fetch` simulado | `POST` a `…/approve` y `…/reject` con el cuerpo de la spec; cada resultado según la respuesta (`200`, `400`, `409 INVALID_STATE`, `409 EXPENSE_CHANGED`, `404`, `401`, `403`, `5xx`, `fetch` rechazado) |
| Botones, aprobar y rechazar | Componentes: `ExpenseDetailScreen` y `RejectExpenseForm` con Testing Library y `fetch` simulado | Visibilidad en los cuatro casos de la spec; aprobar en un toque con un único `POST` y los botones desactivados; rechazar: abrir, cancelar sin llamar, motivo vacío y largo sin llamar, confirmar con el cuerpo exacto; cada respuesta de la API (`200` con el aviso y el historial, los dos `409` con recarga y aviso, `404`, `401`, `400` en el campo, `unavailable`) |
| Navegación | Componentes: `App` | `App` pasa `viewerRole`: un responsable que abre un gasto ajeno (detalle simulado) ve «Aprobar»; un miembro, no; los tests existentes siguen pasando sin cambiar lo que comprueban |
| Lo que ve quien apuntó el gasto | `[MANUAL]` | Con la app arrancada sobre `npm run e2e:db`, un responsable decide por la API y quien apuntó el gasto ve en la lista y en el detalle el nuevo estado y el motivo, a 360 px y en escritorio |

**Permisos (regla 6.6 y G-04).** Las dos rutas exigen sesión (`401`), bloquean la contraseña temporal (`403 PASSWORD_CHANGE_REQUIRED`) y el rol de miembro (`403 FORBIDDEN`). El autor se prueba con un responsable sobre su propio gasto (`403 OWN_EXPENSE`) y otro responsable sobre un gasto ajeno (`200`).

**Determinismo.** Ningún test lee el reloj real ni sale a la red. El backend usa `FixedClock`, avanzado entre el alta, la edición y la decisión para que cada `updatedAt` sea distinto. La interfaz usa `fetch` simulado y la zona fijada por `test/setup-timezone.ts`. La simultaneidad solo se prueba de verdad en integración, contra PostgreSQL. En aplicación se simula con repositorios cuyo `decide` encuentra otro estado.

### Esquema de datos y dependencias

- **Prisma:** sin cambios en `schema.prisma` ni migraciones nuevas.
- **Dependencias:** ninguna nueva. `z.iso.datetime` es de Zod 4 (`4.6.7`, ya instalado), y el formulario del motivo usa `react-hook-form` y `@hookform/resolvers`, que ya están.
- **Comandos de producto:** ninguno nuevo.

## Risks / Trade-offs

- [Hasta #26, un responsable no llega desde la interfaz al gasto de otra persona] → Decidido por la persona. Los botones se prueban con componentes y con `App`, la prueba manual de este change cubre lo que ve quien apuntó el gasto, y S-04-G3 y G-06 del flujo de decidir se cierran en #26.
- [Un cliente que no envíe el `updatedAt` exacto no puede decidir] → Es lo que pide D-36 con la versión decidida por la persona. La API siempre da `updatedAt` con milisegundos, y la interfaz lo reenvía sin tocarlo.
- [`updatedAt` cambia también al decidir] → Es deliberado: la reversión de S-06 podrá usar la misma comprobación de versión si la persona lo decide entonces.
- [S-07 tendrá que comprobar también el periodo en la escritura] → La condición de D-91 es el sitio, como en D-83.
- [`403 FORBIDDEN` de un miembro revela que la ruta existe, pero no si el gasto existe] → Es lo que fija RF-12, y la persona lo eligió.

## Migration Plan

No hay migración ni cambio de datos. Se despliega con la PR; la vuelta atrás es revertirla. Un cliente antiguo de `GET /api/v1/expenses/{id}` sigue funcionando: `updatedAt` es un campo nuevo.

# Design

## Context

El motivo está en `proposal.md` (*Why*) y el comportamiento, en `specs/expenses/spec.md`. Aquí se explica cómo se construye.

Lo que deja `add-expense-registration` y da forma a este diseño (rutas relativas a `src/backend/` salvo que se diga otra cosa):

- **Gasto y puerto (D-71, D-73):** `domain/expenses.ts` tiene `Expense` (con `author: { id, name }` y `createdAt: Date`), `ExpenseStatus` y el puerto `ExpenseRepository` con un único método, `create`. Las tablas `expenses` y `expense_events` ya existen, con los índices `(authorId, period)`, `(period, status)` y `(expenseId, at)`. El día se convierte a texto `AAAA-MM-DD` solo en el repositorio y en UTC.
- **API (D-65, D-71, D-74):** `api/expenses.ts` monta `POST /expenses` con `requireSession` (que ya responde `401` y `403 PASSWORD_CHANGE_REQUIRED`) y tiene `toExpenseResponse`, la forma del gasto en todas las respuestas. `api/validation.ts` (`parseBody`) traduce un esquema de Zod a `400 VALIDATION_ERROR` con `REQUIRED` o `INVALID` por campo, a partir de cualquier objeto. `api/errors.ts` tiene `sendError`.
- **Calendario (D-70):** `domain/calendar.ts` tiene `isYearMonth`, `previousMonth` y `nextMonth`.
- **Tests:** `test/support/in-memory-repositories.ts` (`InMemoryStore` con `expenses` y `expenseEvents`, `InMemoryExpenseRepository`), `test/api/support.ts` (`testApp` con servicios que fallan si se alcanzan) y `test/api/auth-support.ts`.
- **Interfaz (D-64, D-69, D-75):** `App` elige la pantalla con una máquina de estados, sin router; `api/client.ts` es el único que llama a la API y devuelve resultados con tipo; `money.ts` (`formatEuros`), `categories.ts` (`categoryLabel`) y `dates.ts` (`todayInBrowser`, `monthLabel`, `monthOfDate`) ya existen. El aviso del gasto apuntado se construye en `App` (`expenseRecordedNotice`).

Decisiones de `02-solution.md` que aplica este change: D-16, D-21, D-33 (lectura del historial), D-37, D-41 (sin paginación), más las reglas 6.6 (permisos en cada endpoint) y 6.7 (contrato), G-04 y G-06. Las decisiones propias continúan la numeración a partir de D-76.

## Goals / Non-Goals

**Goals:**

- Que la regla de quién puede ver un gasto (D-21) viva en `domain` y la apliquen los servicios, para que S-04 la reutilice al decidir.
- Que la lista y el detalle lean de la base de datos con una sola consulta cada uno, sin N+1 para los nombres del autor ni de los actores.
- Que la forma del gasto en la API siga escrita en un único sitio (`toExpenseResponse`).
- Que el servicio de la lista sea el que #26 amplíe con `scope=all` y `authorId`, cambiando solo su regla de permisos.

**Non-Goals:**

- Cambios de esquema o índices nuevos: los de `add_expenses` bastan para el volumen previsto (D-41).
- Un router en la interfaz (D-81).
- Mostrar en la interfaz el periodo de cada gasto de la lista: todos los de la lista son del mes que se muestra, salvo con «todos mis Pendientes sin periodo», que la interfaz no usa.

## Decisions

### D-76: Lecturas en el puerto `ExpenseRepository` y regla de visibilidad en el dominio

`domain/expenses.ts` gana:

```ts
export type ExpenseEventType = "CREATED" | "APPROVED" | "REJECTED" | "REVERTED";

export interface ExpenseEvent {
  type: ExpenseEventType;
  actor: { id: string; name: string };
  at: Date;
  reason: string | null;
}

export interface ExpenseDetail extends Expense {
  /** In chronological order (D-33). */
  history: ExpenseEvent[];
}

export interface ExpenseListFilter {
  authorId: string;
  /** Absent only to list every PENDING expense of the author, of any period. */
  period?: YearMonth;
  status?: ExpenseStatus;
}

export interface ExpenseRepository {
  create(input: NewExpense): Promise<Expense>;
  /** The author's expenses, newest date first and, on the same date, last created first. */
  list(filter: ExpenseListFilter): Promise<Expense[]>;
  /** The expense with its history, or null if it does not exist. */
  findDetail(id: string): Promise<ExpenseDetail | null>;
}

/** D-21: the author sees their expense; a manager sees anyone's. */
export function canSeeExpense(expense: Pick<Expense, "author">, viewer: { id: string; role: Role }): boolean;
```

- **Motivo:** el puerto ya es el de «los gastos guardados y su historial» (D-73); las lecturas son del mismo agregado. La regla de visibilidad es de negocio (D-21) y no depende de HTTP: el servicio la aplica y la API solo traduce a `404`. `Role` llega de `domain/accounts.ts`, dentro de la misma capa.
- **Alternativas descartadas:**
  - Un puerto de lectura separado (`ExpenseQueries`): segunda forma de acceder a los mismos datos sin beneficio con este tamaño; las reglas de la arquitectura excluyen CQRS.
  - Filtrar por autor en la consulta del detalle (`findDetail(id, viewerId)`): mezcla la regla de D-21 con la persistencia y obligaría a repetirla para los responsables.
- **Riesgos:** ninguno nuevo; la regla se prueba en dominio con las cuatro combinaciones (autor o no, miembro o responsable).

### D-77: Validación de la consulta de la lista con `parseBody` y orden 400 → 403

`api/expenses.ts` valida `req.query` con un esquema de Zod y `parseBody`, que ya acepta cualquier objeto:

```ts
const listQuery = z
  .object({
    period: z.string().refine(isYearMonth).optional(),
    status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
    scope: z.enum(["mine", "all"]).optional(),
    authorId: z.string().optional(),
  })
  .superRefine((q, ctx) => {
    if (q.period === undefined && q.status !== "PENDING") ctx.addIssue({ code: "custom", path: ["period"], message: "" });
  });
```

- Un valor repetido (`?status=A&status=B`) llega como array con el analizador de consultas de Express 5 y da `INVALID`, porque no es texto.
- `parseBody` decide el código mirando el valor original: `period` ausente da `REQUIRED` y presente pero mal formado, `INVALID`. Los mensajes, en el orden `period`, `status`, `scope`:

| Campo y código | Mensaje |
|---|---|
| `period` `REQUIRED` / `INVALID` | «Indica el periodo con la forma AAAA-MM.» / «El periodo debe ser un mes con la forma AAAA-MM.» |
| `status` `INVALID` | «El estado debe ser PENDING, APPROVED o REJECTED.» |
| `scope` `INVALID` | «El ámbito debe ser mine o all.» |

- **Orden:** primero la sesión (`requireSession`: `401`, `403 PASSWORD_CHANGE_REQUIRED`), después la forma de la consulta (`400`) y por último el permiso del ámbito (`403 FORBIDDEN`). Así, una consulta mal formada siempre dice qué campo falla, también con `scope=all`.
- **Motivo:** reutiliza el único traductor de Zod a `400` del proyecto (D-56), sin una segunda forma de validar. Que el periodo sea obligatorio salvo con `PENDING` es una regla de la forma de la consulta, no del negocio: va en el esquema.
- **Alternativas descartadas:**
  - Un `parseQuery` nuevo: duplicaría `parseBody` solo por el nombre.
  - Comprobar `scope=all` antes que la forma: un miembro con `scope=all` sin periodo recibiría `403` en lugar de saber que falta el periodo; el orden elegido es el de los demás endpoints (forma, después reglas).
- **Riesgos:** `FieldMessages` exige `REQUIRED` e `INVALID` para cada campo; `status` y `scope` nunca dan `REQUIRED` (son opcionales), así que su texto `REQUIRED` repite el de `INVALID` y queda comentado.

### D-78: Servicios `listExpenses` y `getExpense`

| Servicio | Entrada | Resultado |
|---|---|---|
| `application/list-expenses.ts`: `createListExpenses({ expenses })` | `{ viewer: { id, role }, scope, authorId?, period?, status? }` | `{ kind: "ok"; expenses } \| { kind: "forbidden" }` |
| `application/get-expense.ts`: `createGetExpense({ expenses })` | `{ viewer: { id, role }, id }` | `{ kind: "ok"; expense: ExpenseDetail } \| { kind: "not-found" }` |

- **`listExpenses`:** con `scope` `all` o con `authorId`, `forbidden` para cualquier rol, con un comentario que dice que #26 lo abrirá a los responsables. Si no, `expenses.list({ authorId: viewer.id, period, status })`: el autor sale siempre de la sesión.
- **`getExpense`:** `findDetail(id)`; si no existe o `canSeeExpense` es falso, `not-found`. Los dos casos son el mismo resultado, así que la API no puede distinguirlos (D-37).
- **Motivo:** el mismo patrón que `registerExpense` (D-74). Que el permiso del ámbito esté en el servicio y no en la API deja a #26 un único punto que cambiar, con sus tests de servicio.
- **Alternativas descartadas:**
  - El `403` de `scope=all` en el handler: el permiso por rol es una regla (6.6) que #26 cambiará; en el servicio se prueba sin HTTP.
  - Un servicio `listMyExpenses` y otro futuro `listAllExpenses`: #26 tendría que repartir la misma consulta y el mismo filtro en dos sitios.
- **Riesgos:** ninguno nuevo.

### D-79: Consultas de Prisma y validación del `id`

`PrismaExpenseRepository` gana dos métodos y una función privada `toExpense(row)`, que también usa `create` (sin cambiar su comportamiento):

- **`list`:** `expense.findMany({ where: { authorId, period?, status? }, orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "asc" }], include: { author: { select: { id, name } } } })`. El último criterio solo hace el orden total y estable; `InMemoryExpenseRepository` ordena igual.
- **`findDetail`:** `expense.findUnique({ where: { id }, include: { author, events: { orderBy: [{ at: "asc" }, { id: "asc" }], include: { actor: { select: { id, name } } } } } })`.
- **`id` mal formado:** la columna es `@db.Uuid` y Prisma lanza un error si recibe un texto que no es un UUID. La API comprueba antes la forma con `z.uuid()` y, si no lo es, responde `404 NOT_FOUND` sin llegar al servicio (decidido por la persona).
- **Motivo:** una consulta por petición, con los nombres incluidos; el índice `(authorId, period)` sirve a la lista con y sin periodo (por su prefijo `authorId`), y `(expenseId, at)` al historial.
- **Alternativas descartadas:**
  - Ordenar en memoria en `application`: el orden es parte del contrato y la base de datos lo hace con el índice.
  - Capturar el error de Prisma del UUID y traducirlo a `null`: depende del código de error de Prisma y deja pasar la petición hasta la base de datos.
- **Riesgos:** el orden entre dos gastos con la misma fecha y el mismo `createdAt` (mismo milisegundo) depende del `id`; es indistinguible para la persona y solo lo fija para los tests.

### D-80: Endpoints y forma de las respuestas

```mermaid
sequenceDiagram
    participant UI as frontend (MyExpensesScreen / ExpenseDetailScreen)
    participant MW as api (requireSession)
    participant API as api (expenses.ts)
    participant APP as application (listExpenses / getExpense)
    participant DOM as domain (canSeeExpense)
    participant REP as ExpenseRepository

    UI->>MW: GET /api/v1/expenses?period=2026-12&status=PENDING
    MW->>MW: sin sesión 401, contraseña temporal 403
    MW->>API: perfil en res.locals
    API->>API: Zod sobre req.query, si no 400 (REQUIRED / INVALID)
    API->>APP: listExpenses({ viewer, scope, authorId, period, status })
    alt scope=all o authorId
        APP-->>API: forbidden
        API-->>UI: 403 FORBIDDEN
    else mine
        APP->>REP: list({ authorId: viewer.id, period, status })
        REP-->>APP: gastos ordenados
        API-->>UI: 200 { expenses: [toExpenseResponse...] }
    end

    UI->>MW: GET /api/v1/expenses/{id}
    MW->>API: perfil en res.locals
    API->>API: id no es UUID: 404
    API->>APP: getExpense({ viewer, id })
    APP->>REP: findDetail(id)
    APP->>DOM: canSeeExpense(gasto, viewer)
    alt no existe o no puede verlo
        API-->>UI: 404 NOT_FOUND
    else
        API-->>UI: 200 { ...toExpenseResponse, history }
    end
```

- **Respuestas:** la lista es `{ expenses: expenses.map(toExpenseResponse) }`. El detalle es `toExpenseDetailResponse`: `toExpenseResponse` más `history` con `at` en `toISOString()`.
- **Errores:** `403 FORBIDDEN` con el mensaje «No tienes permiso para ver los gastos de otras personas.» y `404 NOT_FOUND` con «El gasto no existe.», con `sendError`, el mismo cuerpo para un gasto inexistente, ajeno o con `id` mal formado.
- **Cableado:** `createApp` recibe `listExpenses` y `getExpense` en `AppDependencies` y los pasa a `expensesRouter`; `main.ts` los crea con el mismo `PrismaExpenseRepository`; `testApp` gana `unreachableListExpenses` y `unreachableGetExpense`.
- **Motivo:** el mismo patrón de capas que el alta; la forma del gasto sigue en `toExpenseResponse` (D-74).
- **Alternativas descartadas:** `history` con instantes como `Date` serializados por Express: el resultado sería el mismo texto, pero quedaría implícito; se escribe igual que `createdAt`.
- **Riesgos:** ninguno nuevo; los permisos se prueban en el endpoint (G-04).

### D-81: Interfaz: dos pantallas más en la máquina de estados, sin router

`App` añade dos estados y cambia el del formulario (D-75), guardando dónde está la lista para poder volver a ella:

```ts
type ListPlace = { month: string; status: ExpenseStatus | "ALL" };
type Origin = { screen: "home" } | { screen: "my-expenses"; place: ListPlace };

| { screen: "my-expenses"; profile: Profile; place: ListPlace; notice?: string }
| { screen: "expense-detail"; profile: Profile; id: string; place: ListPlace }
| { screen: "new-expense"; profile: Profile; origin: Origin }
```

```mermaid
stateDiagram-v2
    home --> myExpenses: Mis gastos (mes en curso, Todos)
    myExpenses --> myExpenses: Mes anterior / Mes siguiente / Estado
    myExpenses --> home: Volver al inicio
    myExpenses --> expenseDetail: tocar un gasto
    expenseDetail --> myExpenses: Volver a la lista (mismo mes y filtro)
    home --> newExpense: Apuntar gasto
    myExpenses --> newExpense: Apuntar gasto
    newExpense --> home: Cancelar (desde el inicio)
    newExpense --> myExpenses: Cancelar (desde la lista, mismo mes y filtro)
    newExpense --> myExpenses: 201 (periodo del gasto, Todos, aviso)
    myExpenses --> login: 401
    expenseDetail --> login: 401
    newExpense --> login: 401
```

Piezas nuevas o cambiadas en `src/frontend/app/`:

| Pieza | Qué hace |
|---|---|
| `api/client.ts` | `listMyExpenses({ period, status? })` → `ok` (con los gastos), `unauthenticated` o `unavailable`; `getExpense(id)` → `ok` (con el detalle), `not-found`, `unauthenticated` o `unavailable`. Tipos `ExpenseStatus`, `ExpenseEvent` y `ExpenseDetail`. Un `403` se trata como `unavailable`, como en D-69: desde la interfaz no se pide `scope=all` ni se llega con contraseña temporal |
| `dates.ts` | `currentMonthInBrowser()`, `previousMonth(month)` y `nextMonth(month)` sobre texto `AAAA-MM`; `dateLabel("2026-12-05")` → «05/12/2026»; `instantLabel(iso)` → `{ date: "09/12/2026", time: "10:30" }` en la zona del navegador |
| `statuses.ts` | Etiquetas de los estados («Pendiente», «Aprobado», «Rechazado»), de las opciones del filtro («Todos», «Pendientes», «Aprobados», «Rechazados») y de los eventos («Apuntado», «Aprobado», «Rechazado», «Devuelto a Pendiente»), como `categories.ts` |
| `MyExpensesScreen.tsx` | Pantalla controlada: recibe `place` y `notice` y avisa de `onChangePlace`, `onOpen(id)`, `onNewExpense`, `onHome` y `onLoggedOut`. Pide la lista en un `useEffect` con `AbortController` cada vez que cambia `place`, como `App` con la sesión. Estados: cargando («Cargando tus gastos…»), lista, vacía (dos textos según el filtro) y error con «Reintentar». Cada gasto es un `button` de la lista, accesible con el teclado |
| `ExpenseDetailScreen.tsx` | Recibe `id`, `onBack` y `onLoggedOut`; pide el detalle igual. Datos en una lista de definiciones, «Apuntado por … el … a las ….» con `author` y `createdAt`, y el historial como lista ordenada. Estados: cargando, detalle, no disponible (`404`) y error con «Reintentar» |
| `HomeScreen.tsx` | Gana «Mis gastos» (secundario), después de «Apuntar gasto» |
| `ExpenseFormScreen.tsx` | Sin cambios de comportamiento: `onCancel` ya existe; `App` decide adónde vuelve |
| `App.tsx` | Los estados nuevos; tras el `201`, `my-expenses` con `place` `{ month: expense.period, status: "ALL" }` y el aviso de siempre |

- **Mes en curso:** el del navegador, como la fecha propuesta del formulario (D-75): la interfaz no sabe qué mes es en la zona de la instalación, y «Mes siguiente» solo se desactiva en ese mes. «Mes anterior» no tiene tope: un mes anterior al de inicio solo muestra la lista vacía.
- **Aviso:** se muestra en la lista hasta que la persona cambia de mes, de filtro o de pantalla.
- **Router:** D-75 dejó para este change valorar React Router. Se descarta: las tres pantallas nuevas caben en la máquina de estados, y el único beneficio, direcciones propias que sobreviven a recargar, no lo pide ningún requisito; añadiría una dependencia y una segunda forma de navegar. Si un slice posterior necesita enlaces a un gasto, lo justificará en su `design.md`.
- **Motivo:** RF-10 y RF-24 con el menor cambio: el formulario no cambia y las pantallas siguen recibiendo callbacks, como `HomeScreen`.
- **Alternativas descartadas:**
  - Que cada pantalla guarde su propio mes y filtro: al volver del detalle se perderían, y la spec pide conservarlos.
  - Mostrar la fecha y la hora en la zona de la instalación: la interfaz no la conoce, y pedirla sería un cambio de contrato; la hora local del navegador es la que espera quien la lee.
- **Riesgos:** recargar la página en la lista o el detalle vuelve al inicio (anotado en *Out of scope* de la propuesta). `instantLabel` depende de la zona del navegador; los tests la fijan (ver *Determinismo*).

### Puntos de test

| Comportamiento (spec) | Punto de test | Cómo se observa |
|---|---|---|
| Quién puede ver un gasto (D-21) | Dominio: `canSeeExpense` | Autor miembro y autor responsable lo ven; otro miembro no; otro responsable sí |
| Lista y permisos del ámbito | Aplicación: `createListExpenses` con repositorios en memoria | Solo los gastos del `viewer`; filtro por periodo y estado; `PENDING` sin periodo de varios periodos; el orden de la spec (fecha descendente, `createdAt` descendente); `forbidden` con `scope` `all` o con `authorId`, para miembro y para responsable, sin consultar el repositorio |
| Detalle | Aplicación: `createGetExpense` con repositorios en memoria | `ok` con el historial en orden para la autora y para un responsable; `not-found` para un miembro ajeno y para un `id` inexistente |
| Lista, detalle, validación y permisos por HTTP | Endpoint: supertest sobre `createApp` con los servicios reales, repositorios en memoria y `FixedClock` | Todos los escenarios de API de la spec, con la forma completa de cada gasto y de cada evento; cada `400` con su `field`, `code` y mensaje en español; `401`, `403 PASSWORD_CHANGE_REQUIRED` y `403 FORBIDDEN`; `404` con el mismo cuerpo para ajeno, inexistente y `abc` (S-02-G2) |
| Persistencia | Integración: `PrismaExpenseRepository` en su esquema (D-63) | `list` filtra por autor, periodo y estado y ordena por fecha y `createdAt`; `findDetail` devuelve el autor, los eventos en orden con su actor y `reason`, y `null` para un UUID inexistente; los días se leen como texto sin desplazarse |
| Fechas, meses y etiquetas | Unidad: `dates.ts` y `statuses.ts` | `previousMonth`/`nextMonth` en enero y diciembre; `currentMonthInBrowser` con `vi.setSystemTime`; `dateLabel`; `instantLabel` a ambos lados de la medianoche de Madrid |
| Cliente de la API | `app/api/client.ts` con `fetch` simulado | La URL con y sin `status`; `listMyExpenses` y `getExpense` devuelven cada resultado según el código, y `unavailable` si `fetch` rechaza |
| Pantallas | Componentes con Testing Library, user-event, `fetch` simulado y reloj del navegador fijado | Los escenarios de los requisitos de interfaz: abrir, un gasto en la lista, las dos listas vacías, cambio de mes y de año, «Mes siguiente» desactivado, filtro y su conservación, detalle con historial y motivos, volver con mes y filtro, los errores (`401`, `5xx`, `404`) y «Reintentar» |
| Navegación y aviso | Componentes: `App` | «Mis gastos» desde el inicio; «Cancelar» vuelve al origen; el `201` lleva a la lista del periodo del gasto con los dos avisos; `401` al acceso. Los tests actuales del formulario y del aviso se adaptan a la lista como destino, que es el cambio que pide la spec modificada |
| Móvil y escritorio | `[MANUAL]` | A 360 px y en escritorio, sin desplazamiento horizontal, en la lista, el detalle y el inicio |

**Permisos (regla 6.6 y G-04).** Las dos rutas exigen sesión (`401`) y bloquean la contraseña temporal (`403 PASSWORD_CHANGE_REQUIRED`) con `requireSession`. El rol se prueba en `GET /expenses` (`scope=all` y `authorId`, miembro y responsable) y en `GET /expenses/{id}` (miembro ajeno `404`, responsable ajeno `200`).

**Determinismo.** Ningún test lee el reloj real ni sale a la red. Los tests de la interfaz que muestran horas fijan la zona del navegador: un fichero de preparación de Vitest (`test/setup-timezone.ts`, en `test.setupFiles` de `vite.config.ts`) asigna `process.env.TZ = "Europe/Madrid"` antes de cargar ningún módulo, y Node aplica ese cambio a `Intl`. La tarea RED de `dates.ts` comprueba que funciona en Windows y en CI con un caso a cada lado de la medianoche.

### Esquema de datos y dependencias

- **Prisma:** sin cambios en `schema.prisma` ni migraciones nuevas.
- **Dependencias:** ninguna nueva, ni en el backend ni en el frontend.
- **Comandos de producto:** ninguno nuevo.

## Risks / Trade-offs

- [Un responsable recibe `403` con `scope=all` hasta #26, aunque el contrato final se lo permite] → Está en la spec como comportamiento temporal y en el servicio con un comentario; #26 lo modifica con su propio escenario (D-78).
- [Recargar la página en la lista o el detalle vuelve al inicio] → Se acepta sin router (D-81); anotado en la propuesta.
- [«Mes anterior» sin tope deja navegar a meses anteriores a la instalación] → Muestran la lista vacía; saber el mes de inicio pediría un cambio de contrato que nadie ha pedido.
- [El mes en curso del navegador puede no coincidir con el de la instalación en la medianoche del cambio de mes] → Solo decide hasta dónde llega «Mes siguiente»; la lista de cualquier mes se puede pedir igualmente.
- [Fijar la zona con `process.env.TZ` en Vitest depende de que Node lo aplique en tiempo de ejecución] → Lo comprueba la primera tarea RED de fechas; si fallara, `instantLabel` recibe la zona como parámetro opcional y los tests de componentes la pasan, y se anota en `VALIDATION.md`.
- [Las listas sin paginar crecen con el tiempo] → D-41: unos cientos de gastos al mes como mucho, y la lista es de un mes y de una persona.

## Migration Plan

No hay migración ni cambio de datos. Se despliega con la PR; la vuelta atrás es revertirla.

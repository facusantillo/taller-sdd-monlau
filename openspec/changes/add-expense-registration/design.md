# Design

## Context

El motivo está en `proposal.md` (*Why*) y el comportamiento, en `specs/expenses/spec.md` y `specs/periods/spec.md`. Aquí se explica cómo se construye.

Lo que dejan S-01 y da forma a este diseño (rutas relativas a `src/backend/` salvo que se diga otra cosa):

- **Sesión y contraseña temporal (D-56, D-65):** `createApp` crea `requireSession`, que por defecto responde `403 PASSWORD_CHANGE_REQUIRED` a una contraseña temporal y deja `{ profile, tokenHash }` en `res.locals.session` (`currentSession(res)`). Toda ruta nueva se monta con esa instancia.
- **Validación (D-56, D-66):** `api/validation.ts` (`parseBody`) traduce un error de Zod a `400 VALIDATION_ERROR` con un detalle `{ field, code, message }` por campo: `REQUIRED` si falta o es `""`, `INVALID` en otro caso. `FieldError.code` ya admite códigos de reglas del dominio (`TOO_SHORT`, `SAME_AS_CURRENT`).
- **Reloj y calendario (regla 6.5, D-29):** el puerto `Clock` (`domain/clock.ts`), `SystemClock` en producción y `FixedClock` en los tests; `domain/calendar.ts` tiene `YearMonth`, `isYearMonth`, `monthOf(instant, timeZone)` y `previousMonth`. La zona llega en `config.timezone` (`APP_TIMEZONE`, `Europe/Madrid` por defecto) y hoy solo la usan la instalación y el mensaje de arranque.
- **Instalación (D-28, D-60):** la tabla `installation` tiene una sola fila con `startMonth`. Si existe una cuenta, existe la instalación: las cuentas solo se crean al instalar.
- **Tests:** `test/support/in-memory-repositories.ts` (`InMemoryStore` con `installation`) y `test/api/support.ts` (`testApp` con servicios que fallan si se alcanzan); los de integración usan su propio esquema (D-63).
- **Interfaz (D-64, D-69):** `App` elige la pantalla con una máquina de estados, sin router; `HomeScreen` ya muestra un aviso opcional (`notice`); `LoginScreen` y `ChangePasswordScreen` fijan el uso de `react-hook-form` con `zodResolver`; `app/api/client.ts` devuelve resultados con tipo y es el único que llama a la API (D-49).

Decisiones de `02-solution.md` que aplica este change: D-11, D-28, D-29, D-32, D-33 (evento `CREATED`), D-37, D-39 y D-41 (sin paginación, aquí sin efecto), más las reglas 6.5 (reloj inyectado), 6.6 (permisos en cada endpoint) y 6.7 (contrato), G-04, G-05, G-07 y G-08, y los riesgos RK-01, RK-10 y RK-12. Las decisiones propias continúan la numeración a partir de D-70.

## Goals / Non-Goals

**Goals:**

- Que todas las reglas del gasto (fechas, importe, categoría, concepto, periodo) vivan en `domain`, sin leer el reloj del sistema, para que S-03 las reutilice al editar.
- Que el gasto y su evento de creación se escriban juntos o no se escriba nada (D-33, G-07).
- Que la regla de asignación del periodo ya contemple meses cerrados, para que S-07 solo tenga que decir cuáles son.
- Un único punto de conversión entre euros y céntimos en la interfaz (RK-10).

**Non-Goals:**

- La forma de la lista y del detalle: la respuesta del alta fija la forma del gasto, pero `GET /expenses` y `GET /expenses/{id}` son de `add-my-expenses-list`.
- El orden entre un cierre y un alta simultáneos del mismo mes: no hay cierres hasta S-07 (ver *Risks*).
- Un router en la interfaz (D-75).

## Decisions

### D-70: Días del calendario como texto `AAAA-MM-DD` y «hoy» en la zona de la instalación

`domain/calendar.ts` gana un tipo `LocalDate` (`AAAA-MM-DD`) y estas funciones puras:

| Función | Qué hace |
|---|---|
| `isLocalDate(value)` | `true` si tiene la forma `AAAA-MM-DD` y el día existe (`2026-02-30` y `2026-13-01` no) |
| `localDateOf(instant, timeZone)` | El día del calendario de un instante en una zona, con `Intl.DateTimeFormat`, como `monthOf` |
| `addDays(date, days)` | Suma o resta días a un `LocalDate` |
| `monthOfDate(date)` | El `YearMonth` de un `LocalDate` (sus siete primeros caracteres) |
| `nextMonth(month)` | El mes siguiente, simétrico de `previousMonth` |

Por dentro, `isLocalDate` y `addDays` usan `Date.UTC`, que no depende de la zona del proceso. Ninguna lee el reloj: «hoy» es siempre `localDateOf(clock.now(), timeZone)` en `application`. Como `AAAA-MM-DD` ordena igual como texto que como fecha, comparar dos días es comparar dos cadenas.

- **Motivo:** D-29 dice que la fecha de un gasto es un día del calendario, sin hora. Un `Date` de JavaScript es un instante: guardarlo en memoria invita a desplazar el día según la zona del proceso. Con texto, el día no cambia en ninguna capa hasta la base de datos (D-73).
- **Alternativas descartadas:**
  - `Date` a medianoche UTC en todas las capas: funciona si nadie llama nunca a `getDate()` ni a `toLocaleDateString()`, y el error, cuando ocurre, solo se ve en los bordes.
  - Una librería de fechas (`date-fns-tz`, `luxon`) o `Temporal`: dependencia nueva para cinco funciones de pocas líneas; `Temporal` no está disponible por defecto en Node 24.
- **Riesgos:** errores de uno en los bordes (fin de mes, 90 y 91 días, cambio de año). Los cubren los tests de dominio con el reloj fijo de G-05 y los escenarios de la spec en la frontera de UTC con Madrid.

### D-71: Validación en dos pasos: forma en la API y reglas en el dominio

```ts
// domain/expenses.ts
export const CATEGORIES = ["MEALS_ALLOWANCE", "TRAVEL", "OFFICE_SUPPLIES", "CLIENT_MEALS", "OTHER"] as const;
export const AMOUNT_CENTS_MAX = 2_147_483_647; // límite del entero de 32 bits de la columna
export const CONCEPT_MAX_LENGTH = 200;
export const MAX_DATE_AGE_DAYS = 90;

export type ExpenseViolation =
  | { field: "date"; code: "INVALID" | "DATE_IN_FUTURE" | "DATE_TOO_OLD" }
  | { field: "amountCents"; code: "INVALID" | "AMOUNT_NOT_POSITIVE" }
  | { field: "category"; code: "UNKNOWN_CATEGORY" }
  | { field: "concept"; code: "REQUIRED" | "CONCEPT_LENGTH" };

export function checkExpenseData(
  data: { date: string; amountCents: number; category: string; concept: string },
  today: LocalDate,
): { ok: true; value: ExpenseData } | { ok: false; violations: ExpenseViolation[] };
```

1. **Forma (API, Zod con `parseBody`):** solo el tipo JSON de cada campo: `date`, `category` y `concept` son texto, y `amountCents` es un número. Lo que falta o es `""` da `REQUIRED`, y un tipo distinto (`"1250"`), `INVALID`. Si hay algún error de forma, se responde con esos detalles y no se aplican las reglas.
2. **Reglas (dominio, `checkExpenseData`):** con los cuatro campos del tipo correcto, comprueba todos a la vez y devuelve una violación por campo, en el orden `date`, `amountCents`, `category`, `concept`:
   - `date`: `INVALID` si no es `isLocalDate`; `DATE_IN_FUTURE` si es mayor que `today`; `DATE_TOO_OLD` si es menor que `addDays(today, -90)`. Exactamente 90 días se acepta.
   - `amountCents`: `INVALID` si no es un entero o supera `AMOUNT_CENTS_MAX`; `AMOUNT_NOT_POSITIVE` si es cero o negativo.
   - `category`: `UNKNOWN_CATEGORY` si no está en `CATEGORIES`.
   - `concept`: se recorta con `trim()`; vacío da `REQUIRED` y más de 200 caracteres (`length`), `CONCEPT_LENGTH`.
   - Si todo es válido, devuelve el gasto ya normalizado (`ExpenseData`, con el concepto recortado y la categoría con su tipo).
3. **Traducción (API):** `FieldError.code` admite los códigos de `ExpenseViolation`, y `api/expenses.ts` pone el mensaje en español de cada uno:

| Campo y código | Mensaje |
|---|---|
| `date` `REQUIRED` / `INVALID` | «Indica la fecha del gasto.» / «La fecha debe ser un día válido con la forma AAAA-MM-DD.» |
| `date` `DATE_IN_FUTURE` / `DATE_TOO_OLD` | «La fecha no puede ser posterior a hoy.» / «La fecha no puede tener más de 90 días.» |
| `amountCents` `REQUIRED` / `INVALID` | «Indica el importe.» / «El importe debe ser un número entero de céntimos no mayor que 2147483647.» |
| `amountCents` `AMOUNT_NOT_POSITIVE` | «El importe tiene que ser mayor que cero.» |
| `category` `REQUIRED` / `UNKNOWN_CATEGORY` | «Elige una categoría.» / «La categoría no está en la lista.» |
| `concept` `REQUIRED` / `INVALID` / `CONCEPT_LENGTH` | «Escribe el concepto.» / «El concepto debe ser un texto.» / «El concepto admite como máximo 200 caracteres.» |

- **Motivo:** sigue D-66: la forma es de HTTP y las reglas son del negocio (D-06 a D-09), y `add-pending-expense-correction` las reutilizará al editar contando desde el día de la edición (D-11). Que el dominio compruebe los cuatro campos a la vez permite informar de todos los errores de una sola vez (escenario «Varios datos no válidos a la vez»).
- **Alternativas descartadas:**
  - Todo en el esquema de Zod de la API (`.int().positive().max()`, `refine` para la fecha): las reglas quedarían en la capa HTTP, la de la fecha necesitaría el reloj dentro del esquema, y S-03 tendría que copiarlas.
  - Un `.trim()` de Zod en la API para el concepto: `parseBody` decide entre `REQUIRED` e `INVALID` mirando el valor original, así que `"   "` saldría `INVALID` y no `REQUIRED`, como ha decidido la persona.
- **Riesgos:** un cuerpo con un error de forma y otro de regla solo informa del de forma. Se acepta: la interfaz nunca envía tipos incorrectos, y los dos pasos quedan documentados en el comentario de `api/expenses.ts`.

### D-72: El periodo lo asigna el dominio a partir de los meses abiertos

```ts
// domain/periods.ts
export interface PeriodState {
  startMonth: YearMonth;
  /** Meses con cierre. Vacío hasta S-07. */
  closedMonths: ReadonlySet<YearMonth>;
}
export interface PeriodRepository {
  state(): Promise<PeriodState>;
}
export function isOpen(month: YearMonth, state: PeriodState): boolean; // no anterior al inicio y sin cierre
export function assignPeriod(date: LocalDate, state: PeriodState): YearMonth;
```

`assignPeriod` empieza en el mayor entre `monthOfDate(date)` y `startMonth` y avanza con `nextMonth` mientras el mes esté cerrado. `PrismaPeriodRepository.state()` lee `startMonth` de la fila de la instalación y devuelve `closedMonths` vacío, porque la tabla de cierres no existe hasta S-07. Si no hay fila de instalación, lanza un error (`500`): con una sesión válida no puede pasar.

- **Motivo:** RF-03 y D-35. La regla completa («el primer mes abierto») queda escrita y probada ya, también con meses cerrados en los tests de dominio; S-07 solo cambia el repositorio para leer los cierres.
- **Alternativas descartadas:**
  - `max(monthOfDate(date), startMonth)` sin el concepto de meses cerrados: correcto hoy, pero S-07 tendría que reescribir la regla y sus tests.
  - Leer el mes de inicio con un método nuevo en `InstallationRepository`: mezcla la instalación (un comando de una vez) con una consulta de cada alta; `PeriodRepository` es el sitio al que llegarán los cierres.
- **Riesgos:** `closedMonths` siempre vacío en producción puede parecer código muerto; queda documentado en el puerto y en el repositorio.

### D-73: El gasto y su evento de creación en una transacción

Esquema de Prisma nuevo (migración `add_expenses`, generada con `npm run db:migrate:dev -- --name add_expenses`):

```prisma
enum ExpenseCategory { MEALS_ALLOWANCE TRAVEL OFFICE_SUPPLIES CLIENT_MEALS OTHER }
enum ExpenseStatus { PENDING APPROVED REJECTED }
enum ExpenseEventType { CREATED APPROVED REJECTED REVERTED }

model Expense {
  id          String          @id @default(uuid()) @db.Uuid
  authorId    String          @db.Uuid
  author      User            @relation(fields: [authorId], references: [id], onDelete: Restrict)
  date        DateTime        @db.Date
  amountCents Int
  category    ExpenseCategory
  concept     String          @db.VarChar(200)
  period      String          @db.Char(7)
  status      ExpenseStatus
  createdAt   DateTime        @db.Timestamptz(3)
  updatedAt   DateTime        @db.Timestamptz(3)
  events      ExpenseEvent[]
  @@index([authorId, period])
  @@index([period, status])
  @@map("expenses")
}

model ExpenseEvent {
  id        String           @id @default(uuid()) @db.Uuid
  expenseId String           @db.Uuid
  expense   Expense          @relation(fields: [expenseId], references: [id], onDelete: Cascade)
  type      ExpenseEventType
  actorId   String           @db.Uuid
  actor     User             @relation(fields: [actorId], references: [id], onDelete: Restrict)
  at        DateTime         @db.Timestamptz(3)
  reason    String?          @db.VarChar(500)
  @@index([expenseId, at])
  @@map("expense_events")
}
```

`User` gana las relaciones inversas. El puerto, en `domain/expenses.ts`:

```ts
export interface ExpenseRepository {
  /** En una transacción: crea el gasto Pendiente y su evento CREATED con la autora y el mismo instante. */
  create(input: NewExpense): Promise<Expense>;
}
```

`NewExpense` lleva `authorId`, los datos ya validados, `period` y `createdAt`; `Expense` añade `id`, `status` y `author: { id, name }`. `PrismaExpenseRepository.create` usa una escritura anidada (`expense.create` con `events: { create: ... }` e `include: { author }`), que Prisma ejecuta en una sola transacción.

- **Fecha:** `@db.Date` guarda el día sin hora. La conversión solo ocurre en el repositorio: al escribir, `new Date(\`${date}T00:00:00Z\`)`; al leer, `toISOString().slice(0, 10)`. Las dos son en UTC, así que no dependen de la zona del proceso.
- **Instante:** `createdAt`, `updatedAt` y el `at` del evento son el mismo `clock.now()` que pasa `application`, para que los tests sean deterministas y el evento coincida con el alta.
- **Borrado:** `onDelete: Cascade` en el evento prepara D-34 (borrar un Pendiente borra su historial) para S-03; el autor y el actor usan `Restrict`, porque las cuentas nunca se borran (D-23).
- **`updatedAt`** se escribe a mano en lugar de con `@updatedAt`, para que siga al reloj inyectado.

- **Motivo:** D-33 y G-07: el estado guardado (`PENDING`) y el último evento (`CREATED`) coinciden porque nacen juntos.
- **Alternativas descartadas:**
  - Dos llamadas al repositorio (crear el gasto y después el evento): un fallo entre las dos deja un gasto sin historial.
  - Sin tabla de eventos hasta S-04: el evento `CREATED` es parte de S-02 (D-33), y la tabla y sus tipos se fijan una vez.
  - `amountCents` como `BigInt`: decidido por la persona el límite técnico del entero de 32 bits (D-71).
- **Riesgos:** la conversión del día con `Date` es el punto clásico de error. La cubre el test de integración con fechas de fin y principio de mes y de año, que compara como texto el día leído de vuelta con el escrito.

### D-74: Servicio de aplicación y endpoint `POST /api/v1/expenses`

Piezas nuevas (rutas relativas a `src/backend/`):

| Capa | Piezas |
|---|---|
| `domain/` | `calendar.ts` (D-70); `expenses.ts` (D-71, D-73); `periods.ts` (D-72) |
| `application/` | `register-expense.ts` (`createRegisterExpense({ expenses, periods, clock, timeZone })`) |
| `infrastructure/prisma/` | `expense-repository.ts`, `period-repository.ts` |
| `api/` | `expenses.ts` (`expensesRouter`); `FieldError.code` admite los códigos de `ExpenseViolation` |
| Raíz | `main.ts` cablea el servicio con `config.timezone`; `createApp` recibe `registerExpense` en `AppDependencies` y monta el router con `requireSession` (por defecto, D-65) |

```mermaid
sequenceDiagram
    participant UI as frontend (ExpenseFormScreen)
    participant MW as api (requireSession)
    participant API as api (expenses.ts)
    participant APP as application (registerExpense)
    participant DOM as domain (checkExpenseData, assignPeriod)
    participant PER as PeriodRepository
    participant REP as ExpenseRepository

    UI->>MW: POST /api/v1/expenses { date, amountCents, category, concept }
    MW->>MW: sin sesión 401, contraseña temporal 403
    MW->>API: perfil en res.locals
    API->>API: Zod: tipos, si no 400 (REQUIRED / INVALID)
    API->>APP: registerExpense({ authorId: perfil.id, data })
    APP->>APP: today = localDateOf(clock.now(), timeZone)
    APP->>DOM: checkExpenseData(data, today)
    alt violaciones
        APP-->>API: invalid, violaciones
        API-->>UI: 400 VALIDATION_ERROR, un detalle por campo
    else válido
        APP->>PER: state()
        APP->>DOM: assignPeriod(date, state)
        APP->>REP: create({ authorId, ...datos, period, createdAt: now })
        REP-->>APP: gasto con autor
        APP-->>API: ok, gasto
        API-->>UI: 201 { id, date, amountCents, category, concept, period, status, author, createdAt }
    end
```

- **Resultado del servicio:** `{ kind: "ok"; expense } | { kind: "invalid"; violations }`.
- **Autoría:** el `authorId` sale siempre de la sesión. El esquema de Zod es un objeto que descarta las claves desconocidas, así que `authorId`, `period` o `status` del cuerpo nunca llegan al servicio.
- **Respuesta:** `createdAt` en ISO 8601 (`toISOString()`), `date` y `period` como texto. La forma se escribe en una función `toExpenseResponse` en `api/expenses.ts`, que reutilizarán la lista y el detalle.
- **Motivo:** el mismo patrón de capas que `login` y `change-password`, y el reloj y la zona inyectados (regla 6.5).
- **Alternativas descartadas:** calcular «hoy» en la API y pasarlo al servicio: la regla de qué es «hoy» (D-29) es de la aplicación, y así los tests del servicio la cubren con el reloj fijo.
- **Riesgos:** ninguno nuevo; los permisos los da `requireSession` y se prueban en el endpoint (G-04).

### D-75: Interfaz: formulario de alta sin router, con un único punto de conversión de euros

`App` añade un estado a la máquina de D-64 y D-69:

```mermaid
stateDiagram-v2
    home --> newExpense: Apuntar gasto
    newExpense --> home: Cancelar
    newExpense --> home: 201 (aviso del gasto apuntado)
    newExpense --> login: 401
    newExpense --> newExpense: 400 o fallo (errores en el formulario)
```

Piezas nuevas en `src/frontend/app/`:

| Pieza | Qué hace |
|---|---|
| `money.ts` | `parseEuros(text)` → `{ ok: true, cents }` o `{ ok: false, reason: "FORMAT" \| "TOO_MANY_DECIMALS" \| "NOT_POSITIVE" \| "TOO_LARGE" }`; `formatEuros(cents)` → `12,50 €`. Único punto de conversión (RK-10): trabaja con texto y enteros, nunca con `parseFloat` |
| `categories.ts` | Códigos y etiquetas en español de las cinco categorías, en el orden de la spec |
| `dates.ts` | `todayInBrowser()` (día local del navegador, `AAAA-MM-DD`) y `monthLabel("2026-12")` → «diciembre de 2026» |
| `ExpenseFormScreen.tsx` | El formulario con `react-hook-form` y `zodResolver`; el esquema usa `parseEuros` para el importe |
| `api/client.ts` | `registerExpense(data)` con los resultados `ok` (con el gasto), `invalid` (con los códigos por campo), `unauthenticated` y `unavailable` |
| `HomeScreen.tsx` | Gana el botón «Apuntar gasto» (principal), antes de «Cambiar contraseña» |

- **`parseEuros`:** acepta `^\d+([.,]\d{1,2})?$` tras quitar espacios al principio y al final. Con un separador y tres o más decimales (`12,505`, `1.234`) da `TOO_MANY_DECIMALS`; cualquier otra cosa (`1.234,50`, `-12`, `12 €`, `doce`) da `FORMAT`. Los céntimos se calculan con la parte entera y la decimal rellenada a dos cifras, sin coma flotante.
- **Campos:** la fecha es `type="date"` con `max` en el día del navegador; el importe, `type="text"` con `inputMode="decimal"`, para que el móvil saque el teclado numérico y se pueda escribir la coma; la categoría, un `select` con una primera opción vacía «Elige una categoría»; el concepto, un `input` de texto sin `maxLength`, para que el mensaje de 200 caracteres se vea en lugar de cortar lo escrito.
- **Errores de la API:** el cliente entrega los códigos por campo; la pantalla elige sus propios mensajes (D-37) y los pone con `setError` de `react-hook-form` junto a cada campo, sin borrar lo escrito.
- **Aviso:** `App` vuelve al inicio con el `notice` de D-69, construido con `formatEuros`, la etiqueta de la categoría y `monthLabel`. Si `monthOfDate(date)` no es `period`, añade « (su fecha es de noviembre de 2026)».
- **Resultado `403 PASSWORD_CHANGE_REQUIRED`:** el cliente lo trata como `unavailable`, como en D-69: desde la interfaz no se llega al formulario con contraseña temporal.

- **Motivo:** D-24 (30 segundos) y RF-24: un solo paso, la fecha ya puesta y el teclado adecuado en el móvil. La máquina de estados sigue bastando para una pantalla más, así que no entra React Router (sin dependencia nueva); `add-my-expenses-list` volverá a valorarlo cuando haya lista y detalle.
- **Alternativas descartadas:**
  - `type="number"` para el importe: en muchos navegadores en español no admite la coma y acepta `1e3`.
  - Convertir con `Math.round(parseFloat(text.replace(",", ".")) * 100)`: funciona en casi todos los casos, pero acepta `12.505` y `1e3`, justo lo que RK-10 quiere evitar.
  - Comprobar en la interfaz la fecha futura y los 90 días: la interfaz no sabe qué día es en la zona de la instalación (decidido por la persona); la API decide y la interfaz muestra su error.
- **Riesgos:** quien esté por delante de la zona de la instalación pasada la medianoche verá la fecha de su navegador rechazada como futura; el mensaje lo explica y basta con cambiarla. `monthLabel` depende de que el navegador tenga los nombres de los meses en español (`Intl`), presentes en todos los navegadores actuales y en Node para los tests.

### Puntos de test

| Comportamiento (spec) | Punto de test | Cómo se observa |
|---|---|---|
| Días del calendario (D-70) | Dominio: `calendar.ts` | `isLocalDate` con `2026-02-28`, `2026-02-29`, `2028-02-29`, `2026-02-30`, `2026-13-01` y formas no válidas; `localDateOf` a ambos lados de la medianoche de Madrid en verano, en invierno y en fin de año; `addDays` cruzando meses, años y bisiestos; `nextMonth` en diciembre |
| Validación de los datos del gasto y fecha desde hoy | Dominio: `checkExpenseData` con `today` fijo | Cada código de la spec; hoy y mañana; 90 y 91 días; importe `0`, `-500`, `12.5`, `2147483647` y `2147483648`; las cinco categorías y una desconocida; concepto `""`, `"   "`, 200, 201 y 200 rodeado de espacios; cuatro violaciones a la vez en orden |
| Asignación del periodo contable | Dominio: `assignPeriod` | Antes del inicio, en el inicio y después; y, con `closedMonths` no vacío, que salta los meses cerrados consecutivos |
| Apuntar un gasto, historial y fecha en la zona de la instalación | Aplicación: `createRegisterExpense` con repositorios en memoria y `FixedClock` | `ok` guarda el gasto con la autora, el periodo, `PENDING` y un único evento `CREATED` con la autora y `clock.now()`; `invalid` no guarda nada; los dos escenarios de la frontera de UTC con `Europe/Madrid` |
| Apuntar, validación, permisos y periodo por HTTP | Endpoint: supertest sobre `createApp` con el servicio real, repositorios en memoria y `FixedClock` | Los escenarios de las specs de `expenses` (API) y `periods`: `201` con la forma completa, claves del cuerpo ignoradas, concepto recortado, cada `400` con su detalle, `{}` con cuatro `REQUIRED`, `401` sin sesión y `403 PASSWORD_CHANGE_REQUIRED` con contraseña temporal sin crear nada |
| Persistencia | Integración: `PrismaExpenseRepository` y `PrismaPeriodRepository` en su esquema (D-63) | El gasto y su evento se guardan juntos con el mismo instante; el día `2026-11-30` y el `2027-01-01` se leen de vuelta iguales; el autor vuelve con su nombre; `state()` devuelve el `startMonth` de la instalación y ningún mes cerrado |
| Importe en euros | Unidad: `money.ts` | Cada formato aceptado y rechazado de la spec con su `reason`; `0,10`, `19,99`, `1234,56`; `21474836,47` y `21474836,48`; `formatEuros` de `1250`, `10` y `123456` |
| Etiquetas de meses | Unidad: `dates.ts` | `monthLabel` de enero y diciembre; `todayInBrowser` con el reloj del navegador fijado (`vi.setSystemTime`) |
| Cliente de la API | `app/api/client.ts` con `fetch` simulado | `registerExpense` devuelve `ok` con `201`, `invalid` con los códigos por campo con `400`, `unauthenticated` con `401` y `unavailable` con `403`, `5xx` o fallo de red |
| Formulario, aviso y estados de `App` | Componentes con Testing Library, user-event, `fetch` simulado y reloj del navegador fijado | Los escenarios de los tres requisitos de interfaz: fecha propuesta, cinco etiquetas, cuerpo enviado, botón desactivado mientras envía, «Cancelar» sin llamada, mensajes del formulario sin llamada, errores de la API junto a su campo sin perder lo escrito, `401` hacia el acceso, fallo con su mensaje, y los dos avisos en el inicio |
| Móvil y escritorio, 30 segundos | `[MANUAL]` | A 360 px y en escritorio, sin desplazamiento horizontal, con el teclado decimal en el móvil emulado; tiempo de apuntar un gasto con la sesión iniciada (S-02-G3) |

**Permisos (regla 6.6 y G-04).** `POST /api/v1/expenses` exige sesión (`401`) y bloquea la contraseña temporal (`403 PASSWORD_CHANGE_REQUIRED`). Cualquier rol puede llamarla, así que no hay escenario de rol insuficiente; la autoría no se puede elegir, y el escenario «Autor, periodo y estado los pone el sistema» prueba que un `authorId` ajeno se ignora.

**Determinismo.** El servicio recibe el reloj y la zona; la interfaz fija el reloj del navegador en sus tests. Ningún test unitario, de servicio, de endpoint ni de componente lee el reloj real ni sale a la red.

### Esquema de datos y dependencias

- **Prisma:** los modelos `Expense` y `ExpenseEvent` y los enums `ExpenseCategory`, `ExpenseStatus` y `ExpenseEventType` de D-73, más las relaciones inversas en `User`. Migración nueva `add_expenses`, generada con `npm run db:migrate:dev -- --name add_expenses` y nunca editada a mano; después, `npm run db:generate`.
- **Dependencias:** ninguna nueva, ni en el backend ni en el frontend.
- **Comandos de producto:** ninguno nuevo.

## Risks / Trade-offs

- [Un cierre de mes y un alta simultáneos podrían dejar un gasto en un mes recién cerrado] → No existe el cierre hasta S-07; `add-period-close` decide cómo serializarlos (D-36). Queda anotado aquí para ese change.
- [La fecha propuesta por el navegador puede no ser «hoy» en la zona de la instalación] → Solo es un valor inicial; la API decide y la interfaz explica el error (decidido por la persona).
- [Un cuerpo con errores de forma y de regla solo informa de los de forma] → La interfaz nunca envía tipos incorrectos; documentado en `api/expenses.ts` (D-71).
- [La conversión del día en la base de datos puede desplazarlo] → Conversión solo en el repositorio y en UTC, con test de integración en los bordes de mes (D-73).
- [`PeriodRepository` devuelve siempre `closedMonths` vacío] → Es el punto que S-07 completa; la regla ya está probada con meses cerrados (D-72).
- [Dos pulsaciones rápidas pueden apuntar el mismo gasto dos veces] → El botón se desactiva mientras envía; un duplicado se puede borrar desde S-03.

## Migration Plan

La migración `add_expenses` solo crea tablas y tipos nuevos; no toca `users`, `sessions` ni `installation`. Se aplica con `npm run db:migrate` (o al arrancar con `npm run dev`). La vuelta atrás es revertir la PR y, en una base de datos que ya la aplicó, borrar las tablas `expenses` y `expense_events` y sus tipos con una migración nueva, nunca editando la existente.

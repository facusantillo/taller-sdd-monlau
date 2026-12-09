# Design

## Context

Ver `proposal.md` (*Why*). El estado de partida:

- `GET /api/v1/expenses` ya acepta `scope` y `authorId` en la consulta (D-77, D-78). `createListExpenses` responde `forbidden` a cualquier rol con `scope=all` o con `authorId`, y siempre lista por `viewer.id`.
- `ExpenseListFilter.authorId` es obligatorio. `PrismaExpenseRepository.list` filtra siempre por autor y aprovecha el índice `(authorId, period)`. El índice `(period, status)` ya existe y sirve a la lista del equipo de un periodo.
- `requireManager` (D-90) responde `403 FORBIDDEN` a un miembro antes de mirar nada. Ya lo usan `approve` y `reject`.
- En la interfaz, `App` elige la pantalla sin router (D-64, D-69). `ExpenseDetailScreen` ya ofrece «Aprobar» y «Rechazar» a un responsable sobre un gasto Pendiente ajeno (D-95). El detalle y la edición vuelven a «Mis gastos» con un `ListPlace` (mes y estado) (D-81, D-88).
- `listMyExpenses` del cliente solo pide `period` y `status`.

Este change aplica D-05, D-20, D-21, D-37 y D-41 de `02-solution.md`, y conserva D-77 a D-79 (lista), D-81 (lugar de la lista) y D-90 (`requireManager`).

## Goals / Non-Goals

**Goals:**

- Abrir la lista existente a los responsables sin una ruta nueva para listar, reutilizando la forma, el orden y la validación de D-77 a D-79.
- El recuento de Pendientes ajenos en una sola consulta `COUNT`, sin traer filas.
- Que el lugar de «Gastos del equipo» (modo, mes, estado, persona y opciones de persona) sobreviva al ir al detalle o a la edición y volver.

**Non-Goals:**

- Refactorizar «Mis gastos» para compartir componente con «Gastos del equipo» más allá de las piezas que ya son comunes (fechas, importes, etiquetas de estado y de categoría).
- Índices nuevos: el volumen previsto (D-41) no los necesita.

## Decisions

### D-96: El filtro de la lista con autor opcional

`ExpenseListFilter.authorId` pasa a ser opcional: sin él, `list` devuelve los gastos de todo el equipo con el mismo `period`, `status` y orden (fecha descendente, `createdAt` descendente e `id`, D-79). `PrismaExpenseRepository.list` solo añade `authorId` al `where` si viene; `InMemoryExpenseRepository` hace lo mismo.

- **Motivo:** una sola consulta y un solo orden para las dos listas, así que la lista del equipo no puede ordenar distinto que la propia.
- **Alternativas descartadas:** un método `listAll` aparte, que duplica el orden y la conversión de filas. Un `scope` dentro del puerto, que es una regla de permisos y no de persistencia.
- **Riesgos:** que un servicio llame a `list` sin autor por error y exponga gastos ajenos. Mitigación: solo `createListExpenses` lo hace, después de comprobar el rol (D-97), y lo cubren tests de aplicación y de endpoint con un miembro.

### D-97: `createListExpenses` decide el ámbito

El servicio recibe `scope: "mine" | "all"` ya resuelto por la API (D-98) y `authorId` opcional:

- `scope: "mine"`: `list({ authorId: viewer.id, period, status })`, como hoy.
- `scope: "all"` con un miembro: `forbidden`.
- `scope: "all"` con un responsable: `list({ authorId, period, status })`, con `authorId` el de la consulta o ninguno.

El caso «`authorId` con `scope: "mine"`» ya no llega al servicio, porque la API lo responde con `400` (D-98). El tipo de entrada lo excluye.

- **Motivo:** la regla de D-21 queda en la capa de aplicación, probada sin HTTP, como la comprobación de rol de `decideExpense` (D-92).
- **Alternativas descartadas:** montar `requireManager` en la ruta de la lista, que no sirve porque la misma ruta atiende a miembros con `scope=mine`. Comprobar el rol solo en el handler, con lo que la regla quedaría sin test de aplicación.
- **Riesgos:** ninguno nuevo.

### D-98: La consulta de la lista con `authorId`

En `api/expenses.ts`, `listQuery` cambia así:

- `authorId: z.uuid().optional()`. Si no es un UUID, da `INVALID`.
- En el `superRefine`, `authorId` con `scope === "mine"` añade un fallo `INVALID` en `authorId`. Sin `scope`, no hay fallo.
- El handler resuelve el ámbito: `scope ?? (authorId !== undefined ? "all" : "mine")`.

`LIST_QUERY_MESSAGES.authorId` tiene un único mensaje para `INVALID`, que sirve para los dos casos: «authorId debe ser el id de una persona y no se combina con scope=mine.». `parseBody` elige el código según si el campo falta o no, y da un mensaje por código y campo. `authorId` nunca da `REQUIRED`, pero la entrada se rellena con el mismo texto para que el tipo `FieldMessages` se cumpla.

El orden no cambia (D-77): primero la forma (`400`), después el permiso (`403`). Un miembro con `authorId=abc` recibe `400`.

- **Motivo:** el contrato aprobado en la propuesta, y un `authorId` mal formado no llega a Prisma, donde la columna UUID lanzaría un error.
- **Alternativas descartadas:** tratar un `authorId` mal formado como lista vacía, que oculta errores del cliente. Responder `403` antes que `400` a un miembro, que rompería el orden de D-77.
- **Riesgos:** que el mensaje no distinga los dos casos. Lo asumo: el cliente nunca los provoca, y distinguirlos obligaría a cambiar `parseBody` para todas las rutas. El test de endpoint comprueba el mensaje en los dos casos.

### D-99: El recuento `countPendingForReview`

Se añade al puerto `ExpenseRepository` el método `countPendingExcept(authorId: string): Promise<number>`, que cuenta los gastos `PENDING` de cualquier periodo cuyo autor no es `authorId`:

- En Prisma: `expense.count({ where: { status: "PENDING", authorId: { not: authorId } } })`.
- En memoria: un filtro sobre `store.expenses`.

El servicio nuevo `application/count-pending-for-review.ts`, con `createCountPendingForReview({ expenses })`, recibe `{ viewer }` y devuelve:

- `{ kind: "forbidden" }` si `viewer.role` no es `MANAGER`, como defensa en profundidad, igual que D-92.
- Si no, `{ kind: "ok", count }`.

- **Motivo:** un `COUNT` en la base no trae filas. La exclusión del autor es la regla de D-20 que pide el gate S-04-G1, y vive en un sitio probado por la aplicación, el endpoint y la integración.
- **Alternativas descartadas:**
  - Contar con `list` sin periodo y filtrar en memoria: trae todas las filas de Pendientes.
  - Un índice nuevo `(status)`: necesitaría una migración, y con unos cientos de gastos al mes (D-41) un recorrido secuencial es inmediato.
- **Riesgos:** si el volumen crece mucho, el `COUNT` sin índice se vuelve lento. Lo cubre el mismo plan de D-41: un change posterior.

### D-100: La ruta `GET /api/v1/expenses/pending-count`

Se registra en `expensesRouter` antes que `GET /expenses/:id`, con `requireSession` y `requireManager`. Responde `200 { count }` y no lee la consulta. Un `forbidden` del servicio, que no llega a darse detrás de `requireManager`, se responde con `sendManagersOnly`.

```mermaid
sequenceDiagram
    participant UI as HomeScreen (responsable)
    participant API as GET /expenses/pending-count
    participant APP as countPendingForReview
    participant DB as ExpenseRepository
    UI->>API: al mostrarse el inicio
    API->>API: requireSession (401 / 403 PASSWORD_CHANGE_REQUIRED)
    API->>API: requireManager (403 FORBIDDEN a un miembro)
    API->>APP: { viewer }
    APP->>DB: countPendingExcept(viewer.id)
    DB-->>APP: N
    APP-->>API: { kind: "ok", count: N }
    API-->>UI: 200 { count: N }
```

- **Motivo:** Express resuelve las rutas en orden. Registrada después, `pending-count` caería en `/:id`, que la respondería con `404` por no ser un UUID.
- **Alternativas descartadas:** `/api/v1/reviews/pending-count`, un prefijo nuevo para una sola ruta, cuando la persona eligió la ruta bajo `/expenses`.
- **Riesgos:** que alguien reordene las rutas. Mitigación: el test de endpoint del `200` falla con `404`.

### D-101: Cliente de la API

- `listMyExpenses` pasa a ser `listExpenses({ scope?, period?, status?, authorId? })`. Solo añade a la consulta los parámetros que vienen y, como hoy, trata un `403` como `unavailable`. «Mis gastos» lo llama sin `scope`, así que su petición no cambia.
- La función nueva `getPendingCount()` devuelve `{ kind: "ok", count }`, `{ kind: "unauthenticated" }` para un `401` y `{ kind: "unavailable" }` para cualquier otra respuesta o si no hay respuesta.

- **Motivo:** una sola función para la misma ruta, y los tests de «Mis gastos» siguen comprobando la misma URL.
- **Alternativas descartadas:** una función `listTeamExpenses` aparte, que duplica el envío y la lectura de la respuesta.
- **Riesgos:** que cambie la URL que pide «Mis gastos». Mitigación: los tests existentes del cliente y de `MyExpensesScreen` comprueban la URL exacta.

### D-102: El lugar de «Gastos del equipo» y la vuelta desde el detalle

`TeamExpensesScreen` es una pantalla controlada, como `MyExpensesScreen` (D-81). `App` guarda su lugar:

```ts
type TeamPlace =
  | { mode: "pending-all"; person: PersonFilter }
  | { mode: "month"; month: string; status: StatusFilter; person: PersonFilter };
type PersonFilter = { authorId: undefined } | { authorId: string; people: Person[] };
```

- Con «Todas», las opciones de «Persona» salen de la lista recién cargada: sus autores sin repetir, ordenados con `localeCompare(…, "es")`.
- Al elegir una persona, el lugar guarda esas opciones en `people`. Así siguen disponibles en la lista filtrada y al volver del detalle, que monta la pantalla de nuevo.
- Cambiar de mes, de estado o de modo crea un lugar con `{ authorId: undefined }`.
- En «Pendientes de todos los meses», elegir otro estado pasa a `{ mode: "month", month: currentMonthInBrowser(), status }`. El botón «Pendientes de todos los meses» vuelve a `{ mode: "pending-all" }`.
- El origen del detalle y de la edición pasa de `place: ListPlace` a `back: { screen: "my-expenses"; place: ListPlace } | { screen: "team-expenses"; place: TeamPlace }`. «Volver a la lista», borrar y la vuelta de la edición usan ese `back`.
- `HomeScreen` recibe `onTeamExpenses`. Si el perfil es de un responsable, pide `getPendingCount()` al montarse y muestra el texto según D-103. Cada vez que `App` muestra el inicio lo monta de nuevo, así que el recuento se pide otra vez.

```mermaid
stateDiagram-v2
    [*] --> Inicio
    Inicio --> PendientesTodos: «Gastos del equipo» (responsable)
    PendientesTodos --> PorMes: Estado ≠ «Pendientes» (mes en curso)
    PorMes --> PendientesTodos: «Pendientes de todos los meses»
    PorMes --> PorMes: mes, estado o persona
    PendientesTodos --> Detalle: tocar un gasto
    PorMes --> Detalle: tocar un gasto
    Detalle --> PendientesTodos: «Volver a la lista» (mismo lugar)
    Detalle --> PorMes: «Volver a la lista» (mismo lugar)
    Detalle --> Edicion: «Editar» (gasto propio)
    Edicion --> Detalle
    PendientesTodos --> Inicio: «Volver al inicio»
    PorMes --> Inicio: «Volver al inicio»
```

- **Motivo:** el mismo patrón de lugar controlado por `App` que ya funciona en «Mis gastos». Guardar las opciones en el lugar evita una segunda petición sin `authorId` solo para rellenar el selector.
- **Alternativas descartadas:**
  - Pedir siempre dos listas, con y sin `authorId`: el doble de peticiones.
  - Conservar la persona al cambiar de mes: sus opciones quedarían desfasadas, y esa regla no la decidió nadie.
  - Un router con direcciones propias: fuera de alcance (`proposal.md`).
- **Riesgos:** que una persona elegida deje de tener gastos tras decidir y la lista filtrada quede vacía. Es correcto: muestra el texto de filtros vacíos y «Persona» conserva sus opciones.

### D-103: Textos de «Gastos del equipo» y del contador

| Dónde | Texto |
|---|---|
| Título por mes / pendientes | «Gastos del equipo» y, en el modo sin mes, el subtítulo «Pendientes de todos los meses» |
| Marca de gasto propio | «Tuyo» |
| Periodo en el modo sin mes | el nombre del mes con `monthLabel`, por ejemplo «diciembre de 2026» |
| Vacío, sin mes | «No hay gastos Pendientes en el equipo.» |
| Vacío, mes sin filtros | «No hay gastos del equipo en {mes}.» |
| Vacío, mes con filtros | «No hay gastos con esos filtros en {mes}.» |
| Cargando | «Cargando los gastos del equipo…» |
| Error de la lista | «No se han podido cargar los gastos del equipo.» y «Reintentar» |
| Contador | «{N} gastos esperan tu decisión.», «1 gasto espera tu decisión.», «Ningún gasto espera tu decisión.» |
| Error del contador | «No se ha podido saber cuántos gastos esperan tu decisión.» |

Mientras el recuento carga, el inicio no muestra ningún texto de contador, pero sí el botón «Gastos del equipo».

- **Motivo:** son los textos de las specs, reunidos para que los tests de componentes los comprueben literalmente.
- **Alternativas descartadas:** un texto de carga para el contador, que parpadea en cada vuelta al inicio.
- **Riesgos:** ninguno.

### Puntos de test

| Comportamiento | Dónde se observa | Fichero |
|---|---|---|
| `scope` resuelto: `mine`, `all` de un responsable con y sin autor, `forbidden` a un miembro (D-97) | Servicio de aplicación, con repositorios en memoria | `src/backend/test/application/list-expenses.test.ts` |
| El recuento excluye los propios y los decididos, cuenta todos los periodos y da `forbidden` a un miembro (D-99) | Servicio de aplicación | `src/backend/test/application/count-pending-for-review.test.ts` |
| La lista del equipo, `authorId`, la validación, el orden de errores y los permisos | Endpoint con supertest sobre `createApp` | `src/backend/test/api/expenses-list.test.ts` |
| `pending-count`: `200`, `401`, `403 PASSWORD_CHANGE_REQUIRED`, `403 FORBIDDEN` y parámetros ignorados (gate S-04-G1) | Endpoint | `src/backend/test/api/expenses-pending-count.test.ts` |
| `list` sin autor y `countPendingExcept` contra PostgreSQL | Integración | `src/backend/test/integration/prisma-expense-repositories.test.ts` |
| URL de `listExpenses` y resultados de `getPendingCount` | Cliente con `fetch` simulado | `src/frontend/test/client-expenses-read.test.ts` y `src/frontend/test/client-expenses-review.test.ts` |
| El contador y el botón, o su ausencia para un miembro | Componente | `src/frontend/test/HomeScreen.test.tsx` |
| Modos, filtros, «Persona», marca «Tuyo», vacíos y errores | Componente | `src/frontend/test/TeamExpensesScreen.test.tsx` |
| Inicio → equipo → detalle → decidir → volver, y el recuento pedido de nuevo | `App` con el cliente simulado | `src/frontend/test/App-team-expenses.test.tsx` |

### Esquema de datos y dependencias

- **Prisma:** sin cambios de esquema ni migraciones (G-08 no aplica).
- **Dependencias:** ninguna nueva.

## Risks / Trade-offs

- [El contador no se actualiza solo mientras el inicio está abierto] → La persona lo decidió así: se pide cada vez que se muestra el inicio, y el detalle ya responde `409 INVALID_STATE` si otra persona decidió antes.
- [El filtro «Persona» solo ofrece a quien tiene gastos en la lista cargada] → Es lo que decidió la persona hasta que llegue `GET /api/v1/users` en S-05.
- [En «Pendientes de todos los meses» la lista puede tener más gastos que el contador, porque incluye los propios] → La marca «Tuyo» lo explica (decidido por la persona).
- [Un `COUNT` sin índice propio] → Ver D-99. Aceptado por el volumen de D-41.

## Migration Plan

No hay migraciones. El cambio es compatible hacia atrás: las peticiones de «Mis gastos» no cambian, y `scope=all` y `authorId` solo dejan de responder `403` a un responsable. Para volver atrás basta con revertir el commit.

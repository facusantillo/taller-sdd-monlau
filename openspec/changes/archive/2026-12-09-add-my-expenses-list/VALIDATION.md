# Validación: `add-my-expenses-list`

## 1. Qué se ejecutó

- **Commit validado:** `6d28f7f` en `feat/add-my-expenses-list`, sobre `fa533af` (alta de gastos, #38). Lo validado fue su árbol de trabajo, preparado entero con `git add -A` antes de los hooks (sección 6), y el commit se hizo con los hooks en verde. Desde el commit solo ha cambiado este archivo (esta línea y la de Git de la sección 9). Antes del commit, después de los primeros hooks, cambiaron `tasks.md`, este archivo y, por las dos sugerencias del verify que decidió la persona, una línea de `proposal.md` y una comprobación de `src/frontend/test/App-my-expenses.test.tsx`. Tras esos cambios se volvieron a ejecutar los tests de frontend, su typecheck, `openspec validate --strict`, `npm run check` y los hooks (sección 6).
- **Entorno:** equipo local (Windows 11) con PostgreSQL 16 en Docker.
  - **Tests de integración:** usaron su esquema `it_<marca de tiempo>` de siempre (D-63). Este change no tiene migraciones ni cambia el esquema.
  - **Prueba de punta a punta (tarea 9.1):** sobre la base desechable `e2e_20261209111056` de `npm run e2e:db`, con los dos responsables de prueba que crea el script y sus contraseñas temporales inventadas, cambiadas en la prueba por otras inventadas. No se leyó `.env` ni se usaron la instalación ni las credenciales de la persona. La base se borró al terminar.
- **Navegador:** Edge con el MCP de Playwright (perfil en memoria), a 360 × 780 px y a 1280 × 800 px, con la aplicación en `npm run e2e:db -- run dev` y la zona horaria del equipo en Madrid. Lo hizo el agente con la autorización permanente de la persona para las tareas `[MANUAL]` de comprobación.
- **Ejecutado por:** el agente (Claude Code), el 2026-12-09 de 11:55 a 12:30. **Pendiente de firma.**

## 2. Criterios de aceptación recorridos

Los tests se citan como `fichero › nombre`. Las rutas de backend son relativas a `src/backend/test/` y las de frontend a `src/frontend/test/`. «En real» es lo observado en la tarea 9.1.

### `expenses`: lista, validación y permisos (API)

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Lista de mis gastos de un periodo | Mis gastos de un periodo | Pasa | `api/expenses-list.test.ts › Mis gastos de un periodo: 200 con los suyos, en orden y con la forma completa`; `application/list-expenses.test.ts`; integración `prisma-expense-repositories.test.ts › list › devuelve solo los gastos de la autora del periodo…`. En real: tres gastos (03/12, 07/12 y 20/11) en diciembre de 2026, en el orden 07/12, 03/12, 20/11; el de 20/11 cae en diciembre porque el mes de inicio es `2026-12`. |
| Lista de mis gastos de un periodo | Mismo día, el último apuntado primero | Pasa (solo tests) | `api/expenses-list.test.ts › Mismo día, el último apuntado primero`, también en aplicación y en integración (`Parking` antes que `Taxi`). En real no se apuntaron dos gastos del mismo día. |
| Lista de mis gastos de un periodo | Un responsable solo ve los suyos | Pasa | `api/expenses-list.test.ts › Un responsable solo ve los suyos, con y sin scope=mine`. En real: el segundo responsable ve su lista de diciembre vacía con tres gastos del primero ya guardados. |
| Lista de mis gastos de un periodo | Filtrar por estado | Pasa (solo tests) | `api/expenses-list.test.ts › Filtrar por estado`; integración `list › filtra por estado`. En real solo existen gastos Pendientes (las decisiones llegan en S-04): «Pendientes» mostró los tres y «Aprobados», ninguno. |
| Lista de mis gastos de un periodo | Todos mis Pendientes sin periodo | Pasa (solo tests) | `api/expenses-list.test.ts › Todos mis Pendientes sin periodo`; integración `list › sin periodo y con PENDING…`. La interfaz no usa esta consulta. |
| Lista de mis gastos de un periodo | Periodo sin gastos | Pasa | `api/expenses-list.test.ts › Periodo sin gastos: 200 { expenses: [] }`. En real: diciembre vacío antes del primer gasto. |
| Validación de la consulta de la lista | Falta el periodo | Pasa (solo tests) | `api/expenses-list.test.ts › Falta el periodo` (sin consulta y con `status=APPROVED`), con el mensaje «Indica el periodo con la forma AAAA-MM.». La interfaz siempre envía el periodo. |
| Validación de la consulta de la lista | Periodo mal formado | Pasa (solo tests) | `api/expenses-list.test.ts › Periodo mal formado: 2026-13`, `…: 2026-1` y `…: diciembre`. |
| Validación de la consulta de la lista | Estado desconocido | Pasa (solo tests) | `api/expenses-list.test.ts › Estado desconocido`. |
| Validación de la consulta de la lista | Ámbito desconocido | Pasa (solo tests) | `api/expenses-list.test.ts › Ámbito desconocido`. |
| Permisos de la lista de gastos | Sin sesión | Pasa (solo tests) | `api/expenses-list.test.ts › Sin sesión: 401 UNAUTHENTICATED`. |
| Permisos de la lista de gastos | Con contraseña temporal | Pasa (solo tests) | `api/expenses-list.test.ts › Con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED`. La interfaz no llega a la lista con contraseña temporal. |
| Permisos de la lista de gastos | Un miembro pide todos los gastos | Pasa (solo tests) | `api/expenses-list.test.ts › Un miembro pide todos los gastos: 403 FORBIDDEN (S-02-G2)`, sin `expenses` en el cuerpo; `application/list-expenses.test.ts` comprueba que no se consulta el repositorio. No hay miembros hasta S-05. |
| Permisos de la lista de gastos | Un miembro pide los gastos de otra persona | Pasa (solo tests) | `api/expenses-list.test.ts › Un miembro pide los gastos de otra persona: 403 FORBIDDEN`. |
| Permisos de la lista de gastos | Un responsable pide todos los gastos antes de tener su lista | Pasa (solo tests) | `api/expenses-list.test.ts › Un responsable pide todos los gastos antes de tener su lista: 403 FORBIDDEN` (`scope=all` y `authorId`). |

### `expenses`: detalle y permisos (API)

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Detalle de un gasto con su historial | Quien lo apuntó ve su gasto | Pasa | `api/expenses-detail.test.ts › Quien lo apuntó ve su gasto: 200 con la forma completa y un único evento CREATED`; integración `findDetail › devuelve el gasto con su autor y los eventos en orden…`. En real: el detalle de «Comida en Zaragoza» con sus seis datos y un único evento «Apuntado». |
| Detalle de un gasto con su historial | Un responsable ve un gasto ajeno | Pasa (solo tests) | `api/expenses-detail.test.ts › Un responsable ve un gasto ajeno`; `application/get-expense.test.ts`. La interfaz solo enlaza los gastos propios hasta #26. |
| Detalle de un gasto con su historial | Historial en orden cronológico | Pasa (solo tests) | `api/expenses-detail.test.ts › Historial en orden cronológico`; `application/get-expense.test.ts` siembra el `REJECTED` antes que el `CREATED` y comprueba el orden; integración con un `REJECTED` insertado con Prisma. En real solo hay eventos `CREATED`. |
| Permisos del detalle de un gasto | Un miembro pide un gasto ajeno | Pasa (solo tests) | `api/expenses-detail.test.ts › Un miembro pide un gasto ajeno: 404 NOT_FOUND, con el mismo cuerpo que uno inexistente (S-02-G2)`. No hay miembros hasta S-05. |
| Permisos del detalle de un gasto | Gasto que no existe o id mal formado | Pasa (solo tests) | `api/expenses-detail.test.ts › Gasto que no existe o id mal formado (…)` con un UUID nuevo y con `abc`; integración `findDetail › devuelve null para un UUID que no es de ningún gasto`. |
| Permisos del detalle de un gasto | Sin sesión | Pasa (solo tests) | `api/expenses-detail.test.ts › Sin sesión: 401 UNAUTHENTICATED`. |
| Permisos del detalle de un gasto | Con contraseña temporal | Pasa (solo tests) | `api/expenses-detail.test.ts › Con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED`. |

### `expenses`: interfaz

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Pantalla «Mis gastos» | Abrir mis gastos | Pasa | `MyExpensesScreen.test.tsx › Abrir mis gastos…`; `App-my-expenses.test.tsx › «Mis gastos» desde el inicio pide la lista del mes en curso…`; `HomeScreen.test.tsx › Pantalla «Mis gastos»…`. En real: «Mis gastos», «diciembre de 2026». |
| Pantalla «Mis gastos» | Un gasto en la lista | Pasa | `MyExpensesScreen.test.tsx › Un gasto en la lista…`. En real: «Comida en Zaragoza», «12,50 €», «03/12/2026», «Dietas», «Pendiente». |
| Pantalla «Mis gastos» | Mes sin gastos | Pasa | `MyExpensesScreen.test.tsx › Mes sin gastos`. En real: «No tienes gastos en diciembre de 2026.». |
| Pantalla «Mis gastos» | Volver al inicio | Pasa | `MyExpensesScreen.test.tsx › Volver al inicio y Apuntar gasto avisan…`; `App-my-expenses.test.tsx` (primer test). En real: vuelve a «Hola, Responsable Prueba Uno». |
| Cambiar de mes en «Mis gastos» | Ir al mes anterior | Pasa | `MyExpensesScreen.test.tsx › Ir al mes anterior`. En real: noviembre de 2026, con «Mes siguiente» activado. |
| Cambiar de mes en «Mis gastos» | No se pasa del mes en curso | Pasa | `MyExpensesScreen.test.tsx › No se pasa del mes en curso`. En real: «Mes siguiente» desactivado en diciembre, también al volver de noviembre. |
| Cambiar de mes en «Mis gastos» | Cambio de año | Pasa (solo tests) | `MyExpensesScreen.test.tsx › Cambio de año` (reloj en enero de 2027); `dates-list.test.ts › previousMonth y nextMonth`. En real el mes en curso es diciembre y no se puede ir a enero. |
| Filtrar por estado en «Mis gastos» | Elegir un estado | Pasa | `MyExpensesScreen.test.tsx › Elegir un estado`. En real: «Pendientes» con el valor `PENDING` y los tres gastos. |
| Filtrar por estado en «Mis gastos» | Ningún gasto con ese estado | Pasa (desviación) | `MyExpensesScreen.test.tsx › Ningún gasto con ese estado` (con «Rechazados»). En real se observó con «Aprobados», no con «Rechazados»: es el mismo mensaje y la misma rama del código, «No tienes gastos con ese estado en diciembre de 2026.». |
| Filtrar por estado en «Mis gastos» | El filtro se mantiene al cambiar de mes | Pasa | `MyExpensesScreen.test.tsx › El filtro se mantiene al cambiar de mes`. En real: «Aprobados» en diciembre, después noviembre con «Aprobados». |
| Detalle de un gasto en la interfaz | Abrir el detalle | Pasa | `ExpenseDetailScreen.test.tsx › Abrir el detalle…` (zona `Europe/Madrid`). En real: «Apuntado por Responsable Prueba Uno el 09/12/2026 a las 12:13.» para un gasto guardado a las 11:13 UTC. |
| Detalle de un gasto en la interfaz | Eventos de decisión en el historial | Pasa (solo tests) | `ExpenseDetailScreen.test.tsx › Eventos de decisión en el historial…`. En real no hay decisiones hasta S-04. |
| Detalle de un gasto en la interfaz | Volver a la lista | Pasa (desviación) | `App-my-expenses.test.tsx › Volver a la lista: tocar un gasto abre su detalle y volver conserva mes y filtro` (noviembre y «Pendientes»). En real se hizo con diciembre y «Pendientes», no con noviembre: el mismo estado de `App` guarda el mes y el filtro. |
| Errores al cargar mis gastos o un detalle | La sesión había caducado | Pasa (solo tests) | `MyExpensesScreen.test.tsx` y `ExpenseDetailScreen.test.tsx › La sesión había caducado…`; `App-my-expenses.test.tsx › La sesión había caducado en la lista` y `… en el detalle`. No se provocó a mano. |
| Errores al cargar mis gastos o un detalle | Servicio no disponible en la lista | Pasa (solo tests) | `MyExpensesScreen.test.tsx › Servicio no disponible en la lista (5xx)` y `(sin respuesta)`, con «Reintentar». |
| Errores al cargar mis gastos o un detalle | Servicio no disponible en el detalle | Pasa (solo tests) | `ExpenseDetailScreen.test.tsx › Servicio no disponible en el detalle (5xx)` y `(sin respuesta)`. |
| Errores al cargar mis gastos o un detalle | Gasto no disponible | Pasa (solo tests) | `ExpenseDetailScreen.test.tsx › Gasto no disponible: mensaje y Volver a la lista`. |
| Formulario para apuntar un gasto (modificado) | Abrir el formulario | Pasa | `ExpenseFormScreen.test.tsx › Abrir el formulario…`; desde «Mis gastos», `App-my-expenses.test.tsx › Cancelar desde mis gastos…` (fecha propuesta y las cinco categorías, añadido por la sugerencia 2 del verify). En real: el formulario abierto desde la lista con la fecha `2026-12-09` y las cinco categorías. |
| Formulario para apuntar un gasto (modificado) | Apuntar en un solo paso | Pasa | `ExpenseFormScreen.test.tsx › Apuntar en un solo paso…` (sin cambios). En real: cuatro gastos apuntados. |
| Formulario para apuntar un gasto (modificado) | Cancelar | Pasa (solo tests) | `App-expenses.test.tsx › Abrir el formulario desde el inicio y Cancelar…` (sin cambios). No se repitió a mano en este change. |
| Formulario para apuntar un gasto (modificado) | Cancelar desde mis gastos | Pasa (solo tests) | `App-my-expenses.test.tsx › Cancelar desde mis gastos: el formulario abierto desde la lista vuelve con mes y filtro`, sin `POST`. |
| Formulario para apuntar un gasto (modificado) | Campos vacíos en el formulario | Pasa (solo tests) | `ExpenseFormScreen.test.tsx` (sin cambios en este change; observado a mano en `add-expense-registration`). |
| Formulario para apuntar un gasto (modificado) | Concepto demasiado largo en el formulario | Pasa (solo tests) | `ExpenseFormScreen.test.tsx` (ídem). |
| Respuesta de la API en el formulario (modificado) | Aviso del gasto apuntado | Pasa | `App-expenses.test.tsx › Aviso del gasto apuntado: va a «Mis gastos» del periodo, con Todos, el aviso y la lista pedida de nuevo`. En real: tras cada alta, «Mis gastos» en diciembre con «Todos», el aviso y el gasto nuevo en la lista. |
| Respuesta de la API en el formulario (modificado) | Periodo distinto del mes de la fecha | Pasa | `App-expenses.test.tsx › Periodo distinto del mes de la fecha: el aviso lo dice`. En real: «Gasto apuntado: 8,00 € en Material de oficina, periodo diciembre de 2026 (su fecha es de noviembre de 2026).». |
| Respuesta de la API en el formulario (modificado) | Fecha rechazada por la API | Pasa (solo tests) | `ExpenseFormScreen.test.tsx` (sin cambios; observado a mano en `add-expense-registration`). |
| Respuesta de la API en el formulario (modificado) | La sesión había caducado | Pasa (solo tests) | `App-expenses.test.tsx › La sesión había caducado: un 401 lleva a la pantalla de acceso` (sin cambios). |
| Respuesta de la API en el formulario (modificado) | Servicio no disponible al guardar | Pasa (solo tests) | `ExpenseFormScreen.test.tsx` (sin cambios). |

## 3. Gate del slice

Este es el último change de S-02. S-02-G2 se cubre aquí; S-02-G1 y S-02-G3 se citan del `VALIDATION.md` archivado de `add-expense-registration` (`openspec/changes/archive/2026-12-09-add-expense-registration/VALIDATION.md`, firmado).

| Id | Comprobación | Resultado | Evidencia |
|---|---|---|---|
| S-02-G1 | Un gasto con fecha anterior al mes de inicio queda en el mes de inicio; uno con fecha posterior, en su propio mes. | Pasa (citado) | `add-expense-registration`: `domain/periods.test.ts`. Aquí se volvió a ver en real: el gasto del 20/11 en el periodo diciembre de 2026, con su aviso. |
| S-02-G2 | Un miembro que pide el detalle de un gasto ajeno recibe `404`, y la lista con `scope=all` le responde `403`. | Pasa (solo tests) | `api/expenses-detail.test.ts › Un miembro pide un gasto ajeno: 404 NOT_FOUND, con el mismo cuerpo que uno inexistente (S-02-G2)` y `api/expenses-list.test.ts › Un miembro pide todos los gastos: 403 FORBIDDEN (S-02-G2)`. No se puede observar a mano: no hay miembros hasta S-05 (previsto en la tarea 9.1). |
| S-02-G3 | Apuntar un gasto desde el móvil con la sesión iniciada lleva menos de 30 segundos. | Pasa (citado, desviación) | `add-expense-registration`: 4,8 s medidos por el agente con Playwright, medida aceptada por la persona. Este change no toca el formulario. |
| G-01 | `npm run check` pasa en local y en CI. | Pasa en local | Sección 6. CI llegará con la PR (sin push todavía). |
| G-02 | Cada escenario tiene un test que primero falló (RED) y después pasó (GREEN). | Pasa (con una excepción explicada) | Sección 2 y fila TDD de la sección 6: tres tests del `404` del detalle nacieron en verde porque la ruta no existía y cualquier ruta desconocida ya respondía `404 NOT_FOUND`; siguen comprobando el comportamiento con la ruta creada. |
| G-03 | Reglas de capas. | Pasa | `npm run check:layers`: «Layer rules respected.». `domain/expenses.ts` solo importa de `domain` (`accounts.js`, `calendar.js`); `api/expenses.ts` llama a `listExpenses` y `getExpense` y no usa Prisma. |
| G-04 | Permisos de los endpoints nuevos. | Pasa (solo tests) | `401` y `403 PASSWORD_CHANGE_REQUIRED` en las dos rutas; `403 FORBIDDEN` con `scope=all` y `authorId` para miembro y responsable; `404` de miembro ajeno y `200` de responsable ajeno en el detalle (sección 2). |
| G-05 | Reglas de fecha con el reloj fijado, incluidos los bordes. | Pasa | `dates-list.test.ts`: `currentMonthInBrowser` en la última hora del año con el reloj fijado; `instantLabel` a cada lado de la medianoche de Madrid en fin de año y en verano. El servicio no lee el reloj. |
| G-06 | Flujos probados a mano en un móvil (o 360 px) y en escritorio. | Pasa | Tarea 9.1: lista, detalle e inicio a 360 px y a 1280 px sin desplazamiento horizontal (`scrollWidth` igual a `clientWidth`). |
| G-07 | El estado guardado coincide con el último evento; cambios simultáneos con `409`. | No aplica | Este change solo lee: no escribe gastos ni eventos. |
| G-08 | Migración generada con `prisma migrate` y aplicada desde cero. | No aplica | Sin cambios de esquema. `npm run e2e:db -- up` aplicó desde cero solo las dos migraciones existentes. |
| G-09 | `VALIDATION.md` firmado. | Pendiente | Sección 10, de la persona. |

## 4. Hallazgos

- **Corregido durante el apply:**
  - Un `text-transform: capitalize` en el título del mes habría mostrado «Diciembre De 2026». Lo vio el agente al revisar el CSS y lo quitó antes de la prueba en real.
  - Un script de shell con comillas invertidas anidadas dejó vacías dos llamadas de `app/api/client.ts`. Lo detectaron el typecheck y los tests, y se corrigió editando el fichero.
  - En `MyExpensesScreen.test.tsx`, un mock encolaba dos fallos y el reintento habría fallado. Se corrigió antes de la primera ejecución.
- **Corregido durante la validación:** las dos sugerencias del verify, decididas por la persona (sección 7).
- **Decisiones del apply que la spec no fija:**
  - Textos de carga y título: «Cargando tus gastos…», «Cargando el gasto…» y «Detalle del gasto». Cubiertos por `MyExpensesScreen.test.tsx` y `ExpenseDetailScreen.test.tsx`.
  - Formato de cada evento del historial: «Apuntado · Marta Ruiz, el 09/12/2026 a las 10:30», con «Motivo: …» debajo. Cubierto por `ExpenseDetailScreen.test.tsx`.
  - Con varios campos no válidos en la consulta, un detalle por campo en el orden `period`, `status`, `scope`. Cubierto por `api/expenses-list.test.ts › Varios campos a la vez…`.
  - El aviso de «Mis gastos» desaparece al cambiar de mes o de filtro (D-81). Observado en real.
  - `z.uuid()` exige un UUID RFC; cualquier otro texto, también un UUID nulo, responde `404`, igual que uno inexistente.
  - Los ayudantes de test `InMemoryStore.addExpense` y `addEvent` siembran gastos con cualquier estado e historial.
  - `getExpense` entró en `AppDependencies` en la tarea 3.2, no en la 4.2, para tocar `createApp` una sola vez. Sin efecto en el comportamiento.
- **Observaciones previas, no introducidas por este change:** en Windows, parar `npm run e2e:db -- run dev` desde el agente (`TaskStop`) solo termina el proceso de npm: la API (`tsx`) y Vite siguieron escuchando en los puertos 3000 y 5173. El agente comprobó que eran los suyos por la línea de órdenes y la hora de arranque, y los paró. Es candidato a mejorar el harness (que `e2e:db` termine su árbol de procesos o que la documentación lo avise).

## 5. Pruebas exploratorias

| Pregunta | Resultado |
|---|---|
| ¿Qué pasa con un valor repetido en la consulta (`status=PENDING&status=APPROVED`)? | `400 VALIDATION_ERROR` con `status` `INVALID` (`api/expenses-list.test.ts › Un valor repetido no es válido`). |
| ¿Y con tres campos no válidos a la vez? | Un detalle por campo, en el orden `period`, `status`, `scope`. |
| ¿Qué hora muestra el detalle si el servidor guarda en UTC? | La local del navegador: el gasto guardado a las 11:13 UTC aparece «a las 12:13» en Madrid (en real) y los tests cubren el cambio de año y el horario de verano. |
| ¿El aviso del gasto apuntado sigue al cambiar de filtro? | No: al elegir «Pendientes» desaparece (en real). |
| ¿Se conservan el mes y el filtro al abrir el formulario desde la lista y cancelar? | Sí (`App-my-expenses.test.tsx › Cancelar desde mis gastos…`). |
| ¿Hay errores en la consola del navegador? | Solo el `401` esperado de `GET /api/v1/me` antes de iniciar sesión. |

## 6. Suite completa

| Ejecución | Resultado |
|---|---|
| Línea base (antes del change) | Backend 313 tests, frontend 130, integración 27 y harness 198, todos en verde. Coinciden con los recuentos de `add-expense-registration` y con los actuales menos los tests nuevos (45, 62 y 7). |
| Build | `npm run build` sin errores (frontend: `built in`, sin avisos nuevos). |
| Tests (después del change) | `npm test`: backend 358 tests en 32 ficheros y frontend 192 en 16, 0 fallos. `npm run test:integration`: 34 tests en 5 ficheros, 0 fallos. `npm run typecheck`: sin errores. |
| Harness | `npm run check` en verde: 198 tests del harness, «Dependencies pinned.», «Layer rules respected.», «Failures with prevention: 8.» y OpenSpec «Totals: 5 passed, 0 failed». `openspec validate add-my-expenses-list --strict`: «Change 'add-my-expenses-list' is valid». |
| Hooks de commit | `git add -A` y `npx --no-install lefthook run pre-commit` en verde antes de validar: `secrets` (gitleaks: «no leaks found»), `layers` y `specs` pasan; `pinned-deps`, `failures`, `skills-sync` y `harness-tests` se saltan porque no hay ficheros suyos preparados. Se repitieron, también en verde, tras los cambios del verify y la redacción de este archivo. |
| TDD | Cada test de RED falló antes de su GREEN: <ul><li>Módulo o función inexistente: `canSeeExpense` (4), `list-expenses` y `get-expense`, `dates` (10), `statuses`, `listMyExpenses` y `getExpense` del cliente (14), `MyExpensesScreen`, `ExpenseDetailScreen`, y en integración `expenses.list` y `findDetail` «is not a function» (7).</li><li>Aserción en rojo: los 19 tests de la lista con `404`, porque la ruta no existía; 5 de los 8 del detalle; y los 8 nuevos o adaptados de `App` y `HomeScreen`.</li></ul> Nacieron en verde 3 tests del detalle (`404` de un gasto ajeno, de un UUID inexistente y de `abc`): sin la ruta, la API ya respondía `404 NOT_FOUND` a cualquier ruta desconocida. Con la ruta creada siguen comprobando el comportamiento. |

## 7. Verify

- **Ejecutado:** 2026-12-09, sobre el árbol de trabajo validado.
- **Resultado:** 0 críticos (las tareas 9.3, 9.4 y la firma eran las únicas abiertas, como se espera), 0 avisos y 2 sugerencias. Los 50 escenarios tienen su test y se siguen D-76 a D-81.

| Hallazgo | Tipo | Qué se hizo |
|---|---|---|
| El apartado *Impact* de `proposal.md` listaba `ExpenseFormScreen` como cambiado, y no cambia (D-81). | Sugerencia | Corregido por decisión de la persona: la línea dice ahora que `ExpenseFormScreen` no cambia y añade `statuses.ts`. |
| Al abrir el formulario desde «Mis gastos», el test solo comprobaba el título y la fecha, no las cinco categorías. | Sugerencia | Corregido por decisión de la persona: `App-my-expenses.test.tsx › Cancelar desde mis gastos…` comprueba también las opciones de la categoría; 192 tests de frontend en verde. |

## 8. Limitaciones conocidas

- La validación de la consulta y los permisos de las dos rutas (`400`, `401`, `403`, `404`) solo se han comprobado con tests: la interfaz nunca envía esas peticiones y no hay miembros hasta S-05. S-02-G2 queda, por eso, como «solo tests».
- Los eventos `APPROVED`, `REJECTED` y `REVERTED` del historial, el filtro con gastos Aprobados o Rechazados y el orden de dos gastos del mismo día solo se han visto en tests: en real todavía no hay decisiones (S-04).
- Los estados de error de la interfaz (`401`, `5xx`, sin respuesta, `404`) y el cambio de año solo se han comprobado en tests.
- Hasta `add-pending-review-list` (#26), un responsable recibe `403` con `scope=all` o `authorId`, aunque el contrato final se lo permite. Está así en la spec y en `application/list-expenses.ts`.
- Recargar la página en la lista o en el detalle vuelve al inicio (sin router, D-81).

## 9. Estado en que queda el entorno

- La base `e2e_20261209111056` y su rol se borraron con `npm run e2e:db -- down`; `.e2e/` no existe.
- Los procesos de desarrollo de la prueba están parados y los puertos 3000 y 5173, libres.
- Las capturas de la prueba quedan en `.playwright-mcp/`, ignorado por git.
- Git: el change está en el commit `6d28f7f` de `feat/add-my-expenses-list`, sin push; este archivo queda modificado fuera del commit para la firma.
- La sub-issue #23 tiene ya el resumen de la propuesta. Al archivar, falta actualizar la fila de S-02 en `03-slices.md` (slice cerrado).

## 10. Firma

Solo una persona rellena esta sección. Al firmar, responde de la evidencia de este registro.

- Firmado por: facundo santillo alarcon
- Fecha: 2026-12-09
- [x] Confirmo que he revisado la evidencia y que el comportamiento es correcto.

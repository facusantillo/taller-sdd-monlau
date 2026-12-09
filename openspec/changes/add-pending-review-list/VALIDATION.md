# Validación: `add-pending-review-list`

## 1. Qué se ejecutó

- **Commit validado:** `c2579a4` en `feat/add-pending-review-list`, sobre `3bea988` (`add-expense-decisions`, #43).
  - Lo validado fue su árbol de trabajo, preparado entero con `git add -A` antes de los hooks (sección 6). El commit se hizo con los hooks en verde.
  - Entre la primera pasada de los hooks y el commit solo cambió `tasks.md`, con la marca y el estado de la tarea 10.3.
  - El commit siguiente solo añade este archivo y la marca de la tarea 10.4 en `tasks.md`. Después solo cambian la sección 10 (la firma) y la marca de la última tarea, que hace la persona.
- **Entorno:** equipo local (Windows 11) con PostgreSQL 16 en Docker (contenedor `taller-sdd-monlau-db-1`).
  - **Tests de integración:** usaron su esquema `it_<marca de tiempo>` de siempre (D-63). Este change no tiene migraciones ni cambia el esquema.
  - **Prueba de punta a punta (tarea 10.1):** sobre la base desechable `e2e_20261209145216` de `npm run e2e:db`, con sus dos responsables de prueba (R1 y R2).
    - Sus contraseñas temporales inventadas salieron de `npm run e2e:db -- up`, y en la prueba se cambiaron por otras inventadas.
    - No se leyó `.env` ni se usaron la instalación ni las credenciales de la persona. Ninguna contraseña aparece en este registro.
    - La base se borró al terminar.
- **Navegador:** Edge con el MCP de Playwright (perfil en memoria), a 360 × 780 px y a 1280 × 800 px, con la aplicación en `npm run e2e:db -- run dev` y la zona horaria del equipo en Madrid. R2 usó una pestaña en un contexto aislado, con su propia cookie.
- **Ejecutado por:** el agente (Claude Code), con la autorización permanente de la persona para las tareas `[MANUAL]` de comprobación. El 2026-12-09, aproximadamente de 15:35 a 16:05. **Pendiente de firma.**

## 2. Criterios de aceptación recorridos

Los tests se citan como `fichero › nombre`. Las rutas de backend son relativas a `src/backend/test/` y las de frontend a `src/frontend/test/`. «En real» es lo observado en la tarea 10.1.

### `expenses`: API

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Lista de todos los gastos para responsables | Todos los gastos de un periodo | Pasa | `api/expenses-list.test.ts › Todos los gastos de un periodo: los del equipo y los suyos, en orden y con su autor`; `application/list-expenses.test.ts › Todos los gastos de un periodo: también los del responsable, en el orden de la lista`; integración `prisma-expense-repositories.test.ts › sin authorId devuelve los gastos de todos los autores del periodo, en el mismo orden (D-96)`. En real: la vista por mes de R2 lista gastos de los dos responsables. |
| Lista de todos los gastos para responsables | Todos los gastos filtrados por estado | Pasa | `api/expenses-list.test.ts › Todos los gastos filtrados por estado`; también en aplicación. En real: «Aprobados» en diciembre solo trajo «Taxi». |
| Lista de todos los gastos para responsables | Todos los Pendientes del equipo sin periodo | Pasa | `api/expenses-list.test.ts › Todos los Pendientes del equipo sin periodo, también los del responsable`; también en aplicación e integración (`› sin authorId ni periodo y con PENDING…`). En real: los cuatro Pendientes, con «Comida» de R2 incluida. |
| Lista de todos los gastos para responsables | Periodo sin gastos en el equipo | Pasa | `api/expenses-list.test.ts › Periodo sin gastos en el equipo: 200 { expenses: [] }`. En real: noviembre, «No hay gastos del equipo en noviembre de 2026.». |
| Filtrar la lista del equipo por persona | Los gastos de Marta | Pasa | `api/expenses-list.test.ts › Los gastos de Marta`; también en aplicación. En real: con R1 elegido, solo «Tren», «Parking» y «Taxi». |
| Filtrar la lista del equipo por persona | authorId sin scope | Pasa (solo tests) | `api/expenses-list.test.ts › authorId sin scope: lo mismo que con scope=all`. La interfaz siempre envía `scope=all`. |
| Filtrar la lista del equipo por persona | Un responsable se filtra a sí mismo | Pasa | `api/expenses-list.test.ts › Un responsable se filtra a sí mismo`; también en aplicación. En real: R2 eligió «Responsable Prueba Dos» y quedó solo «Comida». |
| Filtrar la lista del equipo por persona | Pendientes de una persona sin periodo | Pasa | `api/expenses-list.test.ts › Pendientes de una persona sin periodo`; `application/list-expenses.test.ts › Pendientes de una persona sin periodo`. En real: R1 elegido en «Pendientes de todos los meses». |
| Filtrar la lista del equipo por persona | authorId que no es de ninguna cuenta | Pasa (solo tests) | `api/expenses-list.test.ts › authorId que no es de ninguna cuenta: 200 { expenses: [] }`; `application/list-expenses.test.ts › Un authorId que no es de ninguna cuenta da una lista vacía`. |
| Permisos de la lista propia y la del equipo | Sin sesión | Pasa (solo tests) | `api/expenses-list.test.ts › Sin sesión: 401 UNAUTHENTICATED`. |
| Permisos de la lista propia y la del equipo | Con contraseña temporal | Pasa (solo tests) | `api/expenses-list.test.ts › Con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED`. |
| Permisos de la lista propia y la del equipo | Un miembro pide todos los gastos | Pasa (solo tests) | `api/expenses-list.test.ts › Un miembro pide todos los gastos: 403 FORBIDDEN (S-02-G2)`; `application/list-expenses.test.ts › con scope all` (sin consultar el repositorio). No hay miembros hasta S-05. |
| Permisos de la lista propia y la del equipo | Un miembro pide los gastos de otra persona | Pasa (solo tests) | `api/expenses-list.test.ts › Un miembro pide los gastos de otra persona, o los suyos con authorId: 403 FORBIDDEN`; `application/list-expenses.test.ts › con scope all y authorId, ajeno o propio`. |
| Permisos de la lista propia y la del equipo | Un responsable pide todos los gastos | Pasa | `api/expenses-list.test.ts › Un responsable pide todos los gastos: 200 con la lista del equipo, y con authorId solo los de esa persona`. En real: la lista del equipo de R2 y su filtro por persona. |
| Validación de la consulta de la lista | Falta el periodo, Periodo mal formado, Estado desconocido, Ámbito desconocido | Pasa (solo tests) | Los tests existentes de `api/expenses-list.test.ts › Validación de la consulta de la lista`, sin cambios y en verde. |
| Validación de la consulta de la lista | authorId que no es un UUID | Pasa (solo tests) | `api/expenses-list.test.ts › authorId que no es un UUID`, con el mensaje de D-98. |
| Validación de la consulta de la lista | authorId con scope=mine | Pasa (solo tests) | `api/expenses-list.test.ts › authorId con scope=mine`, con el mismo mensaje. |
| Validación de la consulta de la lista | La forma va antes que el rol | Pasa (solo tests) | `api/expenses-list.test.ts › La forma va antes que el rol: un miembro con authorId=abc recibe 400, no 403`. |

El requisito retirado «Permisos de la lista de gastos» respondía `403` a un responsable con `scope=all` o `authorId`. Ese comportamiento ya no existe: `createListExpenses` solo responde `forbidden` a quien no es responsable, y lo comprueba el test de la última fila de permisos.

### `expenses`: interfaz

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Pantalla «Gastos del equipo» | Un gasto de otra persona en la lista | Pasa | `TeamExpensesScreen.test.tsx › Un gasto de otra persona en la lista: con su autor y sin la marca «Tuyo»`. En real: «Tren 42,10 € 09/12/2026 diciembre de 2026 Desplazamientos Pendiente Responsable Prueba Uno», sin «Tuyo». |
| Pantalla «Gastos del equipo» | Un gasto propio en la lista | Pasa | `TeamExpensesScreen.test.tsx › Un gasto propio en la lista: con su nombre y la marca «Tuyo»`. En real: «Comida… Responsable Prueba Dos Tuyo». |
| Pantalla «Gastos del equipo» | Volver al inicio | Pasa | `TeamExpensesScreen.test.tsx › Volver al inicio`. En real: R2 volvió al inicio desde la lista. |
| Pendientes de todos los meses en «Gastos del equipo» | Abrir los Pendientes de todos los meses | Pasa | `TeamExpensesScreen.test.tsx › Abrir los Pendientes de todos los meses: la URL, el título, el estado y sin navegación de mes`; `App-team-expenses.test.tsx › el inicio de un responsable abre «Gastos del equipo» en «Pendientes de todos los meses»`. En real: título y subtítulo, «Estado» en «Pendientes» y sin botones de mes. |
| Pendientes de todos los meses en «Gastos del equipo» | Cada Pendiente con su periodo | Pasa | `TeamExpensesScreen.test.tsx › Cada Pendiente con su periodo`. En real: cada gasto con «diciembre de 2026». |
| Pendientes de todos los meses en «Gastos del equipo» | Ningún Pendiente en el equipo | Pasa (solo tests) | `TeamExpensesScreen.test.tsx › Ningún Pendiente en el equipo`. En la prueba siempre hubo Pendientes. |
| Pendientes de todos los meses en «Gastos del equipo» | Elegir otro estado | Pasa | `TeamExpensesScreen.test.tsx › Elegir otro estado: pasa al mes en curso con ese estado y con navegación de mes`. En real, en escritorio: «Aprobados» pasó a «diciembre de 2026» con «Mes anterior», «Mes siguiente» y «Pendientes de todos los meses». |
| Gastos del equipo por mes | Cambiar de mes | Pasa | `TeamExpensesScreen.test.tsx › Cambiar de mes` y `› «Mes siguiente» está desactivado en el mes en curso y activado en uno anterior`. En real: noviembre con «Mes siguiente» activado. |
| Gastos del equipo por mes | Pendientes de un mes | Pasa (solo tests) | `TeamExpensesScreen.test.tsx › Pendientes de un mes: sigue en ese mes`; `App-team-expenses.test.tsx › Detalle desde «Gastos del equipo»…` lo recorre en `App`. |
| Gastos del equipo por mes | Mes del equipo sin gastos | Pasa | `TeamExpensesScreen.test.tsx › Mes del equipo sin gastos`. En real: «No hay gastos del equipo en noviembre de 2026.». |
| Gastos del equipo por mes | Ningún gasto con esos filtros | Pasa (solo tests) | `TeamExpensesScreen.test.tsx › Ningún gasto con esos filtros: con un estado` y `› …: con una persona elegida`. |
| Gastos del equipo por mes | Volver a los Pendientes de todos los meses | Pasa | `TeamExpensesScreen.test.tsx › Volver a los Pendientes de todos los meses`. En real: desde noviembre volvió a ese modo con «Comida» y «Tren». |
| Filtro «Persona» en «Gastos del equipo» | Opciones del filtro | Pasa | `TeamExpensesScreen.test.tsx › Opciones del filtro: «Todas» y cada autor una vez, por orden alfabético`. En real: «Todas», «Responsable Prueba Dos» y «Responsable Prueba Uno». |
| Filtro «Persona» en «Gastos del equipo» | Elegir una persona | Pasa | `TeamExpensesScreen.test.tsx › Elegir una persona: pide la lista con su authorId y las opciones siguen`. En real: con R1 elegido, las opciones siguieron y la lista se redujo a sus tres gastos. |
| Filtro «Persona» en «Gastos del equipo» | Persona en los Pendientes de todos los meses | Pasa | `TeamExpensesScreen.test.tsx › Persona en los Pendientes de todos los meses`. En real, a 360 px. |
| Filtro «Persona» en «Gastos del equipo» | Cambiar de mes vuelve a «Todas» | Pasa | `TeamExpensesScreen.test.tsx › Cambiar de mes vuelve a «Todas»` y `› cambiar de estado también vuelve a «Todas»`. En real: con R2 elegido, «Mes anterior» dejó «Persona» en «Todas». |
| Filtro «Persona» en «Gastos del equipo» | Lista vacía | Pasa (solo tests) | `TeamExpensesScreen.test.tsx › Lista vacía: solo «Todas»`. |
| Detalle desde «Gastos del equipo» | Abrir y volver | Pasa | `App-team-expenses.test.tsx › Detalle desde «Gastos del equipo»: «Volver a la lista» vuelve al mismo modo, mes, estado y persona, y pide la lista de nuevo`. En real: tras aprobar «Taxi», «Volver a la lista» volvió a los Pendientes con R1 elegido. |
| Detalle desde «Gastos del equipo» | Volver tras decidir | Pasa | `App-team-expenses.test.tsx › Volver tras decidir: el gasto aprobado ya no está, y al volver al inicio se pide de nuevo el recuento`. En real: «Taxi» ya no estaba al volver, y tras rechazar «Parking» solo quedaba «Tren». |
| Detalle desde «Gastos del equipo» | Gasto propio desde la lista del equipo | Pasa | `App-team-expenses.test.tsx › Gasto propio desde la lista del equipo: el detalle ofrece «Editar» y «Borrar», y la edición vuelve al detalle y a la lista`. En real: el detalle de «Comida» ofreció «Editar», «Borrar» y «Volver a la lista». |
| Errores al cargar «Gastos del equipo» | La sesión había caducado | Pasa (solo tests) | `TeamExpensesScreen.test.tsx › La sesión había caducado: 401 vuelve a la pantalla de acceso`. |
| Errores al cargar «Gastos del equipo» | Servicio no disponible | Pasa (solo tests) | `TeamExpensesScreen.test.tsx › Servicio no disponible con %s: lo dice y «Reintentar» vuelve a pedir la misma lista`, con un `500`, un `403` y sin respuesta. |

### `approvals`

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Cuántos gastos esperan decisión | Ana tiene tres gastos por decidir | Pasa | `api/expenses-pending-count.test.ts › Ana tiene tres gastos por decidir, de dos periodos`; `application/count-pending-for-review.test.ts › cuenta los Pendientes de otras personas de cualquier periodo`; integración `› cuenta los Pendientes de otros autores de cualquier periodo…`. En real: R2, con tres gastos de R1, vio «3 gastos esperan tu decisión.». |
| Cuántos gastos esperan decisión | Los gastos propios no cuentan | Pasa | `api/expenses-pending-count.test.ts › Los gastos propios no cuentan: Ana ve 1 y Luis 3 (S-04-G1)`; también en aplicación e integración. En real: con cuatro Pendientes, R2 vio 3 y R1 vio 1. |
| Cuántos gastos esperan decisión | Los gastos decididos no cuentan | Pasa | `api/expenses-pending-count.test.ts › Los gastos decididos no cuentan`. En real: tras aprobar «Taxi» y rechazar «Parking», R2 vio «1 gasto espera tu decisión.». |
| Cuántos gastos esperan decisión | El recuento cambia al decidir | Pasa | `api/expenses-pending-count.test.ts › El recuento cambia al decidir` (con un `POST /approve` real). En real: de 3 a 1. |
| Cuántos gastos esperan decisión | Nada por decidir | Pasa | `api/expenses-pending-count.test.ts › Nada por decidir: 0`. En real: el inicio de R1, antes de que R2 apuntara nada, mostró «Ningún gasto espera tu decisión.». |
| Cuántos gastos esperan decisión | Los parámetros se ignoran | Pasa (solo tests) | `api/expenses-pending-count.test.ts › Los parámetros se ignoran`. |
| Permisos del recuento de gastos por decidir | Sin sesión | Pasa (solo tests) | `api/expenses-pending-count.test.ts › Sin sesión: 401 UNAUTHENTICATED`. |
| Permisos del recuento de gastos por decidir | Con contraseña temporal | Pasa (solo tests) | `api/expenses-pending-count.test.ts › Con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED`. |
| Permisos del recuento de gastos por decidir | Un miembro pide el recuento | Pasa (solo tests) | `api/expenses-pending-count.test.ts › Un miembro pide el recuento: 403 FORBIDDEN sin count`; `application/count-pending-for-review.test.ts › un miembro recibe forbidden sin consultar el repositorio`. No hay miembros hasta S-05. |
| Contador de gastos por decidir en el inicio | Varios gastos por decidir | Pasa | `HomeScreen.test.tsx › con count 3 muestra «3 gastos esperan tu decisión.» y el botón «Gastos del equipo»`. En real, en el inicio de R2. |
| Contador de gastos por decidir en el inicio | Un gasto por decidir | Pasa | `HomeScreen.test.tsx › con count 1…`. En real, en R1 y en R2 tras decidir. |
| Contador de gastos por decidir en el inicio | Nada por decidir | Pasa | `HomeScreen.test.tsx › con count 0…`. En real, en R1 al entrar. |
| Contador de gastos por decidir en el inicio | Abrir los Pendientes desde el inicio | Pasa | `HomeScreen.test.tsx › Abrir los Pendientes desde el inicio: el botón avisa a App`; `App-team-expenses.test.tsx › el inicio de un responsable abre «Gastos del equipo»…`. En real, a 360 px. |
| Contador de gastos por decidir en el inicio | El contador se pide de nuevo al volver al inicio | Pasa | `App-team-expenses.test.tsx › Volver tras decidir…` (dos peticiones del recuento). En real: R2 volvió al inicio tras decidir y vio 1 en lugar de 3. |
| Contador de gastos por decidir en el inicio | Un miembro en el inicio | Pasa (solo tests) | `HomeScreen.test.tsx › Un miembro en el inicio: no pide el recuento ni muestra el contador ni el botón`. No hay miembros hasta S-05. |
| Errores del contador en el inicio | La sesión había caducado | Pasa (solo tests) | `HomeScreen.test.tsx › La sesión había caducado: con 401 vuelve a la pantalla de acceso`. |
| Errores del contador en el inicio | Servicio no disponible | Pasa (solo tests) | `HomeScreen.test.tsx › Servicio no disponible: con %s lo dice y mantiene el botón`, con un `500`, un `403` y un fallo de red. |

## 3. Gate del slice

Este change es el último de S-04, así que cubre el gate entero del slice. Las decisiones vienen de `add-expense-decisions` (#25, archivado).

| Id | Comprobación | Resultado | Evidencia |
|---|---|---|---|
| S-04-G1 | Un responsable que intenta aprobar o rechazar su propio gasto recibe `403 OWN_EXPENSE`, y el contador de pendientes no incluye sus propios gastos. | Pasa | **Decisiones:** `api/expenses-decisions.test.ts › Un responsable intenta aprobar o rechazar su propio gasto: 403 OWN_EXPENSE (S-04-G1)`, en verde en esta suite. **Contador:** `api/expenses-pending-count.test.ts › Los gastos propios no cuentan: Ana ve 1 y Luis 3 (S-04-G1)`. En real: con cuatro Pendientes, R2 vio 3 y R1 vio 1; los detalles propios no ofrecen «Aprobar». |
| S-04-G2 | Dos decisiones simultáneas sobre el mismo gasto: una gana y la otra recibe `409`, y el estado coincide con el último evento. | Pasa | Integración `prisma-expense-repositories.test.ts › dos decisiones simultáneas: una done y otra not-pending, con un único evento de decisión (S-04-G2)` y `› dos aprobaciones simultáneas…`, de `add-expense-decisions`, en verde en esta suite (52/52). Este change no toca `decide`. |
| S-04-G3 | Un responsable decide un gasto desde el móvil, con motivo en el caso de rechazar, y quien lo apuntó ve el nuevo estado y el motivo. | Pasa | Tarea 10.1, a 360 px: R2 llegó a «Taxi» y «Parking» desde «Gastos del equipo», aprobó uno y rechazó el otro con «Falta el ticket». R1 vio «Aprobado» y «Rechazado» en «Mis gastos», y en el detalle «Rechazado · Responsable Prueba Dos» con «Motivo: Falta el ticket». |
| G-01 | `npm run check` en local y en CI. | Pasa en local; CI, en la PR | Sección 6. |
| G-02 | Cada escenario con un test que primero falló. | Pasa | Sección 2 y la fila TDD de la sección 6, que nombra los tests nacidos en verde. |
| G-03 | Reglas de capas. | Pasa | `npm run check:layers` y el hook `layers`: «Layer rules respected.». El dominio solo gana un tipo opcional y un método del puerto. Los handlers llaman a `listExpenses` y a `countPendingForReview`, nunca a Prisma. |
| G-04 | Permisos de cada endpoint nuevo. | Pasa | **`pending-count`:** `401`, `403 PASSWORD_CHANGE_REQUIRED`, `403 FORBIDDEN` (miembro) y `200` de un responsable. **Lista:** `401`, `403 PASSWORD_CHANGE_REQUIRED`, `403 FORBIDDEN` (miembro con `scope=all`, y con `authorId` ajeno o propio) y `200` de un responsable. |
| G-05 | Reglas de fecha en los bordes. | No aplica | No hay reglas de fecha nuevas. |
| G-06 | Flujos a mano en móvil y escritorio. | Pasa | Tarea 10.1, a 360 y 1280 px. Con ella queda hecha también la parte del flujo de decidir que `add-expense-decisions` dejó para este change. |
| G-07 | El estado coincide con el último evento y los cambios simultáneos responden `409`. | No aplica a este change | Este change no escribe: solo lee y cuenta. Lo del slice queda en S-04-G2. |
| G-08 | Migraciones generadas y aplicadas desde cero. | No aplica | Sin cambios de esquema. `npm run e2e:db -- up` solo aplicó `add_accounts_sessions_installation` y `add_expenses`. |
| G-09 | `VALIDATION.md` firmado. | Pendiente | Sección 10, la rellena la persona. |

## 4. Hallazgos

- **Corregido durante el apply:**
  - El primer RED de `list-expenses.test.ts` tenía un error de comillas al escribirlo desde la shell: `toEqual([Rechazado])`. Se corrigió a `toEqual(["Rechazado"])` antes del GREEN, y el RED se volvió a ver fallar por la razón esperada.
  - Dos tests existentes de `App` contaban todas las peticiones a la API y fallaron porque el inicio de un responsable ahora pide el recuento. Se adaptaron, sin cambiar lo que comprueban, para no contar `pending-count`: `App-my-expenses.test.tsx › «Mis gastos» desde el inicio…` y `App.test.tsx › Cambio voluntario desde el inicio y Cancelar…`. Los de cierre de sesión de `HomeScreen.test.tsx` con perfil de responsable responden al recuento por separado (`withCount`).
- **Corregido durante la validación:** nada. El verify no dejó críticos ni avisos (sección 7).
- **Decisiones del apply que la spec no fija** (las dos primeras, anotadas aquí por decisión de la persona tras el verify):
  - **Texto vacío con persona en «Pendientes de todos los meses»:** «No hay gastos con esos filtros.», en `emptyText` de `TeamExpensesScreen.tsx`. Cubierto por el mismo código que los vacíos con filtros; sin test propio.
  - **Aviso tras borrar desde la lista del equipo:** al borrar un gasto propio abierto desde «Gastos del equipo», la lista muestra «Gasto borrado: … en …», como ya hace «Mis gastos». Para ello `TeamExpensesScreen` recibe `notice`. Lo cubre `App-team-expenses.test.tsx › borrar un gasto propio desde la lista del equipo vuelve a «Gastos del equipo» con el aviso, sin el gasto`.
  - **Mientras carga, el selector «Persona» solo ofrece «Todas»**, porque sus opciones salen de la lista cargada.
  - **El contador no tiene `role="status"`**, para no competir con el aviso de la pantalla de inicio, que sí lo tiene.
  - **Estilos:** la marca «Tuyo» va con borde azul y los dos filtros se ponen uno al lado del otro cuando hay sitio (`flex: 1 1 12rem`), sin anchos fijos.
  - **Cliente:** `listMyExpenses` pasó a llamarse `listExpenses` (D-101). «Mis gastos» pide la misma URL, como comprueban sus tests sin cambios.
- **Observaciones previas, no introducidas por este change:** ninguna.
- Ningún defecto que merezca nota en `docs/failures/`.

## 5. Pruebas exploratorias

| Pregunta | Resultado |
|---|---|
| ¿Cuadran el contador y la lista cuando el responsable tiene Pendientes propios? | No cuadran, y se ve por qué. En real: R2 vio «3 gastos esperan tu decisión.» con cuatro gastos en la lista, uno de ellos marcado «Tuyo». |
| ¿El filtro por persona sobrevive a ir al detalle, decidir y volver? | Sí. En real: tras aprobar «Taxi», volvió con R1 elegido, las mismas opciones y la lista pedida de nuevo. |
| ¿Un responsable puede abrir y decidir los gastos de otro responsable? | Sí. En real: R2 decidió sobre gastos de R1. Son las dos únicas cuentas hasta S-05. |
| ¿La ruta `pending-count` se confunde con un `id`? | No: está registrada antes de `/:id` (D-100), y el test del `200` fallaría con un `404`. |
| ¿Hay desplazamiento horizontal con nombres largos («Responsable Prueba Dos») y la marca «Tuyo» a 360 px? | No: `scrollWidth` igual a `clientWidth` en la lista, el inicio y los detalles. |

## 6. Suite completa

| Ejecución | Resultado |
|---|---|
| Línea base (antes del change) | La de `3bea988`: backend 494 tests, frontend 314 e integración 48, todos en verde (las cifras finales de `add-expense-decisions`). |
| Build | `npm run build` sin errores; `npm run typecheck` sin errores. |
| Tests (después del change) | `npm test`: backend 42 ficheros y 524 tests; frontend 27 ficheros y 364 tests. `npm run test:integration`: 5 ficheros y 52 tests. 0 fallos. |
| Harness | `npm run check` en verde (código de salida 0). `npx --no-install openspec validate add-pending-review-list --strict`: «Change 'add-pending-review-list' is valid». |
| Hooks de commit | `git add -A` y `npx --no-install lefthook run pre-commit` en verde antes de validar: `secrets` (gitleaks: «no leaks found»), `layers` y `specs`; cinco omitidos por no tener ficheros afectados. Otra vez en verde con el commit `c2579a4`. |
| TDD | Lo que falló primero en cada grupo: <br>**Lista (aplicación):** 6 tests de responsable, que recibían `forbidden`. <br>**Recuento (aplicación):** módulo `count-pending-for-review` inexistente. <br>**Lista (endpoint):** 7 tests, los que dependen de validar `authorId` y de resolver el ámbito en la API. <br>**Recuento (endpoint):** 7 de 9, porque la ruta caía en `/:id`. <br>**Integración:** 2 tests, `expenses.countPendingExcept is not a function`. <br>**Cliente:** 17 tests, `listExpenses` y `getPendingCount` inexistentes. <br>**Inicio:** 9 tests. <br>**Pantalla del equipo:** módulo inexistente. <br>**`App`:** 5 de 6. <br>Nacieron en verde: <br>- Los de la lista del equipo con `scope=all` en el endpoint, porque el servicio del grupo 2 ya los resolvía. <br>- Los de sesión del recuento (`401`, `403 PASSWORD_CHANGE_REQUIRED`), que da el middleware común. <br>- «Un miembro en el inicio», ausencia que ya se cumplía. <br>- ««Mis gastos» sigue volviendo a «Mis gastos»», guarda de lo existente. <br>- Por decisión de la persona tras el verify, se anota que los dos tests de integración de `list` sin `authorId` no fallaron: Prisma ignora un filtro `undefined`, así que el código anterior ya devolvía todos los autores, y solo fallaba el tipo (`exactOptionalPropertyTypes`). Ese comportamiento sí tuvo un RED real en los tests de aplicación y de endpoint. |

## 7. Verify

- **Ejecutado:** 2026-12-09, sobre el árbol de trabajo validado, antes del commit `c2579a4`.
- **Resultado:** ningún crítico de implementación; los críticos esperados eran 10.3, 10.4 y la firma, abiertas. Ningún aviso. Tres sugerencias.

| Hallazgo | Tipo | Qué se hizo |
|---|---|---|
| 10.3, 10.4 y la firma `[MANUAL]` abiertas | Crítico (esperado) | 10.3 y 10.4 quedan hechas con este registro. La firma es de la persona. |
| El texto vacío con persona en «Pendientes de todos los meses» no está en D-103 | Sugerencia | Se archiva así, anotado en la sección 4 (decisión de la persona). |
| El aviso de borrado en «Gastos del equipo» no está en la spec | Sugerencia | Se archiva así, anotado en la sección 4 (decisión de la persona). |
| El RED de integración de `list` sin `authorId` no falló | Sugerencia | Anotado en la fila TDD de la sección 6 (decisión de la persona). |

## 8. Limitaciones conocidas

- **Los permisos y el inicio de un miembro solo se prueban con tests.** No hay miembros en una instalación real hasta S-05.
- **Los errores de carga (`401`, `5xx`, sin respuesta) de la lista y del contador solo se prueban con tests de componente.** No se provocaron en la app real.
- **El filtro «Persona» solo ofrece a quien tiene gastos en la lista cargada.** Es lo decidido hasta que llegue `GET /api/v1/users` en S-05.

## 9. Estado en que queda el entorno

- La base desechable `e2e_20261209145216` y su rol se borraron con `npm run e2e:db -- down`.
- `npm run stop` paró los PID 33752 (5173) y 26744 (3000) con su árbol y dejó los puertos libres. La tarea en segundo plano de `run dev` terminó con código 1 por esa parada, como se esperaba.
- Las capturas `team-pending-360.png` y `team-pending-1280.png` están en `.playwright-mcp/`, ignorado por git.
- La base de desarrollo (`taller-sdd-monlau-db-1`) no se tocó: los tests de integración usan y borran su propio esquema.

## 10. Firma

Solo una persona rellena esta sección. Al firmar, responde de la evidencia de este registro.

- Firmado por: <!-- nombre de la persona responsable del change -->
- Fecha: <!-- AAAA-MM-DD -->
- [ ] Confirmo que he revisado la evidencia y que el comportamiento es correcto.

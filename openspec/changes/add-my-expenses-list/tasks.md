# Tasks

Las rutas de los grupos 2 a 5 son relativas a `src/backend/`, y sus tests van en `src/backend/test/`. Las de los grupos 6 a 8 son relativas a `src/frontend/`, y sus tests van en `src/frontend/test/`.

## 1. Contrato

- [x] 1.1 Actualizar `docs/initiatives/expense-tracker-mvp/02-solution.md` con lo aprobado por la persona en la propuesta, antes de escribir código (regla 6.7):
  - Sección 4.1, fila de `GET /api/v1/expenses`: «Qué hace» precisa la respuesta `200 { expenses: [...] }` con cada gasto en la forma de la respuesta del alta, ordenados por fecha descendente y, a igual fecha, del último apuntado al primero, y que `period` es obligatorio salvo con `status=PENDING`; los errores añaden `400 VALIDATION_ERROR` (`REQUIRED` en `period`; `INVALID` en `period`, `status` o `scope`) al `403 FORBIDDEN` que ya lista.
  - Fila de `GET /api/v1/expenses/{id}`: «Qué hace» precisa la forma `{ ...gasto, history: [{ type, actor: { id, name }, at, reason }] }` en orden cronológico, con `reason` `null` sin motivo, y que lo ve quien lo apuntó y cualquier responsable; el `404 NOT_FOUND` incluye un `id` que no es un UUID.
  - Campo *Fecha*: anotar la actualización en `add-my-expenses-list`.
  - No se escribe el `403` temporal de un responsable con `scope=all`.

  Verificar: el diff solo toca esas líneas y `npm run check` pasa.

## 2. Visibilidad y lecturas del gasto (domain y application)

- [x] 2.1 RED: tests de dominio de `canSeeExpense` (D-76): la autora miembro y el autor responsable ven su gasto; otro miembro no; otro responsable sí. Verificar: `npm test -w src/backend` falla en los tests nuevos.
- [x] 2.2 GREEN: añadir a `domain/expenses.ts` `ExpenseEventType`, `ExpenseEvent`, `ExpenseDetail`, `ExpenseListFilter`, los métodos `list` y `findDetail` del puerto `ExpenseRepository` con sus comentarios (orden de la lista, historial cronológico) y `canSeeExpense`. Verificar: los tests de 2.1 pasan, `npm run check:layers` pasa y `npm run typecheck -w src/backend` solo falla en los repositorios que aún no implementan los métodos nuevos.
- [x] 2.3 RED: tests de aplicación de `createListExpenses` con repositorios en memoria (D-78): solo los gastos de quien pide, también para un responsable; filtro por periodo y por estado; `PENDING` sin periodo con gastos de dos periodos; el orden de «Mis gastos de un periodo» y de «Mismo día, el último apuntado primero»; `forbidden` con `scope` `all` y con `authorId`, para un miembro y para un responsable. Tests de `createGetExpense`: `ok` con el historial en orden (`CREATED` y después `REJECTED` con su motivo) para la autora y para un responsable; `not-found` para un miembro ajeno y para un `id` inexistente. Verificar: los tests nuevos fallan.
- [x] 2.4 GREEN: añadir `list` y `findDetail` a `InMemoryExpenseRepository` (mismo orden que D-79, nombres tomados de las cuentas, eventos de `store.expenseEvents`) y escribir `application/list-expenses.ts` y `application/get-expense.ts`, con el comentario de que #26 abrirá `scope=all` y `authorId` a los responsables. Verificar: los tests de 2.3 pasan y `npm run check:layers` pasa.

## 3. Endpoint `GET /api/v1/expenses`

- [x] 3.1 RED: tests de endpoint en `test/api/expenses-list.test.ts` con supertest sobre `createApp`, los servicios reales, repositorios en memoria y `FixedClock`. Cubren los escenarios de «Lista de mis gastos de un periodo» (con la forma completa de cada gasto), «Validación de la consulta de la lista» (cada detalle con `field`, `code` y mensaje en español de D-77, y un valor repetido como `INVALID`) y «Permisos de la lista de gastos» (`401`, `403 PASSWORD_CHANGE_REQUIRED`, y `403 FORBIDDEN` para miembro y responsable con `scope=all` y con `authorId`, sin gastos en el cuerpo). Verificar: los tests fallan.
- [x] 3.2 GREEN: añadir a `api/expenses.ts` el esquema `listQuery` de D-77 con `parseBody` y la ruta `GET /expenses`; recibir `listExpenses` en `AppDependencies` y en `ExpensesRouterDependencies`; añadir `unreachableListExpenses` a `testApp` y adaptar los tests existentes de `createApp` a la nueva dependencia sin cambiar lo que comprueban. Verificar: los tests de 3.1 y todos los de `src/backend` pasan.

## 4. Endpoint `GET /api/v1/expenses/{id}`

- [x] 4.1 RED: tests de endpoint en `test/api/expenses-detail.test.ts`. Cubren «Detalle de un gasto con su historial» (forma completa con `history`, `at` en ISO 8601, `reason` `null`, orden cronológico y responsable que ve un gasto ajeno) y «Permisos del detalle de un gasto» (miembro ajeno, UUID inexistente y `abc` con `404 NOT_FOUND` y el mismo cuerpo, `401` y `403 PASSWORD_CHANGE_REQUIRED`). Verificar: los tests fallan.
- [x] 4.2 GREEN: añadir a `api/expenses.ts` la ruta `GET /expenses/:id` con la comprobación `z.uuid()`, `toExpenseDetailResponse` y los mensajes de D-80; recibir `getExpense` en `AppDependencies`; añadir `unreachableGetExpense` a `testApp`. Verificar: los tests de 4.1 y todos los de `src/backend` pasan.

## 5. Persistencia y cableado

- [x] 5.1 [MANUAL] RED: tests de integración en `test/integration/prisma-expense-repositories.test.ts`, en su esquema (D-63): `list` devuelve solo los gastos de la autora, filtra por periodo y por estado, sin periodo con `PENDING` devuelve los de varios periodos, y ordena por fecha descendente y `createdAt` descendente; `findDetail` devuelve el autor con su nombre y los eventos en orden con su actor y su `reason` (insertando un evento `REJECTED` con Prisma en el test), y `null` para un UUID inexistente; los días `2026-11-30` y `2027-01-01` vuelven iguales como texto. Verificar: con la base de datos levantada, `npm run test:integration` falla en los tests nuevos.
- [x] 5.2 [MANUAL] GREEN: añadir `list` y `findDetail` a `infrastructure/prisma/expense-repository.ts` con las consultas de D-79 y una función `toExpense(row)` que también use `create`; cablear en `main.ts` `createListExpenses` y `createGetExpense` con el mismo repositorio. Verificar: `npm run test:integration` pasa, `npm test -w src/backend` y `npm run typecheck -w src/backend` siguen en verde y el test de proceso de arranque sigue pasando.
- [x] 5.3 REFACTOR: revisar `api/expenses.ts`, los dos servicios, `domain/expenses.ts` y el repositorio (nombres, mensajes en español idénticos a D-77 y D-80, una sola `toExpenseResponse`, que el dominio no importe nada de Express ni de Prisma) sin cambiar el comportamiento. Verificar: `npm test -w src/backend`, `npm run typecheck` y `npm run check:layers` siguen en verde.

## 6. Interfaz: fechas, etiquetas y cliente

- [x] 6.1 RED: crear `test/setup-timezone.ts` (asigna `process.env.TZ = "Europe/Madrid"`) y añadirlo a `test.setupFiles` de `vite.config.ts`; tests de `app/dates.ts`: `previousMonth` y `nextMonth` de `2027-01` y `2026-12`; `currentMonthInBrowser` con `vi.setSystemTime`; `dateLabel("2026-12-05")` es «05/12/2026»; `instantLabel` de `2026-12-09T09:30:00.000Z` es `09/12/2026` y `10:30`, y de `2026-12-31T22:59:00.000Z` y `2026-12-31T23:00:00.000Z` cae a cada lado de la medianoche de Madrid. Tests de `app/statuses.ts`: las etiquetas de los tres estados, de las cuatro opciones del filtro y de los cuatro eventos. Verificar: `npm test -w src/frontend` falla en los tests nuevos y no por la zona (si `instantLabel` no ve la zona fijada, aplicar la alternativa de *Risks* de `design.md` y anotarlo).
- [x] 6.2 GREEN: añadir a `app/dates.ts` `currentMonthInBrowser`, `previousMonth`, `nextMonth`, `dateLabel` e `instantLabel`, y escribir `app/statuses.ts`. Verificar: los tests de 6.1 y los existentes de `dates` pasan.
- [x] 6.3 RED: tests de `app/api/client.ts` con `fetch` simulado: `listMyExpenses` pide `/api/v1/expenses?period=2026-12` y, con estado, `&status=PENDING`; devuelve `ok` con los gastos con `200`, `unauthenticated` con `401`, y `unavailable` con `403`, `5xx` o si `fetch` rechaza. `getExpense` pide `/api/v1/expenses/{id}` y devuelve `ok` con el detalle, `not-found` con `404`, `unauthenticated` con `401` y `unavailable` en los demás casos. Verificar: los tests nuevos fallan.
- [x] 6.4 GREEN: añadir a `app/api/client.ts` `listMyExpenses`, `getExpense`, los tipos `ExpenseStatus`, `ExpenseEvent` y `ExpenseDetail` y sus tipos de resultado. Verificar: los tests de 6.3 pasan.

## 7. Interfaz: pantallas «Mis gastos» y detalle

- [x] 7.1 RED: tests de `MyExpensesScreen` con Testing Library, user-event, `fetch` simulado y el reloj del navegador fijado. Cubren «Un gasto en la lista», «Mes sin gastos», el título y el mes, «Ir al mes anterior», «No se pasa del mes en curso», «Cambio de año», «Elegir un estado», «Ningún gasto con ese estado», «El filtro se mantiene al cambiar de mes» (la pantalla avisa con el nuevo `place`), el aviso recibido, «Servicio no disponible en la lista» con «Reintentar», `401` y que tocar un gasto avisa con su `id`. Verificar: los tests fallan.
- [x] 7.2 GREEN: escribir `app/MyExpensesScreen.tsx` según D-81 (pantalla controlada, `useEffect` con `AbortController`, cada gasto como `button`) y sus estilos pensados primero para el móvil en `app/styles.css`. Verificar: los tests de 7.1 pasan y `npm run typecheck -w src/frontend` no da errores.
- [x] 7.3 RED: tests de `ExpenseDetailScreen`: «Abrir el detalle» (datos, «Apuntado por Marta el 09/12/2026 a las 10:30.» y el evento «Apuntado»), «Eventos de decisión en el historial» (orden, etiquetas y motivos), «Gasto no disponible», «Servicio no disponible en el detalle» con «Reintentar», `401` y «Volver a la lista». Verificar: los tests fallan.
- [x] 7.4 GREEN: escribir `app/ExpenseDetailScreen.tsx` según D-81 y sus estilos. Verificar: los tests de 7.3 pasan y `npm run typecheck -w src/frontend` no da errores.

## 8. Interfaz: navegación

- [x] 8.1 RED: tests de `App` y `HomeScreen`: el inicio muestra «Mis gastos» y pulsarlo pide la lista del mes en curso; «Volver al inicio»; tocar un gasto abre el detalle y «Volver a la lista» conserva mes y filtro; «Apuntar gasto» desde la lista y «Cancelar desde mis gastos» vuelve con mes y filtro; «Cancelar» desde el inicio vuelve al inicio; el `201` lleva a «Mis gastos» en el periodo del gasto con «Aviso del gasto apuntado» y con «Periodo distinto del mes de la fecha» y vuelve a pedir la lista; `401` desde la lista y desde el detalle lleva al acceso. Adaptar a la lista como destino los tests actuales de `App-expenses.test.tsx` que esperan el aviso en el inicio, sin cambiar los textos que comprueban; los demás tests de `HomeScreen` y `App` siguen sin cambios. Verificar: los tests nuevos y los adaptados fallan.
- [x] 8.2 GREEN: añadir a `app/App.tsx` los estados `my-expenses` y `expense-detail` y el `origin` de `new-expense` de D-81, y a `app/HomeScreen.tsx` el botón «Mis gastos». Verificar: los tests de 8.1 y todos los de `src/frontend` pasan, y `npm run typecheck -w src/frontend` no da errores.
- [x] 8.3 REFACTOR: revisar los textos (idénticos a la spec), que toda etiqueta salga de `categories.ts` o `statuses.ts`, que todo importe pase por `formatEuros` y el CSS (sin anchos fijos), sin cambiar el comportamiento. Verificar: `npm test -w src/frontend` y `npm run build -w src/frontend` siguen en verde.

## 9. Comprobación de punta a punta y validación

- [x] 9.1 [MANUAL] Prueba de punta a punta con la aplicación arrancada sobre una base desechable de `npm run e2e:db` (cuentas con contraseñas aleatorias; nunca la instalación ni las credenciales de la persona), en Edge a 360 px y en escritorio, en este orden:
  1. Paso irreversible: `npm run e2e:db -- up`, que crea la base, aplica las migraciones e instala dos responsables. Comprobar que no aparece ninguna migración nueva de este change.
  2. `npm run e2e:db -- run dev`; entrar con el primer responsable y cambiar su contraseña temporal.
  3. Pulsar «Mis gastos»: el mes en curso, sin gastos, con su mensaje; «Mes siguiente» desactivado.
  4. Desde la lista, apuntar tres gastos: dos de este mes con fechas distintas y uno con fecha del mes anterior al inicio; tras cada uno, ver la lista del periodo con el aviso, y el orden de la spec.
  5. Filtrar por «Pendientes», «Aprobados» y «Todos»; ir al mes anterior y volver, con el filtro conservado.
  6. Abrir el detalle de un gasto: datos, «Apuntado por …» con la hora local e historial; «Volver a la lista» con mes y filtro.
  7. Cerrar sesión, entrar con el segundo responsable y cambiar su contraseña: su lista no tiene los gastos del primero.
  8. Comprobar que no hay desplazamiento horizontal en la lista, el detalle ni el inicio, a 360 px y en escritorio.
  9. `npm run e2e:db -- down`.

  El `404` de un miembro sobre un gasto ajeno no se puede probar a mano (no hay miembros hasta S-05): lo cubren los tests de endpoint de 4.1. Lo hace la persona, o el agente con el MCP de Playwright si la persona lo autoriza. Verificar: lo comprobado en cada dispositivo queda anotado para `VALIDATION.md` (G-06).

  Estado (2026-12-09): hecho por el agente con el MCP de Playwright (Edge, 360×780 y 1280×800), con la autorización permanente de la persona para las tareas `[MANUAL]` de comprobación, sobre la base `e2e_20261209111056`. Resultado por paso: (1) solo se aplicaron `add_accounts_sessions_installation` y `add_expenses`, ninguna migración nueva; (2) entrada y cambio de contraseña del primer responsable; (3) diciembre de 2026, «No tienes gastos en diciembre de 2026.», «Mes siguiente» desactivado; (4) tres gastos desde la lista (03/12, 07/12 y 20/11), cada uno lleva a diciembre con su aviso, el tercero con «(su fecha es de noviembre de 2026)», orden 07/12, 03/12, 20/11; (5) «Pendientes» con los tres, «Aprobados» con «No tienes gastos con ese estado en diciembre de 2026.», al ir a noviembre se conserva «Aprobados» y al volver «Mes siguiente» queda desactivado otra vez; (6) detalle con los seis datos, «Apuntado por Responsable Prueba Uno el 09/12/2026 a las 12:13.» (11:13 UTC) y el evento «Apuntado»; «Volver a la lista» vuelve a diciembre con «Pendientes»; (7) el segundo responsable ve su lista vacía; (8) `scrollWidth` igual a `clientWidth` (360 y 1280) en la lista, el detalle y el inicio; capturas en `.playwright-mcp/` (ignorado por git); (9) base borrada. La consola solo registra el `401` esperado de `GET /api/v1/me` antes de entrar. Desviación: al parar `run dev`, la API y Vite siguieron vivos (el `TaskStop` solo terminó el proceso de npm); el agente comprobó que eran los suyos por la hora de arranque y los paró.
- [x] 9.2 Ejecutar la suite completa: `npm run check`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:integration` y `npx --no-install openspec validate add-my-expenses-list --strict`; después, preparar el cambio con `git add -A` y ejecutar `npx --no-install lefthook run pre-commit`, para que gitleaks y los demás hooks lo vean antes de validar nada. Verificar: todo en verde, con las salidas anotadas para `VALIDATION.md`.
- [x] 9.3 Ejecutar `/openspec-verify-change` sobre el estado final del change. Corregir sus problemas críticos antes de seguir (la firma pendiente es esperada) y llevar a la persona cada aviso o sugerencia que quede abierto para que decida. Verificar: el resultado y las decisiones de la persona quedan anotados para `VALIDATION.md`.

  Estado (2026-12-09): ningún crítico (las tareas 9.3, 9.4 y la firma eran las únicas abiertas), ningún aviso y dos sugerencias. Decisiones de la persona: (1) corregir *Impact* de `proposal.md`, que listaba `ExpenseFormScreen` como cambiado: corregido; (2) comprobar las cinco etiquetas de categoría al abrir el formulario desde «Mis gastos»: añadido a «Cancelar desde mis gastos» en `App-my-expenses.test.tsx`, con los 192 tests de frontend en verde.
- [x] 9.4 Redactar `openspec/changes/add-my-expenses-list/VALIDATION.md` a partir de `docs/templates/VALIDATION.md`, rellenando las secciones 1 a 9 solo con lo que de verdad se ha ejecutado: cada escenario de la spec con su test, G-01 a G-08 según apliquen (G-04 con los permisos de las dos rutas, G-06 con 9.1; G-07 y G-08 no aplican: no hay escrituras ni migraciones), el gate del slice S-02 (S-02-G2 con los tests de endpoint de 3.1 y 4.1; S-02-G1 y S-02-G3 citando el `VALIDATION.md` archivado de `add-expense-registration`), el resultado de 9.3 y las decisiones de la persona. La sección 10 (firma) queda vacía. Verificar: el fichero existe y `npm run check` pasa.
- [ ] [MANUAL] Validación registrada en VALIDATION.md y firmada por la persona responsable

## Workflow follow-up

- Cuando la persona apruebe la propuesta, sustituir el cuerpo de la sub-issue #23 por el resumen de `proposal.md` (problema, alcance, fuera de alcance y endpoints) con el MCP de GitHub.
- La PR dice `Closes #23` y `Closes #9`: es el último change abierto de S-02 y su `VALIDATION.md` cubre el gate del slice.
- Al archivar, sincronizar la spec de `expenses` en `openspec/specs/` y actualizar la fila de S-02 en la tabla de progreso de `03-slices.md` (fecha de archivado de `add-my-expenses-list`; slice cerrado).
- Con el slice cerrado: tag en `main` y evolución del harness según ADR-0001.

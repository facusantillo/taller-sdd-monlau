# Tasks

Las rutas de los grupos 2 a 5 son relativas a `src/backend/`, y sus tests van en `src/backend/test/`. Las de los grupos 6 a 9 son relativas a `src/frontend/`, y sus tests van en `src/frontend/test/`.

## 1. Contrato

- [x] 1.1 Actualizar las fuentes de verdad con lo aprobado por la persona en la propuesta, antes de escribir código (regla 6.7):
  - `docs/initiatives/expense-tracker-mvp/02-solution.md`, sección 4.1, fila de `GET /api/v1/expenses?period=&status=&authorId=&scope=mine|all`:
    - «Qué hace» añade que `authorId` sin `scope` equivale a `scope=all`, y que un `authorId` que no es de ninguna cuenta da una lista vacía.
    - Errores: `400 VALIDATION_ERROR` (`REQUIRED` en `period`; `INVALID` en `period`, `status`, `scope` o `authorId`, que debe ser un UUID y no se combina con `scope=mine`) y `403 FORBIDDEN` (miembro con `scope=all` o con `authorId`).
  - Misma sección, fila nueva en **Gastos**, después de la lista: `GET /api/v1/expenses/pending-count`, que responde `200 { count }` con los gastos Pendientes de otras personas de cualquier periodo, solo para responsables. Errores: `403 FORBIDDEN` (miembro). RF: RF-11.
  - `02-solution.md`, campo *Fecha*: anotar la actualización en `add-pending-review-list`.

  Verificar: el diff solo toca esas líneas y `npm run check` pasa.

## 2. Lista del equipo (application)

- [x] 2.1 RED: en `test/application/list-expenses.test.ts`, con repositorios en memoria, sustituir el caso «`forbidden` para cualquier rol con `scope: "all"` o `authorId`» por los de D-97:
  - Un responsable con `scope: "all"` recibe los gastos de todo el equipo del periodo, también los suyos, en el orden de D-79.
  - Con `scope: "all"` y `authorId`, solo los de esa persona, también si es él mismo, y una lista vacía para un UUID sin cuenta.
  - Con `scope: "all"`, `status: "PENDING"` y sin periodo, todos los Pendientes del equipo.
  - Un miembro con `scope: "all"`, con y sin `authorId`, recibe `forbidden`.
  - `scope: "mine"` sigue listando solo los del `viewer`.

  Verificar: `npm test -w src/backend` falla en los casos nuevos de responsable.
- [x] 2.2 GREEN:
  - `ExpenseListFilter.authorId` pasa a ser opcional en `domain/expenses.ts` (D-96), con el comentario del puerto actualizado.
  - `InMemoryExpenseRepository.list` solo filtra por autor si viene.
  - En `application/list-expenses.ts`, la entrada pasa a `{ scope: "mine" } | { scope: "all"; authorId? }`, con la lógica de D-97.

  Verificar: los tests de 2.1 pasan, `npm run check:layers` pasa y `npm run typecheck -w src/backend` solo falla en `api/expenses.ts` por la entrada nueva o en `PrismaExpenseRepository`, si TypeScript lo exige.

## 3. Recuento de Pendientes por decidir (application)

- [x] 3.1 RED: tests de `createCountPendingForReview` en `test/application/count-pending-for-review.test.ts`, con repositorios en memoria y gastos preparados con `store.addExpense`:
  - Cuenta los Pendientes ajenos de `2026-11` y `2026-12`.
  - No cuenta los propios, ni los Aprobados ni los Rechazados.
  - Otro responsable obtiene otro número sobre los mismos datos.
  - Da `0` si solo hay Pendientes propios.
  - Un miembro recibe `forbidden`.

  Verificar: los tests nuevos fallan.
- [x] 3.2 GREEN: añadir `countPendingExcept` al puerto `ExpenseRepository` y a `InMemoryExpenseRepository`, y escribir `application/count-pending-for-review.ts` según D-99. Verificar: los tests de 3.1 pasan, `npm run check:layers` pasa y `npm run typecheck -w src/backend` solo falla porque `PrismaExpenseRepository` aún no implementa `countPendingExcept`.

## 4. Endpoints

- [x] 4.1 RED: en `test/api/expenses-list.test.ts`, con supertest sobre `createApp`, los servicios reales y repositorios en memoria:
  - Sustituir el escenario «Un responsable pide todos los gastos antes de tener su lista» por «Un responsable pide todos los gastos».
  - Cubrir «Lista de todos los gastos para responsables» y «Filtrar la lista del equipo por persona», también `authorId` sin `scope` y el UUID sin cuenta.
  - Cubrir «Validación de la consulta de la lista»: `authorId=abc` y `scope=mine&authorId=…` dan `{ field: "authorId", code: "INVALID" }` con el mensaje de D-98, y un miembro con `authorId=abc` recibe `400`, no `403`.
  - Cubrir «Permisos de la lista propia y la del equipo»: el miembro con `authorId` de Luis y con el suyo propio recibe `403 FORBIDDEN`.

  Verificar: los tests nuevos fallan y los de «Mis gastos» siguen pasando.
- [x] 4.2 GREEN: en `api/expenses.ts`, `listQuery` con `authorId: z.uuid().optional()` y el fallo `INVALID` con `scope=mine`, el mensaje de `authorId` en `LIST_QUERY_MESSAGES` y el ámbito resuelto en el handler (D-98). Actualizar el comentario de `expensesRouter`. Verificar: los tests de 4.1 y todos los de `src/backend` pasan.
- [x] 4.3 RED: tests de endpoint en `test/api/expenses-pending-count.test.ts` (gate S-04-G1, parte del contador):
  - Cubrir «Cuántos gastos esperan decisión»: los tres de Ana, propios excluidos (también el `3` de Luis), decididos excluidos, el recuento tras aprobar con `POST /approve`, el `0` y los parámetros ignorados.
  - Cubrir «Permisos del recuento de gastos por decidir»: `401`, `403 PASSWORD_CHANGE_REQUIRED` y `403 FORBIDDEN` a un miembro, sin `count`.

  Verificar: los tests fallan.
- [x] 4.4 GREEN: la ruta `GET /expenses/pending-count` en `expensesRouter`, antes de `/expenses/:id`, con `requireSession` y `requireManager` (D-100). `countPendingForReview` en `AppDependencies` y en `ExpensesRouterDependencies`, con un `unreachable…` en `testApp`. Los tests existentes de `createApp` se adaptan a la nueva dependencia sin cambiar lo que comprueban. Verificar: los tests de 4.3 y todos los de `src/backend` pasan.

## 5. Persistencia y cableado

- [x] 5.1 [MANUAL] RED: tests de integración en `test/integration/prisma-expense-repositories.test.ts`, en su esquema (D-63):
  - `list` sin `authorId` devuelve los gastos de varios autores del periodo, en el orden de D-79, y con `status: "PENDING"` sin periodo, los Pendientes de todos.
  - `countPendingExcept` cuenta los Pendientes de otros autores de cualquier periodo, y no los del autor indicado ni los decididos.

  Necesita `DATABASE_URL`. Verificar: `npm run test:integration` falla en los casos nuevos.
- [x] 5.2 [MANUAL] GREEN: `PrismaExpenseRepository.list` con `authorId` opcional y `countPendingExcept` con `expense.count` (D-96, D-99). Cablear en `main.ts` `createCountPendingForReview` con el mismo repositorio. Verificar: `npm run test:integration` pasa, `npm test -w src/backend` y `npm run typecheck -w src/backend` siguen en verde y el test de proceso de arranque sigue pasando.
- [x] 5.3 REFACTOR: revisar sin cambiar el comportamiento:
  - Comentarios que aún digan que `scope=all` está prohibido para todos (`list-expenses.ts`, `api/expenses.ts`, el puerto).
  - Duplicación entre los tests de lista nuevos y los existentes.

  Verificar: `npm test -w src/backend`, `npm run check:layers` y `npm run typecheck -w src/backend` siguen en verde.

## 6. Interfaz: cliente

- [x] 6.1 RED: tests con `fetch` simulado:
  - En `test/client-expenses-read.test.ts`, `listExpenses`:
    - Sin `scope` pide la misma URL que pedía `listMyExpenses`.
    - Con `scope: "all"`, `status: "PENDING"` y sin `period`, pide `/api/v1/expenses?status=PENDING&scope=all`.
    - Con `authorId`, lo añade a la URL.
    - Un `403` da `unavailable`.
  - En `test/client-expenses-review.test.ts`, `getPendingCount`: `200` da `ok` con `count`, `401` da `unauthenticated`, y `403`, `500` o un fallo de red dan `unavailable`.

  Verificar: los tests nuevos fallan.
- [x] 6.2 GREEN: en `app/api/client.ts`, renombrar `listMyExpenses` a `listExpenses` con los parámetros de D-101 y añadir `getPendingCount`. Actualizar sus usos en `MyExpensesScreen` y en los tests sin cambiar lo que comprueban. Verificar: los tests de 6.1 y los existentes del cliente y de `MyExpensesScreen` pasan, y `npm run typecheck -w src/frontend` no da errores.

## 7. Interfaz: contador en el inicio

- [x] 7.1 RED: en `test/HomeScreen.test.tsx`, con `fetch` simulado:
  - Un responsable con `count` 3, 1 y 0 ve los textos de D-103 y el botón «Gastos del equipo», que llama a `onTeamExpenses`.
  - Mientras carga, no hay texto de contador y sí botón.
  - Un `401` llama a `onLoggedOut`.
  - Un `5xx`, un `403` o un fallo de red muestran el texto de error y el botón.
  - Un miembro no pide el recuento y no ve ni el contador ni el botón.

  Verificar: los tests nuevos fallan y los existentes del inicio pasan.
- [x] 7.2 GREEN: `HomeScreen` con `onTeamExpenses` y el recuento al montarse para un responsable (D-102, D-103), con estilos sin anchos fijos. Verificar: los tests de 7.1 pasan y `npm run typecheck -w src/frontend` solo falla donde `App` aún no pasa `onTeamExpenses`.

## 8. Interfaz: pantalla «Gastos del equipo»

- [x] 8.1 RED: tests de `TeamExpensesScreen` en `test/TeamExpensesScreen.test.tsx`, con `fetch` simulado y el reloj del navegador fijado en diciembre de 2026. Cubren los escenarios de las specs:
  - «Pantalla «Gastos del equipo»»: autor, marca «Tuyo» solo en los propios y «Volver al inicio».
  - «Pendientes de todos los meses en «Gastos del equipo»»: la URL, el título, sin navegación de mes, el periodo de cada gasto, el vacío y elegir otro estado.
  - «Gastos del equipo por mes»: cambiar de mes, «Pendientes» de un mes, los dos vacíos y el botón para volver a los Pendientes de todos los meses.
  - «Filtro «Persona» en «Gastos del equipo»»: opciones sin repetir y por orden alfabético, elegir una persona (las opciones siguen), en el modo sin mes, la vuelta a «Todas» al cambiar de mes y la lista vacía.
  - «Errores al cargar «Gastos del equipo»»: el `401`, y el `5xx`, el `403` o la falta de respuesta, con «Reintentar».

  Verificar: los tests fallan.
- [x] 8.2 GREEN: escribir `app/TeamExpensesScreen.tsx` como pantalla controlada con `TeamPlace` (D-102) y los textos de D-103. Reutilizar `dates`, `money`, `categories` y `statuses`, y añadir los estilos de la marca «Tuyo» y del autor sin anchos fijos. Verificar: los tests de 8.1 pasan y `npm run typecheck -w src/frontend` no da errores en la pantalla.

## 9. Interfaz: navegación en `App`

- [x] 9.1 RED: en `test/App-team-expenses.test.tsx`, con el cliente simulado:
  - Inicio de un responsable → «Gastos del equipo» en «Pendientes de todos los meses».
  - Tocar un gasto abre el detalle, y «Volver a la lista» vuelve al mismo modo, mes, estado y persona, pidiendo la lista de nuevo («Detalle desde «Gastos del equipo»»).
  - Aprobar desde el detalle y volver: el gasto ya no aparece. «Volver al inicio» pide de nuevo el recuento («El contador se pide de nuevo al volver al inicio»).
  - Un gasto propio marcado «Tuyo» abre un detalle con «Editar» y «Borrar». La edición y el borrado vuelven al detalle y a «Gastos del equipo».
  - «Mis gastos» sigue volviendo a «Mis gastos» desde el detalle y la edición.

  Verificar: los tests nuevos fallan y los de `App-*.test.tsx` existentes pasan.
- [x] 9.2 GREEN: en `App.tsx`, el estado `team-expenses` con su `TeamPlace`, y el origen `back` del detalle y de la edición en lugar de `place` (D-102). `onTeamExpenses` en el inicio y el comentario de `App` actualizado. Verificar: los tests de 9.1 y todos los de `src/frontend` pasan, y `npm run typecheck -w src/frontend` y `npm run build -w src/frontend` no dan errores.
- [x] 9.3 REFACTOR: revisar sin cambiar el comportamiento:
  - Duplicación entre `MyExpensesScreen` y `TeamExpensesScreen` en la navegación de mes y el filtro de estado. Extraer un componente solo si deja las dos más simples.
  - El CSS, sin anchos fijos.

  Verificar: `npm test -w src/frontend` y `npm run build -w src/frontend` siguen en verde.

## 10. Comprobación de punta a punta y validación

- [x] 10.1 [MANUAL] Prueba de punta a punta del flujo de decidir (S-04-G3, G-06). Se hace con la aplicación arrancada sobre una base desechable de `npm run e2e:db`, con las cuentas de contraseñas aleatorias. Nunca se usan la instalación ni las credenciales de la persona, ni se copian contraseñas en ningún registro. Se hace en Edge a 360 px y en escritorio, en este orden:
  1. Paso irreversible: `npm run e2e:db -- up`, que crea la base, aplica las migraciones e instala dos responsables. Comprobar que no aparece ninguna migración nueva de este change.
  2. `npm run e2e:db -- run dev`. Entrar con el primer responsable (R1), cambiar su contraseña temporal y apuntar «Taxi», «Parking» y «Tren» en este mes.
  3. Entrar con el segundo responsable (R2) en otra ventana privada, cambiar su contraseña temporal y apuntar «Comida».
  4. Antes de decidir, como R2:
     - El inicio muestra «3 gastos esperan tu decisión.».
     - «Gastos del equipo» abre «Pendientes de todos los meses» con los cuatro gastos. «Comida» lleva la marca «Tuyo», y cada gasto muestra su autor y su periodo.
     - Abrir «Comida»: «Editar» y «Borrar», sin «Aprobar» ni «Rechazar». Volver a la lista.
     - El filtro «Persona» ofrece los dos nombres. Al elegir R1, solo quedan sus tres gastos.
     - Como R1, el inicio muestra «1 gasto espera tu decisión.».
  5. Pasos irreversibles, porque no hay reversión hasta S-06. A 360 px y como R2:
     - Abrir «Taxi» desde la lista y aprobarlo: «Gasto aprobado.».
     - «Volver a la lista» vuelve con el filtro de R1 y sin «Taxi».
     - Abrir «Parking», rechazarlo con el motivo «Falta el ticket»: «Gasto rechazado.».
  6. Después de decidir:
     - Como R2, el inicio muestra «1 gasto espera tu decisión.».
     - En el modo por mes, con el estado «Aprobados», aparece «Taxi».
     - Como R1, «Mis gastos» muestra «Taxi» como «Aprobado» y «Parking» como «Rechazado», con «Motivo: Falta el ticket» y el autor de la decisión en su detalle.
  7. Repetir en escritorio la navegación de la lista (modos, mes, estado y persona) sin decidir nada más.
  8. Comprobar que no hay desplazamiento horizontal en el inicio, la lista ni el detalle, a 360 px y en escritorio.
  9. Parar el servidor y ejecutar `npm run stop` (puertos 3000 y 5173 libres), y después `npm run e2e:db -- down`.

  Lo hace la persona, o el agente con el MCP de Playwright, con la autorización permanente de la persona para las tareas `[MANUAL]` de comprobación. Verificar: lo comprobado en cada paso y dispositivo queda anotado para `VALIDATION.md` (S-04-G3 y G-06 del slice).

  Estado (2026-12-09): hecho por el agente con el MCP de Playwright (Edge, 360×780 y 1280×800, R2 en un contexto aislado) sobre la base `e2e_20261209145216` (mes de inicio `2026-12`). Ninguna contraseña se ha copiado a este registro.
  1. Solo se aplicaron `add_accounts_sessions_installation` y `add_expenses`: ninguna migración nueva.
  2. R1 entró, cambió su contraseña (el inicio ya mostraba «Ningún gasto espera tu decisión.») y apuntó «Taxi» (18,40 €), «Parking» (6,00 €) y «Tren» (42,10 €).
  3. R2 entró, cambió su contraseña y apuntó «Comida» (12,50 €).
  4. Antes de decidir:
     - El inicio de R2 mostró «3 gastos esperan tu decisión.».
     - «Gastos del equipo» abrió «Pendientes de todos los meses» con los cuatro gastos, cada uno con autor y periodo («diciembre de 2026»), y «Tuyo» solo en «Comida».
     - El detalle de «Comida» ofreció «Editar», «Borrar» y «Volver a la lista», sin «Aprobar» ni «Rechazar».
     - «Persona» ofreció «Todas», «Responsable Prueba Dos» y «Responsable Prueba Uno». Con R1 quedaron «Tren», «Parking» y «Taxi».
     - El inicio de R1 mostró «1 gasto espera tu decisión.».
  5. Pasos irreversibles, a 360 px y como R2:
     - Aprobar «Taxi» mostró «Gasto aprobado.», «Aprobado» y el evento «Aprobado · Responsable Prueba Dos».
     - «Volver a la lista» volvió a los Pendientes con R1 elegido y sin «Taxi» («Tren», «Parking»).
     - Rechazar «Parking» con «Falta el ticket» mostró «Gasto rechazado.» y «Motivo: Falta el ticket».
  6. Después de decidir:
     - El inicio de R2 mostró «1 gasto espera tu decisión.».
     - En escritorio, «Aprobados» pasó a «diciembre de 2026» con navegación de mes y solo «Taxi».
     - «Mis gastos» de R1 mostró «Tren» Pendiente, «Parking» Rechazado y «Taxi» Aprobado. El detalle de «Parking» mostró «Rechazado · Responsable Prueba Dos» y «Motivo: Falta el ticket».
  7. En escritorio:
     - «Todos» con «Responsable Prueba Dos» dejó solo «Comida».
     - «Mes anterior» pasó a noviembre con «Persona» en «Todas», «No hay gastos del equipo en noviembre de 2026.» y «Mes siguiente» activado.
     - «Pendientes de todos los meses» volvió a ese modo con «Comida» y «Tren».
  8. `scrollWidth` igual a `clientWidth` en el inicio, la lista y los detalles, a 360 y a 1280. Capturas `team-pending-360.png` y `team-pending-1280.png` en `.playwright-mcp/` (ignorado por git).
  9. `npm run stop` paró los PID 33752 (5173) y 26744 (3000) con su árbol y dejó los puertos libres, y `npm run e2e:db -- down` borró la base.

  La consola solo registra el `401` esperado de `GET /api/v1/me` antes de entrar.
- [x] 10.2 Ejecutar la suite completa: `npm run check`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:integration` y `npx --no-install openspec validate add-pending-review-list --strict`. Después, preparar el cambio con `git add -A` y ejecutar `npx --no-install lefthook run pre-commit`, para que gitleaks y los demás hooks lo vean antes de validar nada. Verificar: todo en verde, con las salidas anotadas para `VALIDATION.md`.
- [x] 10.3 Ejecutar `/openspec-verify-change` sobre el estado final del change. Corregir sus problemas críticos antes de seguir (la firma pendiente es esperada) y llevar a la persona cada aviso o sugerencia que quede abierto para que decida. Verificar: el resultado y las decisiones de la persona quedan anotados para `VALIDATION.md`.

  Estado (2026-12-09): el verify no encontró ningún crítico de implementación ni ningún aviso; solo seguían abiertas 10.3, 10.4 y la firma. Dejó tres sugerencias, y la persona decidió:
  1. El texto «No hay gastos con esos filtros.» en «Pendientes de todos los meses» con persona: anotarlo en la sección 4 de `VALIDATION.md`.
  2. El aviso «Gasto borrado: …» en «Gastos del equipo» tras borrar un gasto propio: anotarlo en la sección 4.
  3. El RED de integración de `list` sin `authorId`, que no falló porque Prisma ignora un `undefined`: anotarlo en la fila TDD de `VALIDATION.md`.
- [x] 10.4 Redactar `openspec/changes/add-pending-review-list/VALIDATION.md` a partir de `docs/templates/VALIDATION.md`. Las secciones 1 a 9 se rellenan solo con lo que de verdad se ha ejecutado:
  - Cada escenario de las specs con su test.
  - G-01 a G-08 según apliquen: G-04 con los permisos de la lista y de `pending-count`; G-06 con 10.1. G-05, G-07 y G-08 no aplican: no hay reglas de fecha nuevas, ni escrituras, ni migraciones.
  - El gate del slice S-04 entero, porque este change lo cierra:
    - S-04-G1: la parte de decisiones con los tests de `add-expense-decisions`, y la del contador con 4.3.
    - S-04-G2: con los tests de `add-expense-decisions`.
    - S-04-G3: con 10.1.
  - El resultado de 10.3 y las decisiones de la persona.

  La sección 10 (firma) queda vacía. Verificar: el fichero existe y `npm run check` pasa.
- [ ] [MANUAL] Validación registrada en VALIDATION.md y firmada por la persona responsable

## Workflow follow-up

- Cuando la persona apruebe la propuesta, sustituir el cuerpo de la sub-issue #26 por el resumen de `proposal.md` (problema, alcance, fuera de alcance y endpoints) con el MCP de GitHub.
- La PR dice `Closes #26` y `Closes #11`: es el último change abierto de S-04, y su `VALIDATION.md` cubre el gate del slice.
- Al archivar, sincronizar las specs de `expenses` y `approvals` en `openspec/specs/`. En la fila de S-04 de `03-slices.md`, anotar `add-pending-review-list` con su fecha en la columna *Archivado* y pasar el estado a «Cerrado». Recogerlo también en el campo *Fecha*.
- Slice cerrado: tag en `main` y evolución del harness con subida de minor, como en los slices anteriores.

# Tasks

Las rutas de los grupos 2 a 5 son relativas a `src/backend/`, y sus tests van en `src/backend/test/`. Las de los grupos 6 a 8 son relativas a `src/frontend/`, y sus tests van en `src/frontend/test/`.

## 1. Contrato

- [x] 1.1 Actualizar las fuentes de verdad con lo aprobado por la persona en la propuesta, antes de escribir código (regla 6.7):
  - `docs/initiatives/expense-tracker-mvp/02-solution.md`, sección 4.1, fila de `GET /api/v1/expenses/{id}`: el detalle incluye `updatedAt`.
  - Misma sección, fila de `POST /api/v1/expenses/{id}/approve`:
    - «Qué hace»: aprueba un gasto Pendiente de otra persona (solo responsables) con `{ updatedAt }`, el `updatedAt` del detalle revisado, y responde `200` con el detalle en la forma de `GET /api/v1/expenses/{id}`.
    - Errores: `400 VALIDATION_ERROR` (`updatedAt`: `REQUIRED`, `INVALID`), `403 FORBIDDEN` (miembro), `403 OWN_EXPENSE`, `404 NOT_FOUND` (inexistente o `id` que no es un UUID), `409 INVALID_STATE`, `409 EXPENSE_CHANGED` (el gasto cambió después de ese `updatedAt`) y `409 PERIOD_CLOSED`.
  - Misma sección, fila de `POST /api/v1/expenses/{id}/reject`: lo mismo con `{ reason, updatedAt }`. El motivo se guarda recortado y, en el `400`, `reason` lleva `REQUIRED`, `INVALID` y `REASON_LENGTH`.
  - `02-solution.md`, campo *Fecha*: anotar la actualización en `add-expense-decisions`.

  Verificar: el diff solo toca esas líneas y `npm run check` pasa.

## 2. Regla de decisión (domain)

- [x] 2.1 RED: tests de dominio en `test/domain/expense-decision.test.ts`.
  - `checkDecision` (D-89):
    - Un responsable ajeno con un gasto Pendiente y el mismo `updatedAt` da `allowed`.
    - Un miembro, sobre un gasto propio y sobre uno ajeno, da `forbidden`.
    - El responsable autor da `own-expense`, también con el gasto Aprobado.
    - Un responsable ajeno con el gasto Aprobado y con el gasto Rechazado da `not-pending`, también con otro `updatedAt`.
    - Un responsable ajeno con el gasto Pendiente y un `updatedAt` un milisegundo anterior o posterior da `changed`.
  - `checkReason`:
    - «Falta el ticket» y «  Falta el ticket  » dan «Falta el ticket».
    - `""` y «   » dan `REQUIRED`.
    - 500 caracteres, y 500 con espacios alrededor, dan `ok`; 501 tras recortar dan `REASON_LENGTH`.

  Verificar: `npm test -w src/backend` falla en los tests nuevos.
- [x] 2.2 GREEN: añadir a `domain/expenses.ts` lo de D-89 y D-91:
  - `REASON_MAX_LENGTH`, `DecisionCheck`, `checkDecision`, `ReasonCheck` y `checkReason`.
  - `updatedAt` en `ExpenseDetail`; `ExpenseDecision` y `DecisionWrite`.
  - El método `decide` del puerto `ExpenseRepository`, con su comentario.
  - `findDetail` devuelve `updatedAt` en `InMemoryExpenseRepository` y en `infrastructure/prisma/expense-repository.ts`.

  Verificar: los tests de 2.1 pasan, `npm run check:layers` pasa, los tests existentes de `src/backend` siguen pasando y `npm run typecheck -w src/backend` solo falla porque los dos repositorios aún no implementan `decide`.

## 3. Servicio `decideExpense` (application)

- [x] 3.1 RED: tests de aplicación de `createDecideExpense` en `test/application/decide-expense.test.ts`, con repositorios en memoria y `FixedClock`. Hoy es 2026-12-09; el reloj avanza entre el alta, la edición y la decisión.
  - «Ana aprueba el gasto de Marta»: `ok` con `APPROVED`, `updatedAt` igual a ahora, los datos y el `createdAt` sin cambiar y el evento `APPROVED` de Ana al final del historial, con `reason` `null`.
  - «Ana rechaza el gasto de Marta»: `ok` con `REJECTED` y el evento con el motivo recortado.
  - `invalid` con `{ field: "reason", code }` para un motivo vacío, solo con espacios o de 501 caracteres, también sobre un gasto propio, inexistente o ya decidido (el motivo va antes que el gasto).
  - `forbidden` para un miembro; `not-found` para un `id` inexistente; `own-expense` para el responsable autor; `invalid-state` para un gasto Aprobado y para uno Rechazado, preparados con `store.addExpense` y `store.addEvent`.
  - `changed` con un `seenUpdatedAt` distinto del gasto, y `invalid-state` antes que `changed`.
  - Las carreras de D-91: un repositorio cuyo `decide` encuentra el gasto ya decidido, editado o borrado da `invalid-state`, `changed` o `not-found`, sin eventos nuevos.
  - Tras cada caso, el estado guardado coincide con el último evento del historial (G-07).

  Verificar: los tests nuevos fallan.
- [x] 3.2 GREEN: añadir `decide` a `InMemoryExpenseRepository`, con las mismas condiciones y en el mismo orden que D-91, añadiendo el evento a `store.expenseEvents`. Escribir `application/decide-expense.ts` con el orden de D-92. Verificar: los tests de 3.1 pasan, `npm run check:layers` pasa y `npm run typecheck -w src/backend` solo falla porque `PrismaExpenseRepository` aún no implementa `decide`.

## 4. Endpoints

- [x] 4.1 RED: en `test/api/expenses-detail.test.ts`, el detalle trae `updatedAt`:
  - Igual a `createdAt` al apuntar.
  - El de la edición tras un `PUT`, con `createdAt` sin cambiar.
  - En `test/api/expenses-detail.test.ts` o en los ficheros de cada ruta: la lista, el alta y la edición no traen `updatedAt` («updatedAt solo en el detalle»).

  Verificar: los tests nuevos fallan y los existentes pasan.
- [x] 4.2 GREEN: `toExpenseDetailResponse` en `api/expenses.ts` añade `updatedAt` (D-93). Verificar: los tests de 4.1 y todos los de `src/backend` pasan.
- [x] 4.3 RED: tests de endpoint en `test/api/expenses-decisions.test.ts`, con supertest sobre `createApp`, los servicios reales, repositorios en memoria y `FixedClock`. Cubren:
  - «Aprobar un gasto Pendiente de otra persona»: la forma completa del detalle, la decisión guardada en el detalle y en la lista, los datos sin cambiar y las claves de más ignoradas.
  - «Rechazar un gasto Pendiente de otra persona con motivo»: motivo recortado y de 500 caracteres.
  - «Validación del cuerpo de una decisión»: cada detalle con `field`, `code` y el mensaje de D-93, también el cuerpo que no es JSON; tras el `400`, el gasto y su historial no cambian.
  - «Permisos para decidir sobre un gasto»: `401`; `403 PASSWORD_CHANGE_REQUIRED`; los cuatro casos del miembro con `403 FORBIDDEN`; `403 OWN_EXPENSE` al aprobar y al rechazar, con sus mensajes; `404` con el mismo cuerpo para un UUID inexistente y para `abc`.
  - «Solo se decide sobre un gasto Pendiente», con los mensajes de D-93.
  - «Se decide sobre el gasto que se ha revisado», con la edición hecha de verdad por `PUT`.
  - Los cuatro escenarios de «Orden de los errores al decidir».

  Verificar: los tests fallan.
- [x] 4.4 GREEN:
  - `api/require-manager.ts` con `requireManager` (D-90).
  - `OWN_EXPENSE` y `EXPENSE_CHANGED` en `ErrorCode` (`api/errors.ts`), y `REASON_LENGTH` en el `code` de `FieldError` (`api/validation.ts`).
  - En `api/expenses.ts`: `decisionBody`, `rejectBody`, sus mensajes y las rutas `POST /expenses/:id/approve` y `POST /expenses/:id/reject` según D-93.
  - `decideExpense` en `AppDependencies` y en `ExpensesRouterDependencies`; `unreachableDecideExpense` en `testApp`. Los tests existentes de `createApp` se adaptan a la nueva dependencia sin cambiar lo que comprueban.

  Verificar: los tests de 4.3 y todos los de `src/backend` pasan.

## 5. Persistencia y cableado

- [x] 5.1 [MANUAL] RED: tests de integración en `test/integration/prisma-expense-repositories.test.ts`, en su esquema (D-63):
  - `findDetail` devuelve `updatedAt` con milisegundos.
  - `decide` cambia `status` y `updatedAt`, añade el evento con `type`, `actorId`, `at` y `reason`, y devuelve el detalle con el evento al final.
  - Sin cambiar nada: sobre un gasto con estado `APPROVED` (y su evento, insertados con Prisma en el test), `not-pending`; con otro `seenUpdatedAt`, `changed`; sobre un UUID inexistente, `gone`.
  - Con `Promise.all`: dos `decide` del mismo gasto dan uno `done` y otro `not-pending`, con un único evento de decisión y el estado del evento ganador (S-04-G2).
  - Con `Promise.all`: un `decide` y un `update` dan `done` y `not-pending`, o `changed` y `done`. Nunca queda un gasto Aprobado con datos posteriores a su `seenUpdatedAt`.

  Verificar: con la base de datos levantada, `npm run test:integration` falla en los tests nuevos.
- [x] 5.2 [MANUAL] GREEN: añadir `decide` a `infrastructure/prisma/expense-repository.ts` con la escritura condicional de D-91, en una `$transaction` interactiva con `missedDecision`. Cablear en `main.ts` `createDecideExpense` con el mismo repositorio y reloj. Verificar: `npm run test:integration` pasa, `npm test -w src/backend` y `npm run typecheck -w src/backend` siguen en verde y el test de proceso de arranque sigue pasando.
- [x] 5.3 REFACTOR: revisar sin cambiar el comportamiento:
  - `domain/expenses.ts`, `application/decide-expense.ts`, `api/require-manager.ts`, `api/expenses.ts` y el repositorio.
  - Nombres; mensajes idénticos a D-90 y D-93; una sola `toExpenseDetailResponse`; `missedWrite` y `missedDecision` sin duplicar la lectura.
  - Que el dominio no importe nada de Express ni de Prisma.

  Verificar: `npm test -w src/backend`, `npm run typecheck` y `npm run check:layers` siguen en verde.

## 6. Interfaz: cliente

- [x] 6.1 RED: tests en `test/client-expenses-decisions.test.ts` con `fetch` simulado.
  - `approveExpense` envía `POST /api/v1/expenses/{id}/approve` con `{ updatedAt }`, y `rejectExpense`, `POST …/reject` con `{ reason, updatedAt }`.
  - Los dos devuelven: `ok` con el detalle (`200`); `invalid` con los errores por campo (`400`); `invalid-state` (`409 INVALID_STATE`); `changed` (`409 EXPENSE_CHANGED`); `not-found` (`404`); `unauthenticated` (`401`); y `unavailable` (`403`, `5xx` o `fetch` rechazado).
  - `getExpense` sigue devolviendo el detalle, ahora con `updatedAt`.

  Verificar: `npm test -w src/frontend` falla en los tests nuevos.
- [x] 6.2 GREEN: añadir `updatedAt` a `ExpenseDetail`, y `approveExpense`, `rejectExpense` y `DecisionResult` a `app/api/client.ts` según D-94. Verificar: los tests de 6.1 y los existentes del cliente pasan y `npm run typecheck -w src/frontend` no da errores.

## 7. Interfaz: formulario del motivo

- [x] 7.1 RED: tests de `RejectExpenseForm` en `test/RejectExpenseForm.test.tsx`, con Testing Library y user-event:
  - Muestra «Motivo del rechazo», «Confirmar rechazo» y «Cancelar».
  - «Cancelar» avisa sin enviar.
  - Un motivo vacío o solo con espacios muestra «Escribe el motivo del rechazo.», y uno de 501 caracteres, «El motivo no puede tener más de 500 caracteres.»; en los dos casos no se envía.
  - Un motivo válido se envía recortado.
  - Un error de campo recibido se muestra junto al campo y conserva el texto.
  - «Confirmar rechazo» está desactivado mientras se envía.

  Verificar: los tests nuevos fallan.
- [x] 7.2 GREEN: escribir `app/RejectExpenseForm.tsx` con `react-hook-form` y el resolver de Zod, según D-95. Verificar: los tests de 7.1 pasan y `npm run typecheck -w src/frontend` no da errores.

## 8. Interfaz: decidir desde el detalle

- [x] 8.1 RED: tests en `test/ExpenseDetailScreen-decisions.test.tsx`, con `fetch` simulado:
  - Los cuatro escenarios de «Aprobar y Rechazar en el detalle».
  - «Aprobar en un toque»: un único `POST` con el `updatedAt` del detalle, y los botones desactivados hasta la respuesta.
  - «Gasto aprobado»: aviso, estado e historial de la respuesta, sin pedir el detalle de nuevo.
  - «Abrir el rechazo», «Cancelar el rechazo» y «Confirmar el rechazo» con el cuerpo exacto.
  - Cada escenario de «Respuesta de la API al decidir en la interfaz»: los dos `409`, que vuelven a pedir el detalle y muestran su aviso; `404`; `401`; el `400` de `reason` en el campo; y el servicio no disponible, que vuelve a activar los botones.
  - En `test/App-decisions.test.tsx`: con un perfil responsable, abrir desde la lista un gasto cuyo detalle simulado es de otra persona y está Pendiente muestra «Aprobar». Con un perfil miembro, no lo muestra.

  Verificar: los tests nuevos fallan y los existentes del detalle y de `App` siguen pasando.
- [x] 8.2 GREEN:
  - `viewerRole`, `decidable`, los botones, el formulario del motivo, los avisos y la recarga de D-95 en `app/ExpenseDetailScreen.tsx`.
  - `viewerRole={profile.role}` desde `app/App.tsx`.
  - Los estilos, pensados primero para el móvil, en `app/styles.css`.

  Verificar: los tests de 8.1 y todos los de `src/frontend` pasan, y `npm run typecheck -w src/frontend` no da errores.
- [x] 8.3 REFACTOR: revisar sin cambiar el comportamiento:
  - Los textos, idénticos a la spec.
  - Que `decidable` y `correctable` no se pisen.
  - Que no haya una segunda forma de mostrar avisos.
  - El CSS, sin anchos fijos.

  Verificar: `npm test -w src/frontend` y `npm run build -w src/frontend` siguen en verde.

## 9. Comprobación de punta a punta y validación

- [x] 9.1 [MANUAL] Prueba de punta a punta con la aplicación arrancada sobre una base desechable de `npm run e2e:db`, con las cuentas de contraseñas aleatorias. Nunca se usan la instalación ni las credenciales de la persona, ni se copian contraseñas en ningún registro. Se hace en Edge a 360 px y en escritorio, en este orden:
  1. Paso irreversible: `npm run e2e:db -- up`, que crea la base, aplica las migraciones e instala dos responsables. Comprobar que no aparece ninguna migración nueva de este change.
  2. `npm run e2e:db -- run dev`. Entrar en la interfaz con el primer responsable, cambiar su contraseña temporal y apuntar dos gastos de este mes, «Taxi» y «Parking».
  3. Antes de decidir:
     - El detalle de «Taxi» muestra «Pendiente», «Editar» y «Borrar», y no muestra «Aprobar» ni «Rechazar»: es un gasto propio.
     - El historial tiene un único evento «Apuntado».
  4. Con `curl` contra `http://localhost:3000`, como el segundo responsable con las credenciales de `.e2e/state.json`:
     - Iniciar sesión y cambiar su contraseña temporal.
     - Pedir el detalle de «Taxi»: `200` con `updatedAt`.
  5. Todavía sin decidir nada:
     - Editar el importe de «Taxi» en la interfaz con el primer responsable. Después, con `curl`, aprobarlo con el `updatedAt` anterior: `409 EXPENSE_CHANGED`. El detalle en la interfaz sigue «Pendiente», con el importe nuevo.
     - Con `curl` y la sesión del primer responsable (su contraseña ya cambiada en el paso 2), intentar aprobar «Parking», que es suyo: `403 OWN_EXPENSE`, y «Parking» sigue «Pendiente».
  6. Pasos irreversibles, porque no hay reversión hasta S-06. Con `curl`, como el segundo responsable:
     - Pedir de nuevo el detalle y aprobar «Taxi» con el `updatedAt` nuevo: `200`.
     - Aprobarlo otra vez: `409 INVALID_STATE`.
     - Rechazar «Parking» con el motivo «Falta el ticket» y su `updatedAt`: `200`.
  7. Después, en la interfaz, con el primer responsable:
     - «Mis gastos» muestra «Taxi» como «Aprobado» y «Parking» como «Rechazado».
     - El detalle de «Parking» muestra «Rechazado», el evento «Rechazado» del segundo responsable con «Motivo: Falta el ticket» y ni «Editar» ni «Borrar».
     - El detalle de «Taxi» muestra el evento «Aprobado».
  8. Comprobar que no hay desplazamiento horizontal en la lista ni en los detalles decididos, a 360 px y en escritorio.
  9. Parar el servidor con todo su árbol de procesos (puertos 3000 y 5173 libres) y ejecutar `npm run e2e:db -- down`.

  «Aprobar» y «Rechazar» en el detalle no se pueden alcanzar desde la interfaz hasta la lista de #26. Los cubren los tests de 7.1 y 8.1, y su prueba manual (S-04-G3, G-06 del flujo de decidir) va en `add-pending-review-list`, como decidió la persona. Lo hace la persona, o el agente con el MCP de Playwright y `curl` si la persona lo autoriza. Verificar: lo comprobado en cada paso y dispositivo queda anotado para `VALIDATION.md` (G-06 parcial).

  Estado (2026-12-09): hecho por el agente con el MCP de Playwright (Edge, 360×780 y 1280×800) y `curl`, con la autorización permanente de la persona para las tareas `[MANUAL]` de comprobación, sobre la base `e2e_20261209135525` (mes de inicio `2026-12`). Ninguna contraseña se ha copiado a este registro.
  1. Solo se aplicaron `add_accounts_sessions_installation` y `add_expenses`: ninguna migración nueva.
  2. El primer responsable entró y cambió su contraseña. Apuntó «Taxi» (18,40 €, Desplazamientos) y «Parking» (6,00 €, Otros).
  3. El detalle de «Taxi» muestra «Pendiente», «Editar», «Borrar» y «Volver a la lista», sin «Aprobar» ni «Rechazar», y un único evento «Apuntado».
  4. El segundo responsable inició sesión (`200`) y cambió su contraseña (`204`). El detalle de «Taxi» dio `200` con `updatedAt` `2026-12-09T13:56:41.943Z`.
  5. Tras editar «Taxi» a 21,90 € en la interfaz, la aprobación con el `updatedAt` anterior dio `409 EXPENSE_CHANGED`, y el detalle siguió «Pendiente» con 21,90 € y «Cambios guardados.». El primer responsable, al aprobar «Parking», recibió `403 OWN_EXPENSE`, y la lista siguió con los dos gastos Pendientes.
  6. Pasos irreversibles:
     - Aprobar «Taxi» con `updatedAt` `2026-12-09T13:57:27.693Z` dio `200`, `APPROVED`, nuevo `updatedAt` y el evento `APPROVED` del segundo responsable.
     - Aprobarlo otra vez dio `409 INVALID_STATE`.
     - Rechazar «Parking» con «Falta el ticket» dio `200`, `REJECTED` y el evento con el motivo.
  7. «Mis gastos» muestra «Parking… Rechazado» y «Taxi 21,90 €… Aprobado». El detalle de «Parking» muestra «Rechazado», «Rechazado · Responsable Prueba Dos…» con «Motivo: Falta el ticket» y solo «Volver a la lista». El de «Taxi» muestra «Aprobado · Responsable Prueba Dos…».
  8. `scrollWidth` igual a `clientWidth` en la lista y en el detalle rechazado a 360, y en el detalle aprobado y la lista a 1280. Capturas `decisions-rejected-360.png` y `decisions-approved-1280.png` en `.playwright-mcp/` (ignorado por git).
  9. `npm run stop` paró los PID 12092 (5173) y 32308 (3000) con su árbol y dejó los puertos libres, y `npm run e2e:db -- down` borró la base.

  La consola solo registra el `401` esperado de `GET /api/v1/me` antes de entrar.
- [x] 9.2 Ejecutar la suite completa: `npm run check`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:integration` y `npx --no-install openspec validate add-expense-decisions --strict`. Después, preparar el cambio con `git add -A` y ejecutar `npx --no-install lefthook run pre-commit`, para que gitleaks y los demás hooks lo vean antes de validar nada. Verificar: todo en verde, con las salidas anotadas para `VALIDATION.md`.
- [x] 9.3 Ejecutar `/openspec-verify-change` sobre el estado final del change. Corregir sus problemas críticos antes de seguir (la firma pendiente es esperada) y llevar a la persona cada aviso o sugerencia que quede abierto para que decida. Verificar: el resultado y las decisiones de la persona quedan anotados para `VALIDATION.md`.

  Estado (2026-12-09): el verify no encontró ningún crítico de implementación; solo seguían abiertas 9.3, 9.4 y la firma. Encontró dos avisos y dos sugerencias. La persona decidió aplicar las cuatro:
  1. Añadir el test de integración «dos aprobaciones simultáneas»: hecho.
  2. Añadir el test de componente del `409 INVALID_STATE` al rechazar: hecho.
  3. Anotar en D-92 y D-93 de `design.md` la comprobación del rol en el servicio y `z.string().min(1)`: hecho.
  4. Añadir `api/validation.ts` y `RejectExpenseForm` al *Impact* de `proposal.md`: hecho.

  Después, 48 tests de integración y 314 de frontend en verde, y `npm run check` y `openspec validate --strict` también.
- [x] 9.4 Redactar `openspec/changes/add-expense-decisions/VALIDATION.md` a partir de `docs/templates/VALIDATION.md`. Las secciones 1 a 9 se rellenan solo con lo que de verdad se ha ejecutado:
  - Cada escenario de las specs con su test.
  - G-01 a G-08 según apliquen: G-04 con los permisos de las dos rutas; G-06 parcial, con 9.1, y lo que queda para #26; G-07 con las carreras de 3.1 y 5.1. G-05 y G-08 no aplican: no hay reglas de fecha nuevas ni migraciones.
  - El gate del slice en lo que cubre este change: S-04-G1 en su parte de decisiones, con 4.3; S-04-G2, con 3.1 y 5.1. Anotar que la parte del contador de S-04-G1 y S-04-G3 son de #26.
  - El resultado de 9.3 y las decisiones de la persona.

  La sección 10 (firma) queda vacía. Verificar: el fichero existe y `npm run check` pasa.
- [ ] [MANUAL] Validación registrada en VALIDATION.md y firmada por la persona responsable

## Workflow follow-up

- Cuando la persona apruebe la propuesta, sustituir el cuerpo de la sub-issue #25 por el resumen de `proposal.md` (problema, alcance, fuera de alcance y endpoints) con el MCP de GitHub.
- La PR dice `Closes #25` y no cierra #11: el slice sigue abierto hasta `add-pending-review-list` (#26), cuyo `VALIDATION.md` cubre el gate del slice.
- Al archivar, sincronizar las specs de `approvals` (nueva) y `expenses` en `openspec/specs/`, y anotar `add-expense-decisions` con su fecha en la columna *Archivado* de la fila de S-04 de `03-slices.md`. El estado del slice sigue «Pendiente».

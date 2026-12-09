# Validación: `add-expense-decisions`

## 1. Qué se ejecutó

- **Commit validado:** `15a1929` en `feat/add-expense-decisions`, sobre `f53d290` (`harness-v1.4.0`, #42).
  - Lo validado fue su árbol de trabajo, preparado entero con `git add -A` antes de los hooks (sección 6), y el commit se hizo con los hooks en verde.
  - Entre la primera pasada de los hooks y el commit cambiaron `tasks.md` y, por las decisiones de la persona sobre el verify (sección 7), dos tests, dos párrafos de `design.md` y una línea de `proposal.md`. Tras esos cambios se volvieron a ejecutar los tests de integración y de frontend, `npm run check` y `openspec validate --strict`, y los hooks con el commit.
  - El commit siguiente solo añade este archivo y la marca de la tarea 9.4 en `tasks.md`. Después solo cambian la sección 10 (la firma) y la marca de la última tarea, que hace la persona.
- **Entorno:** equipo local (Windows 11) con PostgreSQL 16 en Docker (contenedor `taller-sdd-monlau-db-1`).
  - **Tests de integración:** usaron su esquema `it_<marca de tiempo>` de siempre (D-63). Este change no tiene migraciones ni cambia el esquema.
  - **Prueba de punta a punta (tarea 9.1):** sobre la base desechable `e2e_20261209135525` de `npm run e2e:db`, con sus dos responsables de prueba. Sus contraseñas temporales inventadas se leyeron de `.e2e/state.json` y se cambiaron en la prueba por otras inventadas. No se leyó `.env` ni se usaron la instalación ni las credenciales de la persona, y ninguna contraseña aparece en este registro. La base se borró al terminar.
- **Navegador y API:** Edge con el MCP de Playwright (perfil en memoria), a 360 × 780 px y a 1280 × 800 px, con la aplicación en `npm run e2e:db -- run dev` y la zona horaria del equipo en Madrid. Las decisiones se pidieron con `curl` contra `http://localhost:3000`, porque hasta #26 la interfaz no lleva a un responsable al gasto de otra persona (decidido por la persona en la propuesta).
- **Ejecutado por:** el agente (Claude Code), con la autorización permanente de la persona para las tareas `[MANUAL]` de comprobación. El 2026-12-09, aproximadamente de 14:35 a 15:05. **Pendiente de firma.**

## 2. Criterios de aceptación recorridos

Los tests se citan como `fichero › nombre`. Las rutas de backend son relativas a `src/backend/test/` y las de frontend a `src/frontend/test/`. «En real» es lo observado en la tarea 9.1.

### `approvals`: decidir (API)

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Aprobar un gasto Pendiente de otra persona | Ana aprueba el gasto de Marta | Pasa | `api/expenses-decisions.test.ts › Ana aprueba el gasto de Marta: 200 con el detalle Aprobado y el evento APPROVED` (forma completa del detalle); `application/decide-expense.test.ts › Ana aprueba el gasto de Marta: Aprobado, updatedAt del reloj, datos sin cambiar y el evento APPROVED al final`; integración `prisma-expense-repositories.test.ts › decide cambia el estado y updatedAt, añade el evento y devuelve el detalle con el evento al final`. En real: aprobar «Taxi» dio `200`, `APPROVED`, nuevo `updatedAt` y el evento `APPROVED` del segundo responsable con `reason` `null`. |
| Aprobar un gasto Pendiente de otra persona | La aprobación queda guardada | Pasa | `api/expenses-decisions.test.ts › La aprobación queda guardada: el detalle y la lista de Marta la muestran`. En real: la lista del autor muestra «Taxi… Aprobado» y su detalle, «Aprobado · Responsable Prueba Dos…». |
| Aprobar un gasto Pendiente de otra persona | Aprobar no cambia los datos del gasto | Pasa | `api/expenses-decisions.test.ts › Aprobar no cambia los datos del gasto`. En real: «Taxi» sigue con 21,90 €, Desplazamientos y diciembre de 2026. |
| Aprobar un gasto Pendiente de otra persona | Otros campos del cuerpo se ignoran | Pasa (solo tests) | `api/expenses-decisions.test.ts › Otros campos del cuerpo se ignoran`. |
| Rechazar un gasto Pendiente de otra persona con motivo | Ana rechaza el gasto de Marta | Pasa | `api/expenses-decisions.test.ts › Ana rechaza el gasto de Marta: 200 con el detalle Rechazado y el evento con el motivo`; también en aplicación. En real: rechazar «Parking» con «Falta el ticket» dio `200`, `REJECTED` y el evento `REJECTED` con el motivo. |
| Rechazar un gasto Pendiente de otra persona con motivo | El motivo se guarda recortado | Pasa (solo tests) | `api/expenses-decisions.test.ts › El motivo se guarda recortado, también al pedir después el detalle`; `application/decide-expense.test.ts › Ana rechaza el gasto de Marta: Rechazado y el evento REJECTED con el motivo recortado`; `domain/expense-decision.test.ts › devuelve el motivo recortado`. |
| Rechazar un gasto Pendiente de otra persona con motivo | Motivo de 500 caracteres | Pasa (solo tests) | `api/expenses-decisions.test.ts › Motivo de 500 caracteres`; `domain/expense-decision.test.ts › admite exactamente 500 caracteres, también con espacios alrededor`. |
| Validación del cuerpo de una decisión | Falta updatedAt | Pasa (solo tests) | `api/expenses-decisions.test.ts › Falta updatedAt: 400 REQUIRED al aprobar y al rechazar, sin decidir nada` (compara el gasto y su historial antes y después). |
| Validación del cuerpo de una decisión | updatedAt mal formado | Pasa (solo tests) | `api/expenses-decisions.test.ts › updatedAt mal formado (%s): 400 INVALID` con `ayer`, `2026-12-09` y `1765272600000`. |
| Validación del cuerpo de una decisión | Rechazar sin motivo | Pasa (solo tests) | `api/expenses-decisions.test.ts › Rechazar %s: 400 REQUIRED en reason y el gasto sigue Pendiente` (sin `reason`, `""` y «   »). |
| Validación del cuerpo de una decisión | Motivo que no es texto | Pasa (solo tests) | `api/expenses-decisions.test.ts › Motivo que no es texto: 400 INVALID en reason`. |
| Validación del cuerpo de una decisión | Motivo demasiado largo | Pasa (solo tests) | `api/expenses-decisions.test.ts › Motivo demasiado largo: 400 REASON_LENGTH`; `domain/expense-decision.test.ts › 501 caracteres después de recortar es REASON_LENGTH`. |
| Validación del cuerpo de una decisión | Varios campos mal a la vez | Pasa (solo tests) | `api/expenses-decisions.test.ts › Varios campos mal a la vez: un detalle para reason y otro para updatedAt` (en ese orden, con sus mensajes). |
| Validación del cuerpo de una decisión | Cuerpo que no es JSON | Pasa (solo tests) | `api/expenses-decisions.test.ts › Cuerpo que no es JSON: 400 VALIDATION_ERROR`. |
| Permisos para decidir sobre un gasto | Sin sesión | Pasa (solo tests) | `api/expenses-decisions.test.ts › Sin sesión: 401 UNAUTHENTICATED al aprobar y al rechazar`. |
| Permisos para decidir sobre un gasto | Con contraseña temporal | Pasa (solo tests) | `api/expenses-decisions.test.ts › Con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED`. |
| Permisos para decidir sobre un gasto | Un miembro intenta decidir | Pasa (solo tests) | `api/expenses-decisions.test.ts › Un miembro intenta decidir: 403 FORBIDDEN las cuatro veces, sin decidir nada`, con «Esta operación es solo para responsables.»; `domain/expense-decision.test.ts › un miembro nunca decide, ni sobre un gasto propio ni sobre uno ajeno`; `application/decide-expense.test.ts › un miembro: forbidden, sin decidir nada`. No hay miembros hasta S-05. |
| Permisos para decidir sobre un gasto | Un responsable intenta aprobar su propio gasto | Pasa | `api/expenses-decisions.test.ts › Un responsable intenta aprobar o rechazar su propio gasto: 403 OWN_EXPENSE (S-04-G1)`, con sus dos mensajes; también en dominio y aplicación. En real: el primer responsable, al aprobar «Parking» (suyo), recibió `403 OWN_EXPENSE` «No puedes aprobar un gasto tuyo.», y el gasto siguió Pendiente. |
| Permisos para decidir sobre un gasto | Gasto que no existe o id mal formado | Pasa (solo tests) | `api/expenses-decisions.test.ts › Gasto que no existe o id mal formado: 404 NOT_FOUND con el mismo cuerpo`. |
| Solo se decide sobre un gasto Pendiente | Aprobar un gasto ya Aprobado | Pasa | `api/expenses-decisions.test.ts › Aprobar un gasto ya Aprobado: 409 INVALID_STATE, sin eventos nuevos`. En real: aprobar «Taxi» por segunda vez dio `409 INVALID_STATE` «Solo se puede aprobar un gasto Pendiente.». |
| Solo se decide sobre un gasto Pendiente | Rechazar un gasto ya Rechazado o Aprobado | Pasa (solo tests) | `api/expenses-decisions.test.ts › Rechazar un gasto ya Rechazado o Aprobado: 409 INVALID_STATE y conservan su estado`; `application/decide-expense.test.ts › un gasto %s: invalid-state, sin eventos nuevos`. |
| Se decide sobre el gasto que se ha revisado | Marta edita el gasto mientras Ana lo revisa | Pasa | `api/expenses-decisions.test.ts › Marta edita el gasto mientras Ana lo revisa: 409 EXPENSE_CHANGED, sigue Pendiente con el importe nuevo` (con un `PUT` real). En real: tras editar «Taxi» a 21,90 € en la interfaz, aprobarlo con el `updatedAt` anterior dio `409 EXPENSE_CHANGED`, y el detalle siguió Pendiente con 21,90 €. |
| Se decide sobre el gasto que se ha revisado | Decidir con la versión actual tras la edición | Pasa | `api/expenses-decisions.test.ts › Decidir con la versión actual tras la edición: 200 Rechazado`. En real: con el `updatedAt` de la edición, la aprobación de «Taxi» dio `200`. |
| Se decide sobre el gasto que se ha revisado | Un updatedAt que no es el del gasto | Pasa (solo tests) | `api/expenses-decisions.test.ts › Un updatedAt que no es el del gasto (%s): 409 EXPENSE_CHANGED`, un milisegundo antes y después; `domain/expense-decision.test.ts › un gasto Pendiente con otra versión, anterior o posterior por un milisegundo, ha cambiado`. |
| Orden de los errores al decidir | Miembro con un cuerpo no válido | Pasa (solo tests) | `api/expenses-decisions.test.ts › Miembro con un cuerpo no válido: 403 FORBIDDEN`. |
| Orden de los errores al decidir | Cuerpo no válido sobre un gasto propio | Pasa (solo tests) | `api/expenses-decisions.test.ts › Cuerpo no válido sobre un gasto propio: 400 VALIDATION_ERROR`; `application/decide-expense.test.ts › el motivo se comprueba antes de mirar el gasto: propio, inexistente o ya decidido`. |
| Orden de los errores al decidir | Gasto propio ya decidido | Pasa (solo tests) | `api/expenses-decisions.test.ts › Gasto propio ya decidido: 403 OWN_EXPENSE`; `domain/expense-decision.test.ts › un responsable no decide sobre su propio gasto, tampoco si ya está decidido`. |
| Orden de los errores al decidir | Gasto ya decidido con otra versión | Pasa (solo tests) | `api/expenses-decisions.test.ts › Gasto ya decidido con otra versión: 409 INVALID_STATE, no EXPENSE_CHANGED`; `application/decide-expense.test.ts › un gasto ya decidido con otra versión: invalid-state antes que changed`; `domain/expense-decision.test.ts › un gasto ya decidido con otra versión es not-pending, no changed`. |
| Decisiones simultáneas sobre un mismo gasto | Ana aprueba y Luis rechaza a la vez | Pasa (solo tests) | Integración `prisma-expense-repositories.test.ts › dos decisiones simultáneas: una done y otra not-pending, con un único evento de decisión (S-04-G2)`, con `Promise.all` contra PostgreSQL; `application/decide-expense.test.ts › otro responsable decidió antes: invalid-state, con un único evento de decisión`. Se probó en el repositorio y el servicio, no por HTTP (sección 8). |
| Decisiones simultáneas sobre un mismo gasto | Dos aprobaciones a la vez | Pasa (solo tests) | Integración `prisma-expense-repositories.test.ts › dos aprobaciones simultáneas: una done y otra not-pending, con un único evento APPROVED`, añadido por decisión de la persona tras el verify. |
| Decisiones simultáneas sobre un mismo gasto | Una decisión y una edición a la vez | Pasa (solo tests) | Integración `prisma-expense-repositories.test.ts › una decisión y una edición simultáneas: nunca queda Aprobado un gasto con datos posteriores a lo revisado`; `application/decide-expense.test.ts › la autora editó antes: changed, sin decidir nada` y `› la autora lo borró antes: not-found, sin eventos`. |

### `approvals`: interfaz

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Aprobar y Rechazar en el detalle | Gasto Pendiente de otra persona visto por un responsable | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › Gasto Pendiente de otra persona visto por un responsable: «Aprobar» y «Rechazar», sin «Editar» ni «Borrar»`; `App-decisions.test.tsx › un responsable que abre un gasto Pendiente de otra persona ve «Aprobar» y «Rechazar»`. Hasta #26 no se llega desde la interfaz al gasto de otra persona. |
| Aprobar y Rechazar en el detalle | Gasto propio | Pasa | `ExpenseDetailScreen-decisions.test.tsx › Gasto propio de un responsable: sin «Aprobar» ni «Rechazar», con «Editar» y «Borrar»`. En real: el detalle de «Taxi» del primer responsable muestra «Editar», «Borrar» y «Volver a la lista», sin «Aprobar» ni «Rechazar». |
| Aprobar y Rechazar en el detalle | Gasto ya decidido | Pasa | `ExpenseDetailScreen-decisions.test.tsx › Gasto ya decidido (%s): sin «Aprobar» ni «Rechazar»`. En real: los detalles de «Taxi» (Aprobado) y «Parking» (Rechazado) solo muestran «Volver a la lista». |
| Aprobar y Rechazar en el detalle | Un miembro | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › Un miembro, sobre un gasto Pendiente suyo: sin «Aprobar» ni «Rechazar»`; `App-decisions.test.tsx › un miembro no ve «Aprobar» ni «Rechazar»`. |
| Aprobar desde el detalle | Aprobar en un toque | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › Aprobar en un toque: un único POST con el updatedAt del detalle y los botones desactivados hasta la respuesta`. |
| Aprobar desde el detalle | Gasto aprobado | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › Gasto aprobado: el aviso, el estado y el evento de la respuesta, sin pedir el detalle de nuevo` y `› el aviso recibido de la pantalla anterior deja de mostrarse tras decidir`. |
| Rechazar con motivo desde el detalle | Abrir el rechazo | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › Abrir el rechazo: el campo, «Confirmar rechazo» y «Cancelar», sin pedir nada a la API`; `RejectExpenseForm.test.tsx › muestra el campo «Motivo del rechazo», «Confirmar rechazo» y «Cancelar»`. |
| Rechazar con motivo desde el detalle | Cancelar el rechazo | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › Cancelar el rechazo: vuelven «Aprobar» y «Rechazar», sin pedir nada a la API`; `RejectExpenseForm.test.tsx › «Cancelar» avisa sin enviar nada`. |
| Rechazar con motivo desde el detalle | Confirmar el rechazo | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › Confirmar el rechazo: un único POST con el motivo y el updatedAt; con 200, el aviso, el estado y el motivo`; `RejectExpenseForm.test.tsx › un motivo válido se envía recortado, una sola vez` y `› «Confirmar rechazo» está desactivado mientras se envía y una segunda pulsación no envía nada`. En real, lo que ve después el autor: el detalle de «Parking» con «Rechazado» y «Motivo: Falta el ticket». |
| Rechazar con motivo desde el detalle | Motivo vacío o demasiado largo | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › Motivo vacío o demasiado largo: no se pide nada a la API`; `RejectExpenseForm.test.tsx › un motivo %s muestra «Escribe el motivo del rechazo.» y no se envía` y `› un motivo de 501 caracteres muestra «El motivo no puede tener más de 500 caracteres.» y no se envía`. |
| Respuesta de la API al decidir en la interfaz | Otra persona ya decidió | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › 409 %s al aprobar: vuelve a pedir el detalle y lo explica` (INVALID_STATE) y `› 409 INVALID_STATE al rechazar: vuelve a pedir el detalle, lo explica y se cierra el formulario` (añadido tras el verify); `client-expenses-decisions.test.ts › 409 INVALID_STATE`. |
| Respuesta de la API al decidir en la interfaz | El gasto cambió mientras se revisaba | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › 409 %s al aprobar…` (EXPENSE_CHANGED) y `› 409 EXPENSE_CHANGED al rechazar: vuelve a pedir el detalle, lo explica y se cierra el formulario`; `client-expenses-decisions.test.ts › 409 EXPENSE_CHANGED`. |
| Respuesta de la API al decidir en la interfaz | El gasto ya no existe | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › 404 al decidir: el gasto no está disponible y se ofrece «Volver a la lista»`. |
| Respuesta de la API al decidir en la interfaz | La sesión había caducado | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › 401 al decidir: vuelve a la pantalla de acceso`. |
| Respuesta de la API al decidir en la interfaz | Motivo rechazado por la API | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › 400 del motivo al rechazar: su mensaje junto al campo, conservando el texto`; `RejectExpenseForm.test.tsx › la API rechaza el motivo con %s: su mensaje junto al campo, conservando el texto` (REQUIRED, REASON_LENGTH, INVALID). |
| Respuesta de la API al decidir en la interfaz | Servicio no disponible | Pasa (solo tests) | `ExpenseDetailScreen-decisions.test.tsx › Servicio no disponible con %s: lo explica y vuelve a activar los botones` (5xx, 403, 400 sin `reason` y sin respuesta); `client-expenses-decisions.test.ts › sin respuesta: unavailable` y los `403`/`5xx`. |

### `expenses`: detalle con `updatedAt` (requisito modificado)

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Detalle de un gasto con su historial | Quien lo apuntó ve su gasto | Pasa | `api/expenses-detail.test.ts › Quien lo apuntó ve su gasto: 200 con la forma completa y un único evento CREATED` (ahora con `updatedAt` igual a `createdAt`); `application/get-expense.test.ts`. En real: el detalle de «Taxi» pedido por `curl` traía `updatedAt` `2026-12-09T13:56:41.943Z`. |
| Detalle de un gasto con su historial | Un responsable ve un gasto ajeno | Pasa | `api/expenses-detail.test.ts › Un responsable ve un gasto ajeno` (con `updatedAt`). En real: el segundo responsable pidió el detalle de «Taxi», del primero, y obtuvo `200` con `updatedAt` y autor «Responsable Prueba Uno». |
| Detalle de un gasto con su historial | Historial en orden cronológico | Pasa | `api/expenses-detail.test.ts › Historial en orden cronológico`; integración `findDetail devuelve el gasto con su autor y los eventos en orden, con su actor y su motivo`. En real: «Apuntado» y después «Rechazado» con su motivo, en el detalle de «Parking». |
| Detalle de un gasto con su historial | updatedAt tras una edición | Pasa | `api/expenses-detail.test.ts › updatedAt tras una edición: el instante de la edición, con el mismo createdAt`. En real: tras editar «Taxi», su `updatedAt` pasó a `2026-12-09T13:57:27.693Z`. |
| Detalle de un gasto con su historial | updatedAt solo en el detalle | Pasa (solo tests) | `api/expenses-detail.test.ts › updatedAt solo en el detalle: ni la lista, ni el alta, ni la edición lo traen`. |

## 3. Gate del slice

Este change es el primero de los dos de S-04. El gate del slice lo cierra el `VALIDATION.md` de `add-pending-review-list` (#26); aquí queda lo que cubre este change.

| Id | Comprobación | Resultado | Evidencia |
|---|---|---|---|
| S-04-G1 | Un responsable que intenta aprobar o rechazar su propio gasto recibe `403 OWN_EXPENSE`, y el contador de pendientes no incluye sus propios gastos. | Parte de decisiones: pasa. El contador queda para #26. | `api/expenses-decisions.test.ts › Un responsable intenta aprobar o rechazar su propio gasto: 403 OWN_EXPENSE (S-04-G1)`; en real, `403 OWN_EXPENSE` al aprobar «Parking», propio. El contador es de `add-pending-review-list`. |
| S-04-G2 | Dos decisiones simultáneas sobre el mismo gasto: una gana y la otra recibe `409`, y el estado coincide con el último evento. | Pasa | Integración `dos decisiones simultáneas…` y `dos aprobaciones simultáneas…` contra PostgreSQL (cinco ejecuciones seguidas en verde); `application/decide-expense.test.ts › otro responsable decidió antes…`. Todos comprueban que el estado coincide con el último evento. |
| S-04-G3 | Un responsable decide un gasto desde el móvil, con motivo en el caso de rechazar, y quien lo apuntó ve el nuevo estado y el motivo. | Parte de quien apuntó: observada. La decisión desde la interfaz queda para #26 (decidido por la persona). | En real, a 360 px: el autor ve «Rechazado» y «Motivo: Falta el ticket» en la lista y el detalle. La decisión se hizo por la API. |
| G-01 | `npm run check` en local y en CI. | Pasa en local; CI, en la PR | Sección 6. |
| G-02 | Cada escenario con un test que primero falló. | Pasa | Sección 2 y la fila TDD de la sección 6. Los tests que nacieron en verde se nombran allí. |
| G-03 | Reglas de capas. | Pasa | `npm run check:layers` y el hook `layers`: «Layer rules respected.». El dominio no importa nada de Express ni de Prisma, y los handlers llaman a `decideExpense`, nunca a Prisma. |
| G-04 | Permisos de cada endpoint nuevo. | Pasa | `api/expenses-decisions.test.ts`: `401`, `403 PASSWORD_CHANGE_REQUIRED`, `403 FORBIDDEN` (miembro, cuatro casos), `403 OWN_EXPENSE` y `200` de un responsable sobre un gasto ajeno, en las dos rutas. |
| G-05 | Reglas de fecha en los bordes. | No aplica | El change no añade reglas de fecha. Los instantes de las decisiones salen del reloj inyectado (`FixedClock` en los tests). |
| G-06 | Flujos a mano en móvil y escritorio. | Parcial | Tarea 9.1, a 360 y 1280 px (sección 2). El flujo de decidir desde la interfaz queda para #26 (sección 8). |
| G-07 | El estado coincide con el último evento y los cambios simultáneos responden `409`. | Pasa | Aplicación: `expectStatusMatchesLastEvent` tras cada caso de `decide-expense.test.ts`. Integración: las tres pruebas de simultaneidad de `decide`. |
| G-08 | Migraciones generadas y aplicadas desde cero. | No aplica | Sin cambios de esquema. `npm run e2e:db -- up` solo aplicó `add_accounts_sessions_installation` y `add_expenses`. |
| G-09 | `VALIDATION.md` firmado. | Pendiente | Sección 10, la rellena la persona. |

## 4. Hallazgos

- **Corregido durante el apply:**
  - `rejectBody` aceptaba `""` en `reason` en la forma. Con `{ reason: "", updatedAt: "ayer" }` solo salía el detalle de `updatedAt`, contra el escenario «Varios campos mal a la vez». Se cambió a `z.string().min(1)`, como el concepto en `expenseBody`. Lo cubre `api/expenses-decisions.test.ts › Varios campos mal a la vez…`, y quedó anotado en D-93.
  - Los tests de `RejectExpenseForm` se escribieron con *matchers* de jest-dom, que el repositorio no usa. Se pasaron al patrón existente (`.disabled`, `getAttribute`, `.value`, `toBeTruthy`) con las mismas comprobaciones, sin añadir dependencias.
- **Corregido durante la validación:** los dos avisos y las dos sugerencias del verify, por decisión de la persona (sección 7).
- **Decisiones del apply que la spec no fija:**
  - **El rol en el servicio:** `createDecideExpense` devuelve `forbidden` antes de comprobar el motivo y de leer el gasto. Así el orden de la spec se mantiene fuera de HTTP; por HTTP responde antes `requireManager`. Anotado en D-92.
  - **Mensaje único de `FORBIDDEN`:** el texto «Esta operación es solo para responsables.» vive en un solo sitio, `sendManagersOnly` de `api/require-manager.ts`, que usan el middleware y la ruta.
  - **La forma del formulario:** `RejectExpenseForm` recibe `onConfirm(reason)`, que devuelve el código de `reason` si la API lo rechaza. Un código desconocido muestra el mensaje de `INVALID`. El campo es un `textarea` de 3 filas.
  - **El aviso de la pantalla anterior:** el `message` que llega de `App` deja de mostrarse tras cualquier respuesta a una decisión, también tras los avisos de error. D-95 lo fijaba solo tras un aviso propio. Lo cubre `› el aviso recibido de la pantalla anterior deja de mostrarse tras decidir`.
  - **`viewerRole` obligatorio:** los dos tests existentes del detalle lo pasan como `"MEMBER"`, que conserva su contexto (sin decisiones).
  - **Expectativas ampliadas con `updatedAt`:** tres tests existentes que comparan la forma exacta del detalle ganan `updatedAt` (`application/get-expense.test.ts`, el test de integración de `findDetail` y el primero de `api/expenses-detail.test.ts`), y también el fixture de `ExpenseDetailScreen-actions.test.tsx`. Amplían lo que comprueban; no lo relajan.
  - **El mismo instante en otra zona:** se añadió el test `› El mismo instante con otra zona horaria es la misma versión` (`…10:30:00.000+01:00` igual a `…09:30:00.000Z` da `200`). Es consecuencia de aceptar instantes ISO 8601 con desfase y comparar milisegundos (D-89, D-93), y no cambia el contrato.
  - **Un `409` ilegible:** el cliente trata como `invalid-state` un `409` cuyo cuerpo no se puede leer (`client-expenses-decisions.test.ts › 409 con un cuerpo que no se puede leer: invalid-state`).
  - **Estilo:** `.reject` lleva el mismo borde que la confirmación del borrado, sin anchos fijos.
- **Observaciones previas, no introducidas por este change:** ninguna.
- Ningún defecto que merezca nota en `docs/failures/`.

## 5. Pruebas exploratorias

| Pregunta | Resultado |
|---|---|
| ¿Qué pasa si se envía el `updatedAt` de antes de una edición real hecha en la interfaz? | En real: `409 EXPENSE_CHANGED`, y el gasto sigue Pendiente con el importe editado. |
| ¿Un `updatedAt` con otra zona horaria pero el mismo instante es la misma versión? | Sí: `200` (test de endpoint). |
| ¿Doble pulsación en «Aprobar» o en «Confirmar rechazo»? | Una sola petición; los botones quedan desactivados hasta la respuesta (tests de componente). |
| ¿Cambiar la contraseña desde `curl` cierra la sesión con la que se pide? | No: `PUT /me/password` respondió `204` y la misma cookie siguió valiendo para decidir (cierra solo las demás sesiones, D-30). |
| ¿El responsable que decide aparece con su nombre en el historial que ve el autor? | En real: «Rechazado · Responsable Prueba Dos, el 09/12/2026 a las 14:57» y «Aprobado · Responsable Prueba Dos…». |
| ¿Se repite el resultado de las pruebas de simultaneidad? | Cinco ejecuciones seguidas de `npm run test:integration` en verde. |

## 6. Suite completa

| Ejecución | Resultado |
|---|---|
| Línea base (antes del change) | Backend 431 tests, frontend 253, integración 42 y harness 208, todos en verde (contados restando a la primera ejecución completa los tests nuevos de este change). |
| Build | `npm run build` sin errores; `npm run typecheck` sin errores. |
| Tests (después del change) | `npm test`: backend 40 ficheros y 494 tests; frontend 24 ficheros y 314 tests, tras los tests del verify. `npm run test:integration`: 5 ficheros y 48 tests. 0 fallos. |
| Harness | `npm run check` en verde (208/208 tests del harness, skills en sincronía, dependencias fijadas, capas, 16 fallos con prevención, OpenSpec 5/5, config leída entera); `npx --no-install openspec validate add-expense-decisions --strict`: válido. |
| Hooks de commit | `git add -A` y `npx --no-install lefthook run pre-commit` en verde antes de validar: `secrets` (gitleaks: «no leaks found»), `layers` y `specs`; cinco omitidos por no tener ficheros afectados. Otra vez en verde con el commit `15a1929`. |
| TDD | Lo que falló primero en cada grupo: <br>**Dominio:** 11 tests, porque `checkDecision` y `checkReason` no existían. <br>**Aplicación:** módulo `decide-expense` inexistente. <br>**Detalle:** 3 tests sin `updatedAt`. <br>**Endpoints:** 33 de 34, rutas inexistentes. <br>**Integración:** 4 tests, `expenses.decide is not a function`. <br>**Cliente:** 24 de 25. <br>**Formulario:** módulo inexistente. <br>**Detalle con decisiones:** 19 tests. <br>Nacieron en verde, como guardas: «updatedAt solo en el detalle» (ausencia que ya se cumplía), «Cuerpo que no es JSON» (lo da el tratamiento común de `express.json`), «findDetail devuelve updatedAt con milisegundos» (lo añadió la tarea 2.2), «getExpense: el detalle trae updatedAt» (cambio solo de tipo), y los que comprueban que «Aprobar» y «Rechazar» no aparecen, porque antes no aparecían nunca. Los dos tests del verify también nacieron en verde: cubren comportamiento ya implementado. |

## 7. Verify

- **Ejecutado:** 2026-12-09, sobre el árbol de trabajo validado, antes del commit `15a1929`.
- **Resultado:** ningún crítico de implementación; los críticos esperados eran 9.3, 9.4 y la firma, abiertas. Hubo 2 avisos y 2 sugerencias.

| Hallazgo | Tipo | Qué se hizo |
|---|---|---|
| 9.3, 9.4 y la firma `[MANUAL]` abiertas | Crítico (esperado) | 9.3 y 9.4 quedan hechas con este registro. La firma es de la persona. |
| «Dos aprobaciones a la vez» sin test | Aviso | Corregido por decisión de la persona: test de integración `dos aprobaciones simultáneas…`. |
| `409 INVALID_STATE` al rechazar desde el detalle sin test | Aviso | Corregido por decisión de la persona: test `› 409 INVALID_STATE al rechazar…`. |
| D-92 y D-93 no recogían el rol en el servicio ni `z.string().min(1)` | Sugerencia | Corregido por decisión de la persona: anotado en `design.md`. |
| Al *Impact* de `proposal.md` le faltaban `api/validation.ts` y `RejectExpenseForm` | Sugerencia | Corregido por decisión de la persona. |

## 8. Limitaciones conocidas

- **«Aprobar» y «Rechazar» no se han usado en la app real.** Hasta la lista de `add-pending-review-list` (#26), un responsable no llega desde la interfaz al gasto de otra persona, así que esos botones solo se prueban con tests de componente y con `App` simulando la API. La persona decidió que la prueba manual del flujo de decidir (S-04-G3 y G-06 de ese flujo) se haga en #26. En la 9.1 las decisiones se hicieron por la API con `curl`.
- **La simultaneidad no se prueba por HTTP.** Se prueba contra PostgreSQL en el repositorio (`decide` con `Promise.all`) y simulada en el servicio. Entre el servicio y la escritura no hay más lógica que la traducción de resultados, también probada.
- **Los permisos de miembro solo se prueban con tests.** No hay miembros en una instalación real hasta S-05.
- **El `409 PERIOD_CLOSED` no se implementa.** Llega con el cierre de mes, en S-07; hoy ningún mes se cierra.

## 9. Estado en que queda el entorno

- La base desechable `e2e_20261209135525` y su rol se borraron con `npm run e2e:db -- down`.
- `npm run stop` paró los PID 12092 (5173) y 32308 (3000) con su árbol, y dejó los puertos libres. La tarea en segundo plano de `run dev` terminó con código 1 por esa parada, como se esperaba.
- Las capturas `decisions-rejected-360.png` y `decisions-approved-1280.png` están en `.playwright-mcp/`, ignorado por git.
- Los ficheros de cookies de `curl` se borraron del directorio temporal de la sesión.
- La base de desarrollo (`taller-sdd-monlau-db-1`) no se tocó: los tests de integración usan y borran su propio esquema.

## 10. Firma

Solo una persona rellena esta sección. Al firmar, responde de la evidencia de este registro.

- Firmado por: <!-- nombre de la persona responsable del change -->
- Fecha: <!-- AAAA-MM-DD -->
- [ ] Confirmo que he revisado la evidencia y que el comportamiento es correcto.

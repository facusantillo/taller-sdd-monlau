# approvals Specification

## Purpose

Permite a los responsables decidir sobre los gastos de otras personas (aprobarlos o rechazarlos con motivo) y deja constancia de cada decisión en el historial del gasto: quién decidió, cuándo y por qué.

## Requirements

### Requirement: Aprobar un gasto Pendiente de otra persona

Un responsable SHALL poder aprobar un gasto Pendiente de otra persona con `POST /api/v1/expenses/{id}/approve` y el cuerpo `{ updatedAt }`, el `updatedAt` del detalle que ha revisado. El gasto pasa a Aprobado y su historial gana un evento `APPROVED` con el responsable como `actor`, el instante de la decisión y `reason` `null`. La API responde `200` con el detalle del gasto, en la forma de `GET /api/v1/expenses/{id}`.

#### Scenario: Ana aprueba el gasto de Marta

- **GIVEN** que Marta, miembro, apuntó un gasto Pendiente de 12,50 € con `updatedAt` `2026-12-09T09:30:00.000Z`, y que el instante actual es `2026-12-09T11:00:00.000Z`
- **WHEN** Ana, responsable, pide `POST /api/v1/expenses/{id}/approve` con `{ "updatedAt": "2026-12-09T09:30:00.000Z" }`
- **THEN** la API responde `200` con el gasto completo, `status` `APPROVED`, `author` Marta, el mismo `createdAt` y `updatedAt` `2026-12-09T11:00:00.000Z`
- **AND** `history` tiene el evento `CREATED` de Marta y después `{ type: "APPROVED", actor: { id, name } de Ana, at: "2026-12-09T11:00:00.000Z", reason: null }`

#### Scenario: La aprobación queda guardada

- **GIVEN** que Ana aprobó el gasto de Marta
- **WHEN** Marta pide su detalle y la lista de su periodo
- **THEN** el detalle tiene `status` `APPROVED` y el evento `APPROVED` de Ana como último evento del historial
- **AND** en la lista el gasto aparece con `status` `APPROVED`

#### Scenario: Aprobar no cambia los datos del gasto

- **GIVEN** que Marta apuntó un gasto con fecha `2026-12-05`, 12,50 €, `MEALS_ALLOWANCE`, «Comida en Zaragoza» y periodo `2026-12`
- **WHEN** Ana lo aprueba
- **THEN** la respuesta tiene la misma fecha, importe, categoría, concepto y periodo

#### Scenario: Otros campos del cuerpo se ignoran

- **WHEN** Ana aprueba el gasto de Marta con `{ "updatedAt": "<el del detalle>", "reason": "Todo correcto", "status": "REJECTED" }`
- **THEN** la API responde `200` con `status` `APPROVED` y el evento `APPROVED` con `reason` `null`

### Requirement: Rechazar un gasto Pendiente de otra persona con motivo

Un responsable SHALL poder rechazar un gasto Pendiente de otra persona con `POST /api/v1/expenses/{id}/reject` y el cuerpo `{ reason, updatedAt }`. El motivo se guarda sin espacios al principio ni al final. El gasto pasa a Rechazado y su historial gana un evento `REJECTED` con el responsable como `actor`, el instante de la decisión y el motivo. La API responde `200` con el detalle del gasto, en la forma de `GET /api/v1/expenses/{id}`.

#### Scenario: Ana rechaza el gasto de Marta

- **GIVEN** que Marta, miembro, apuntó un gasto Pendiente con `updatedAt` `2026-12-09T09:30:00.000Z`, y que el instante actual es `2026-12-09T11:00:00.000Z`
- **WHEN** Ana, responsable, pide `POST /api/v1/expenses/{id}/reject` con `{ "reason": "Falta el ticket", "updatedAt": "2026-12-09T09:30:00.000Z" }`
- **THEN** la API responde `200` con `status` `REJECTED` y `updatedAt` `2026-12-09T11:00:00.000Z`
- **AND** el último evento de `history` es `{ type: "REJECTED", actor: { id, name } de Ana, at: "2026-12-09T11:00:00.000Z", reason: "Falta el ticket" }`

#### Scenario: El motivo se guarda recortado

- **WHEN** Ana rechaza el gasto de Marta con `reason` «  Falta el ticket  »
- **THEN** el evento `REJECTED` tiene `reason` «Falta el ticket», también al pedir después el detalle

#### Scenario: Motivo de 500 caracteres

- **WHEN** Ana rechaza el gasto de Marta con un motivo de exactamente 500 caracteres
- **THEN** la API responde `200` y el evento `REJECTED` tiene el motivo completo

### Requirement: Validación del cuerpo de una decisión

`approve` y `reject` SHALL responder `400 VALIDATION_ERROR`, con un detalle `{ field, code, message }` por campo y sin decidir nada, si `updatedAt` falta (`REQUIRED`) o no es un instante ISO 8601 (`INVALID`). `reject` MUST además rechazar un `reason` que falta, está vacío o solo tiene espacios (`REQUIRED`), que no es texto (`INVALID`) o que pasa de 500 caracteres tras recortarlo (`REASON_LENGTH`).

#### Scenario: Falta updatedAt

- **WHEN** Ana pide `approve` sobre el gasto de Marta con `{}`, y `reject` con `{ "reason": "Falta el ticket" }`
- **THEN** la API responde las dos veces `400 VALIDATION_ERROR` con el detalle `{ field: "updatedAt", code: "REQUIRED" }`
- **AND** el gasto sigue Pendiente y su historial no cambia

#### Scenario: updatedAt mal formado

- **WHEN** Ana pide `approve` con `updatedAt` `ayer`, otra vez con `2026-12-09` y otra con el número `1765272600000`
- **THEN** la API responde las tres veces `400 VALIDATION_ERROR` con el detalle `{ field: "updatedAt", code: "INVALID" }`

#### Scenario: Rechazar sin motivo

- **WHEN** Ana pide `reject` sobre el gasto de Marta sin `reason`, otra vez con `reason` `""` y otra con `reason` «   »
- **THEN** la API responde las tres veces `400 VALIDATION_ERROR` con el detalle `{ field: "reason", code: "REQUIRED" }`
- **AND** el gasto sigue Pendiente

#### Scenario: Motivo que no es texto

- **WHEN** Ana pide `reject` con `reason` `42`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "reason", code: "INVALID" }`

#### Scenario: Motivo demasiado largo

- **WHEN** Ana pide `reject` con un motivo de 501 caracteres después de recortarlo
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "reason", code: "REASON_LENGTH" }`

#### Scenario: Varios campos mal a la vez

- **WHEN** Ana pide `reject` con `{ "reason": "", "updatedAt": "ayer" }`
- **THEN** la API responde `400 VALIDATION_ERROR` con un detalle para `reason` (`REQUIRED`) y otro para `updatedAt` (`INVALID`)

#### Scenario: Cuerpo que no es JSON

- **WHEN** Ana pide `approve` con un cuerpo que no es JSON válido
- **THEN** la API responde `400 VALIDATION_ERROR`

### Requirement: Permisos para decidir sobre un gasto

`approve` y `reject` SHALL exigir una sesión válida sin contraseña temporal. A un miembro MUST responderle `403 FORBIDDEN` sin mirar el gasto. A un responsable sobre un gasto propio, `403 OWN_EXPENSE`. Un gasto que no existe o un `id` que no es un UUID responden `404 NOT_FOUND`. En ningún caso se decide nada.

#### Scenario: Sin sesión

- **WHEN** alguien sin sesión pide `approve` o `reject` sobre un gasto que existe
- **THEN** la API responde `401 UNAUTHENTICATED`

#### Scenario: Con contraseña temporal

- **WHEN** un responsable con contraseña temporal pide `approve` sobre el gasto de Marta
- **THEN** la API responde `403 PASSWORD_CHANGE_REQUIRED`

#### Scenario: Un miembro intenta decidir

- **WHEN** Marta, miembro, pide `approve` sobre el gasto de Luis, después sobre un gasto suyo, después sobre un UUID que no es de ningún gasto y después `reject` sobre `abc`
- **THEN** la API responde las cuatro veces `403 FORBIDDEN`
- **AND** los gastos siguen Pendientes y sus historiales no cambian

#### Scenario: Un responsable intenta aprobar su propio gasto

- **GIVEN** que Ana, responsable, apuntó un gasto Pendiente
- **WHEN** Ana pide `approve` sobre él con su `updatedAt`, y después `reject` con un motivo
- **THEN** la API responde las dos veces `403 OWN_EXPENSE`
- **AND** el gasto sigue Pendiente y su historial solo tiene el evento `CREATED`

#### Scenario: Gasto que no existe o id mal formado

- **WHEN** Ana pide `approve` sobre un UUID que no es de ningún gasto, y después sobre `abc`
- **THEN** la API responde las dos veces `404 NOT_FOUND`

### Requirement: Solo se decide sobre un gasto Pendiente

`approve` y `reject` SHALL responder `409 INVALID_STATE`, sin decidir nada, si el gasto no está Pendiente.

#### Scenario: Aprobar un gasto ya Aprobado

- **GIVEN** que el gasto de Marta está Aprobado
- **WHEN** Luis, responsable, pide `approve` sobre él con su `updatedAt` actual
- **THEN** la API responde `409 INVALID_STATE`
- **AND** el historial no gana ningún evento

#### Scenario: Rechazar un gasto ya Rechazado o Aprobado

- **GIVEN** que un gasto de Marta está Rechazado y otro Aprobado
- **WHEN** Ana pide `reject` sobre cada uno con su `updatedAt` actual y un motivo
- **THEN** la API responde las dos veces `409 INVALID_STATE` y los dos gastos conservan su estado

### Requirement: Se decide sobre el gasto que se ha revisado

`approve` y `reject` SHALL responder `409 EXPENSE_CHANGED`, sin decidir nada, si el gasto ha cambiado después del `updatedAt` enviado, por ejemplo porque quien lo apuntó lo editó.

#### Scenario: Marta edita el gasto mientras Ana lo revisa

- **GIVEN** que Ana abrió el detalle del gasto de Marta de 12,50 € con `updatedAt` `2026-12-09T09:30:00.000Z`, y que después Marta lo editó a 125,00 €
- **WHEN** Ana pide `approve` con `{ "updatedAt": "2026-12-09T09:30:00.000Z" }`
- **THEN** la API responde `409 EXPENSE_CHANGED`
- **AND** el gasto sigue Pendiente con 125,00 € y su historial no gana ningún evento

#### Scenario: Decidir con la versión actual tras la edición

- **GIVEN** que Marta editó su gasto y el detalle muestra ahora el `updatedAt` de la edición
- **WHEN** Ana pide `reject` con un motivo y ese `updatedAt`
- **THEN** la API responde `200` con `status` `REJECTED`

#### Scenario: Un updatedAt que no es el del gasto

- **WHEN** Ana pide `approve` sobre el gasto de Marta con un `updatedAt` válido pero distinto del suyo, anterior o posterior
- **THEN** la API responde `409 EXPENSE_CHANGED`

### Requirement: Orden de los errores al decidir

Cuando una decisión tiene varios problemas a la vez, la API SHALL responder el primero de este orden: la sesión (`401`, `403 PASSWORD_CHANGE_REQUIRED`); el rol (`403 FORBIDDEN`); un `id` que no es un UUID (`404`); el cuerpo (`400`); y por último el gasto: `404 NOT_FOUND`, `403 OWN_EXPENSE`, `409 INVALID_STATE` y `409 EXPENSE_CHANGED`.

#### Scenario: Miembro con un cuerpo no válido

- **WHEN** Marta, miembro, pide `reject` sobre el gasto de Luis con `{}`
- **THEN** la API responde `403 FORBIDDEN`

#### Scenario: Cuerpo no válido sobre un gasto propio

- **GIVEN** que Ana apuntó un gasto Pendiente
- **WHEN** Ana pide `reject` sobre él sin `reason`
- **THEN** la API responde `400 VALIDATION_ERROR`

#### Scenario: Gasto propio ya decidido

- **GIVEN** que un gasto de Ana está Aprobado
- **WHEN** Ana pide `approve` sobre él con su `updatedAt` actual
- **THEN** la API responde `403 OWN_EXPENSE`

#### Scenario: Gasto ya decidido con otra versión

- **GIVEN** que Luis aprobó el gasto de Marta después de que Ana abriera su detalle
- **WHEN** Ana pide `reject` con un motivo y el `updatedAt` que vio
- **THEN** la API responde `409 INVALID_STATE`, no `409 EXPENSE_CHANGED`

### Requirement: Decisiones simultáneas sobre un mismo gasto

Si dos responsables deciden a la vez sobre el mismo gasto Pendiente, el sistema SHALL aplicar solo una decisión y responder `409 INVALID_STATE` a la otra. El estado guardado del gasto MUST coincidir siempre con el último evento de su historial.

#### Scenario: Ana aprueba y Luis rechaza a la vez

- **GIVEN** que el gasto de Marta está Pendiente y Ana y Luis tienen el mismo `updatedAt`
- **WHEN** Ana pide `approve` y Luis pide `reject` con un motivo al mismo tiempo
- **THEN** una de las dos peticiones responde `200` y la otra `409 INVALID_STATE`
- **AND** el historial tiene un único evento de decisión, el de la petición que respondió `200`, y el estado del gasto es el de ese evento

#### Scenario: Dos aprobaciones a la vez

- **WHEN** Ana y Luis piden `approve` sobre el mismo gasto Pendiente al mismo tiempo
- **THEN** una responde `200` y la otra `409 INVALID_STATE`, y el historial tiene un único evento `APPROVED`

#### Scenario: Una decisión y una edición a la vez

- **WHEN** Ana pide `approve` y Marta edita el mismo gasto al mismo tiempo
- **THEN** o la aprobación responde `200` y la edición `409 INVALID_STATE`, o la edición responde `200` y la aprobación `409 EXPENSE_CHANGED`
- **AND** nunca queda Aprobado un gasto con datos que la aprobación no revisó

### Requirement: Aprobar y Rechazar en el detalle

El detalle de un gasto SHALL ofrecer «Aprobar» y «Rechazar» solo a un responsable, y solo si el gasto está Pendiente y lo apuntó otra persona. MUST poder usarse en un móvil de 360 px y en escritorio.

#### Scenario: Gasto Pendiente de otra persona visto por un responsable

- **WHEN** Ana, responsable, ve el detalle de un gasto Pendiente de Marta
- **THEN** la interfaz muestra «Aprobar» y «Rechazar», y no muestra «Editar» ni «Borrar»

#### Scenario: Gasto propio

- **WHEN** Ana, responsable, ve el detalle de un gasto Pendiente suyo
- **THEN** la interfaz no muestra «Aprobar» ni «Rechazar», y sí «Editar» y «Borrar»

#### Scenario: Gasto ya decidido

- **WHEN** Ana ve el detalle de un gasto Aprobado o Rechazado de Marta
- **THEN** la interfaz no muestra «Aprobar» ni «Rechazar»

#### Scenario: Un miembro

- **WHEN** Marta, miembro, ve el detalle de un gasto Pendiente suyo
- **THEN** la interfaz no muestra «Aprobar» ni «Rechazar»

### Requirement: Aprobar desde el detalle

Al pulsar «Aprobar», la interfaz SHALL pedir `approve` al momento con el `updatedAt` del detalle mostrado, con «Aprobar» y «Rechazar» desactivados mientras espera. Si la API responde `200`, MUST mostrar el detalle recibido y el aviso «Gasto aprobado.».

#### Scenario: Aprobar en un toque

- **GIVEN** que Ana ve el detalle de un gasto Pendiente de Marta con `updatedAt` `2026-12-09T09:30:00.000Z`
- **WHEN** pulsa «Aprobar»
- **THEN** la interfaz pide `POST /api/v1/expenses/{id}/approve` con `{ "updatedAt": "2026-12-09T09:30:00.000Z" }`, una sola vez aunque pulse de nuevo, y los botones quedan desactivados hasta la respuesta

#### Scenario: Gasto aprobado

- **WHEN** la API responde `200` con el detalle Aprobado
- **THEN** la interfaz muestra «Gasto aprobado.», el estado «Aprobado» y el evento «Aprobado» de Ana en el historial, sin «Aprobar» ni «Rechazar»

### Requirement: Rechazar con motivo desde el detalle

Al pulsar «Rechazar», la interfaz SHALL mostrar en la propia página el campo «Motivo del rechazo» con «Confirmar rechazo» y «Cancelar». «Confirmar rechazo» MUST pedir `reject` con el motivo y el `updatedAt` del detalle mostrado; si la API responde `200`, muestra el detalle recibido y el aviso «Gasto rechazado.».

#### Scenario: Abrir el rechazo

- **WHEN** Ana pulsa «Rechazar» en el detalle de un gasto Pendiente de Marta
- **THEN** la interfaz muestra el campo «Motivo del rechazo», «Confirmar rechazo» y «Cancelar», y no pide nada a la API

#### Scenario: Cancelar el rechazo

- **WHEN** Ana pulsa «Cancelar» tras escribir un motivo
- **THEN** la interfaz vuelve a mostrar «Aprobar» y «Rechazar», sin pedir nada a la API

#### Scenario: Confirmar el rechazo

- **GIVEN** que el detalle mostrado tiene `updatedAt` `2026-12-09T09:30:00.000Z`
- **WHEN** Ana escribe «Falta el ticket» y pulsa «Confirmar rechazo»
- **THEN** la interfaz pide una sola vez `POST /api/v1/expenses/{id}/reject` con `{ "reason": "Falta el ticket", "updatedAt": "2026-12-09T09:30:00.000Z" }`, con «Confirmar rechazo» desactivado hasta la respuesta
- **AND** con `200` muestra «Gasto rechazado.», el estado «Rechazado» y en el historial «Rechazado» con «Motivo: Falta el ticket»

#### Scenario: Motivo vacío o demasiado largo

- **WHEN** Ana pulsa «Confirmar rechazo» con el motivo vacío o solo con espacios, y después con 501 caracteres
- **THEN** la interfaz no pide nada a la API y muestra junto al campo «Escribe el motivo del rechazo.» y después «El motivo no puede tener más de 500 caracteres.»

### Requirement: Respuesta de la API al decidir en la interfaz

Si la decisión responde `409 INVALID_STATE` o `409 EXPENSE_CHANGED`, la interfaz SHALL volver a pedir el detalle y explicar el motivo. Con `404`, MUST mostrar que el gasto no está disponible; con `401`, volver a la pantalla de acceso; con un `400` del motivo, mostrar su mensaje junto al campo; y con cualquier otro error o sin respuesta, explicarlo y dejar volver a intentarlo.

#### Scenario: Otra persona ya decidió

- **WHEN** la API responde `409 INVALID_STATE` al aprobar o al rechazar
- **THEN** la interfaz vuelve a pedir el detalle y muestra «Otra persona ya ha decidido sobre este gasto.»

#### Scenario: El gasto cambió mientras se revisaba

- **WHEN** la API responde `409 EXPENSE_CHANGED` al aprobar o al rechazar
- **THEN** la interfaz vuelve a pedir el detalle y muestra «El gasto ha cambiado desde que lo abriste. Revísalo antes de decidir.»

#### Scenario: El gasto ya no existe

- **WHEN** la API responde `404 NOT_FOUND` al decidir
- **THEN** la interfaz muestra «Este gasto no existe o ya no está disponible.» y el botón «Volver a la lista»

#### Scenario: La sesión había caducado

- **WHEN** la API responde `401 UNAUTHENTICATED` al decidir
- **THEN** la interfaz vuelve a la pantalla de acceso

#### Scenario: Motivo rechazado por la API

- **WHEN** la API responde `400 VALIDATION_ERROR` con un detalle de `reason` al rechazar
- **THEN** la interfaz muestra el mensaje de ese código junto al campo «Motivo del rechazo» y conserva el texto escrito

#### Scenario: Servicio no disponible

- **WHEN** la API responde con un error `5xx`, con un `403` o no responde al decidir
- **THEN** la interfaz muestra «No se ha podido guardar la decisión. Inténtalo de nuevo.» y vuelve a activar los botones

### Requirement: Cuántos gastos esperan decisión

Un responsable SHALL poder pedir con `GET /api/v1/expenses/pending-count` cuántos gastos Pendientes de otras personas esperan su decisión. La API responde `200 { "count": N }`, con N el número de gastos Pendientes de cualquier periodo cuyo autor no es el responsable que pregunta. Los parámetros de la consulta se ignoran.

#### Scenario: Ana tiene tres gastos por decidir

- **GIVEN** que Marta, miembro, tiene un gasto Pendiente en `2026-11` y otro en `2026-12`, y Luis, responsable, uno Pendiente en `2026-12`
- **WHEN** Ana, responsable, pide `GET /api/v1/expenses/pending-count`
- **THEN** la API responde `200 { "count": 3 }`

#### Scenario: Los gastos propios no cuentan

- **GIVEN** que Ana tiene dos gastos Pendientes y Marta uno
- **WHEN** Ana pide `GET /api/v1/expenses/pending-count`
- **THEN** la API responde `200 { "count": 1 }`
- **AND** si Luis pide lo mismo, la API le responde `200 { "count": 3 }`

#### Scenario: Los gastos decididos no cuentan

- **GIVEN** que Marta tiene un gasto Pendiente, uno Aprobado y uno Rechazado
- **WHEN** Ana pide `GET /api/v1/expenses/pending-count`
- **THEN** la API responde `200 { "count": 1 }`

#### Scenario: El recuento cambia al decidir

- **GIVEN** que Ana pide el recuento y recibe `{ "count": 2 }`
- **WHEN** Ana aprueba uno de esos gastos y pide el recuento otra vez
- **THEN** la API responde `200 { "count": 1 }`

#### Scenario: Nada por decidir

- **GIVEN** que los únicos gastos Pendientes son de Ana
- **WHEN** Ana pide `GET /api/v1/expenses/pending-count`
- **THEN** la API responde `200 { "count": 0 }`

#### Scenario: Los parámetros se ignoran

- **GIVEN** que Marta tiene un gasto Pendiente en `2026-11` y otro en `2026-12`
- **WHEN** Ana pide `GET /api/v1/expenses/pending-count?period=2026-12&authorId=abc`
- **THEN** la API responde `200 { "count": 2 }`

### Requirement: Permisos del recuento de gastos por decidir

`GET /api/v1/expenses/pending-count` SHALL exigir una sesión válida sin contraseña temporal y MUST responder `403 FORBIDDEN` a un miembro, sin ningún número.

#### Scenario: Sin sesión

- **WHEN** alguien sin sesión pide `GET /api/v1/expenses/pending-count`
- **THEN** la API responde `401 UNAUTHENTICATED`

#### Scenario: Con contraseña temporal

- **WHEN** un responsable con contraseña temporal pide `GET /api/v1/expenses/pending-count`
- **THEN** la API responde `403 PASSWORD_CHANGE_REQUIRED`

#### Scenario: Un miembro pide el recuento

- **GIVEN** que hay gastos Pendientes de Luis y de Marta
- **WHEN** Marta, miembro, pide `GET /api/v1/expenses/pending-count`
- **THEN** la API responde `403 FORBIDDEN` sin `count`

### Requirement: Contador de gastos por decidir en el inicio

La pantalla de inicio de un responsable SHALL pedir el recuento cada vez que se muestra, sin refresco automático. Con la respuesta, muestra «N gastos esperan tu decisión.», «1 gasto espera tu decisión.» o «Ningún gasto espera tu decisión.», y el botón «Gastos del equipo», que abre esa pantalla en el modo «Pendientes de todos los meses». A un miembro MUST no mostrarle ni el contador ni el botón, ni pedir el recuento.

#### Scenario: Varios gastos por decidir

- **WHEN** Ana, responsable, llega a la pantalla de inicio y la API responde `200 { "count": 3 }` a `GET /api/v1/expenses/pending-count`
- **THEN** la interfaz muestra «3 gastos esperan tu decisión.» y el botón «Gastos del equipo»

#### Scenario: Un gasto por decidir

- **WHEN** el recuento responde `200 { "count": 1 }`
- **THEN** la interfaz muestra «1 gasto espera tu decisión.»

#### Scenario: Nada por decidir

- **WHEN** el recuento responde `200 { "count": 0 }`
- **THEN** la interfaz muestra «Ningún gasto espera tu decisión.» y el botón «Gastos del equipo»

#### Scenario: Abrir los Pendientes desde el inicio

- **WHEN** Ana pulsa «Gastos del equipo» en la pantalla de inicio
- **THEN** la interfaz muestra «Gastos del equipo» en el modo «Pendientes de todos los meses»

#### Scenario: El contador se pide de nuevo al volver al inicio

- **GIVEN** que Ana vio «2 gastos esperan tu decisión.», abrió «Gastos del equipo» y aprobó uno
- **WHEN** vuelve a la pantalla de inicio
- **THEN** la interfaz pide otra vez el recuento y, con `200 { "count": 1 }`, muestra «1 gasto espera tu decisión.»

#### Scenario: Un miembro en el inicio

- **WHEN** Marta, miembro, llega a la pantalla de inicio
- **THEN** la interfaz no pide `GET /api/v1/expenses/pending-count` y no muestra el contador ni el botón «Gastos del equipo»

### Requirement: Errores del contador en el inicio

Si el recuento responde `401 UNAUTHENTICATED`, la interfaz SHALL volver a la pantalla de acceso. Con cualquier otro error o sin respuesta, MUST mostrar «No se ha podido saber cuántos gastos esperan tu decisión.» y mantener el botón «Gastos del equipo».

#### Scenario: La sesión había caducado

- **WHEN** la API responde `401 UNAUTHENTICATED` al recuento
- **THEN** la interfaz vuelve a la pantalla de acceso

#### Scenario: Servicio no disponible

- **WHEN** la API responde con un error `5xx`, con un `403` o no responde al recuento
- **THEN** la interfaz muestra «No se ha podido saber cuántos gastos esperan tu decisión.» y el botón «Gastos del equipo» sigue disponible

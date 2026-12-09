# Spec Delta

## ADDED Requirements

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

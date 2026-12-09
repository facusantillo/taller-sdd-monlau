# Spec Delta

## ADDED Requirements

### Requirement: Lista de todos los gastos para responsables

Un responsable SHALL poder pedir los gastos de todo el equipo, también los suyos, con `GET /api/v1/expenses?scope=all`. Acepta los mismos `period` y `status` que la lista propia, con la misma forma, el mismo orden y sin paginación. Con `status=PENDING` y sin `period`, devuelve todos los gastos Pendientes del equipo.

#### Scenario: Todos los gastos de un periodo

- **GIVEN** que en el periodo `2026-12` Marta, miembro, tiene un gasto con fecha `2026-12-05`, Luis, responsable, uno con fecha `2026-12-08` y Ana, responsable, uno con fecha `2026-12-03`, y que Marta tiene otro en `2026-11`
- **WHEN** Ana pide `GET /api/v1/expenses?period=2026-12&scope=all`
- **THEN** la API responde `200` con los tres gastos de `2026-12` en el orden `2026-12-08` (Luis), `2026-12-05` (Marta) y `2026-12-03` (Ana), cada uno con su `author`
- **AND** el gasto de Marta de `2026-11` no aparece

#### Scenario: Todos los gastos filtrados por estado

- **GIVEN** que en el periodo `2026-12` Marta tiene un gasto Pendiente y uno Aprobado, y Luis uno Rechazado
- **WHEN** Ana pide `GET /api/v1/expenses?period=2026-12&scope=all&status=REJECTED`
- **THEN** la API responde `200` solo con el gasto Rechazado de Luis

#### Scenario: Todos los Pendientes del equipo sin periodo

- **GIVEN** que Marta tiene un gasto Pendiente en `2026-11` y uno Aprobado en `2026-12`, Luis uno Pendiente en `2026-12` y Ana uno Pendiente en `2026-12`
- **WHEN** Ana pide `GET /api/v1/expenses?status=PENDING&scope=all`
- **THEN** la API responde `200` con los tres gastos Pendientes, también el de Ana, y sin el Aprobado

#### Scenario: Periodo sin gastos en el equipo

- **WHEN** Ana pide `GET /api/v1/expenses?period=2026-10&scope=all` y nadie tiene gastos en ese periodo
- **THEN** la API responde `200 { "expenses": [] }`

### Requirement: Filtrar la lista del equipo por persona

Un responsable SHALL poder filtrar la lista del equipo por la persona que apuntó los gastos con `authorId`, el `id` de esa persona. `authorId` sin `scope` MUST tratarse igual que con `scope=all`. Un `authorId` que no es de ninguna cuenta da una lista vacía.

#### Scenario: Los gastos de Marta

- **GIVEN** que en el periodo `2026-12` Marta tiene dos gastos y Luis uno
- **WHEN** Ana, responsable, pide `GET /api/v1/expenses?period=2026-12&scope=all&authorId=<id de Marta>`
- **THEN** la API responde `200` solo con los dos gastos de Marta

#### Scenario: authorId sin scope

- **GIVEN** que en el periodo `2026-12` Marta tiene dos gastos y Luis uno
- **WHEN** Ana pide `GET /api/v1/expenses?period=2026-12&authorId=<id de Marta>`
- **THEN** la API responde `200` con los mismos dos gastos de Marta que con `scope=all`

#### Scenario: Un responsable se filtra a sí mismo

- **GIVEN** que en el periodo `2026-12` Ana tiene un gasto y Marta otro
- **WHEN** Ana pide `GET /api/v1/expenses?period=2026-12&scope=all&authorId=<id de Ana>`
- **THEN** la API responde `200` solo con el gasto de Ana

#### Scenario: Pendientes de una persona sin periodo

- **GIVEN** que Marta tiene un gasto Pendiente en `2026-11` y otro en `2026-12`, y Luis uno Pendiente en `2026-12`
- **WHEN** Ana pide `GET /api/v1/expenses?status=PENDING&authorId=<id de Marta>`
- **THEN** la API responde `200` con los dos gastos Pendientes de Marta y ninguno más

#### Scenario: authorId que no es de ninguna cuenta

- **WHEN** Ana pide `GET /api/v1/expenses?period=2026-12&scope=all&authorId=<un UUID que no es de ninguna cuenta>`
- **THEN** la API responde `200 { "expenses": [] }`

### Requirement: Pantalla «Gastos del equipo»

La interfaz SHALL ofrecer a un responsable la pantalla «Gastos del equipo», con la lista de los gastos de todo el equipo. Cada gasto muestra lo mismo que en «Mis gastos» y, además, quién lo apuntó. Los gastos del propio responsable llevan la marca «Tuyo». MUST poder usarse en un móvil de 360 px y en escritorio.

#### Scenario: Un gasto de otra persona en la lista

- **WHEN** la lista del equipo recibe un gasto de Marta con fecha `2026-12-05`, concepto «Comida en Zaragoza», categoría `MEALS_ALLOWANCE`, `amountCents` `1250` y `status` `PENDING`
- **THEN** la interfaz lo muestra con «05/12/2026», «Comida en Zaragoza», «Dietas», «12,50 €», «Pendiente» y «Marta», sin la marca «Tuyo»

#### Scenario: Un gasto propio en la lista

- **WHEN** Ana ve en la lista del equipo un gasto que apuntó ella
- **THEN** la interfaz lo muestra con su nombre y la marca «Tuyo»

#### Scenario: Volver al inicio

- **WHEN** Ana pulsa «Volver al inicio» en «Gastos del equipo»
- **THEN** la interfaz muestra la pantalla de inicio

### Requirement: Pendientes de todos los meses en «Gastos del equipo»

«Gastos del equipo» SHALL tener el modo «Pendientes de todos los meses», que pide `GET /api/v1/expenses?status=PENDING&scope=all` sin `period`. No tiene navegación de mes y cada gasto muestra su periodo. Al elegir en «Estado» un estado que no es «Pendientes», la pantalla MUST pasar al mes en curso del navegador con ese estado.

#### Scenario: Abrir los Pendientes de todos los meses

- **WHEN** «Gastos del equipo» se abre en el modo «Pendientes de todos los meses»
- **THEN** la interfaz pide `GET /api/v1/expenses?status=PENDING&scope=all`, muestra el título «Pendientes de todos los meses» con el filtro «Estado» en «Pendientes» y no muestra «Mes anterior» ni «Mes siguiente»

#### Scenario: Cada Pendiente con su periodo

- **WHEN** en este modo la lista recibe un gasto de Marta con fecha `2026-11-28` y `period` `2026-12`
- **THEN** la interfaz lo muestra con «28/11/2026» y el periodo «diciembre de 2026»

#### Scenario: Ningún Pendiente en el equipo

- **WHEN** en este modo la API responde `200 { "expenses": [] }`
- **THEN** la interfaz muestra «No hay gastos Pendientes en el equipo.»

#### Scenario: Elegir otro estado

- **GIVEN** que el reloj del navegador marca diciembre de 2026 y la pantalla está en «Pendientes de todos los meses»
- **WHEN** Ana elige «Aprobados» en «Estado»
- **THEN** la interfaz pide `GET /api/v1/expenses?period=2026-12&status=APPROVED&scope=all` y muestra «diciembre de 2026» con «Mes anterior» y «Mes siguiente»

### Requirement: Gastos del equipo por mes

En el modo por mes, «Gastos del equipo» SHALL ofrecer «Mes anterior», «Mes siguiente» (desactivado en el mes en curso del navegador) y el filtro «Estado» con «Todos», «Pendientes», «Aprobados» y «Rechazados», igual que «Mis gastos», pidiendo la lista con `scope=all`. MUST ofrecer también el botón «Pendientes de todos los meses», que vuelve a ese modo.

#### Scenario: Cambiar de mes

- **GIVEN** que «Gastos del equipo» muestra diciembre de 2026 con el filtro «Todos»
- **WHEN** Ana pulsa «Mes anterior»
- **THEN** la interfaz pide `GET /api/v1/expenses?period=2026-11&scope=all` y muestra «noviembre de 2026»

#### Scenario: Pendientes de un mes

- **GIVEN** que «Gastos del equipo» muestra noviembre de 2026 con el filtro «Todos»
- **WHEN** Ana elige «Pendientes» en «Estado»
- **THEN** la interfaz pide `GET /api/v1/expenses?period=2026-11&status=PENDING&scope=all` y sigue en noviembre de 2026

#### Scenario: Mes del equipo sin gastos

- **WHEN** con el filtro «Todos» y «Persona» en «Todas» la API responde `200 { "expenses": [] }` para diciembre de 2026
- **THEN** la interfaz muestra «No hay gastos del equipo en diciembre de 2026.»

#### Scenario: Ningún gasto con esos filtros

- **WHEN** con el filtro «Rechazados», o con una persona elegida, la API responde `200 { "expenses": [] }` para diciembre de 2026
- **THEN** la interfaz muestra «No hay gastos con esos filtros en diciembre de 2026.»

#### Scenario: Volver a los Pendientes de todos los meses

- **WHEN** Ana pulsa «Pendientes de todos los meses» en el modo por mes
- **THEN** la interfaz pide `GET /api/v1/expenses?status=PENDING&scope=all` y muestra ese modo

### Requirement: Filtro «Persona» en «Gastos del equipo»

«Gastos del equipo» SHALL ofrecer el filtro «Persona» con «Todas» y, por nombre, los autores de la última lista cargada con «Persona» en «Todas» para el mismo mes (o modo) y estado. Al elegir una persona, la interfaz MUST pedir la misma lista con su `authorId`. Al cambiar de mes, de estado o de modo, «Persona» vuelve a «Todas».

#### Scenario: Opciones del filtro

- **WHEN** la lista de diciembre de 2026 con «Persona» en «Todas» trae dos gastos de Marta y uno de Luis
- **THEN** el filtro «Persona» ofrece «Todas», «Luis» y «Marta», una vez cada uno y por orden alfabético

#### Scenario: Elegir una persona

- **GIVEN** que «Gastos del equipo» muestra diciembre de 2026 con el filtro «Todos»
- **WHEN** Ana elige «Marta» en «Persona»
- **THEN** la interfaz pide `GET /api/v1/expenses?period=2026-12&scope=all&authorId=<id de Marta>`
- **AND** el filtro «Persona» sigue ofreciendo «Luis» y «Marta»

#### Scenario: Persona en los Pendientes de todos los meses

- **GIVEN** que la pantalla está en «Pendientes de todos los meses» y la lista trae Pendientes de Marta y de Luis
- **WHEN** Ana elige «Luis» en «Persona»
- **THEN** la interfaz pide `GET /api/v1/expenses?status=PENDING&scope=all&authorId=<id de Luis>`

#### Scenario: Cambiar de mes vuelve a «Todas»

- **GIVEN** que «Gastos del equipo» muestra diciembre de 2026 con «Marta» elegida en «Persona»
- **WHEN** Ana pulsa «Mes anterior»
- **THEN** la interfaz pide `GET /api/v1/expenses?period=2026-11&scope=all`, sin `authorId`, y «Persona» muestra «Todas»

#### Scenario: Lista vacía

- **WHEN** la lista con «Persona» en «Todas» no trae ningún gasto
- **THEN** el filtro «Persona» solo ofrece «Todas»

### Requirement: Detalle desde «Gastos del equipo»

Al tocar un gasto de «Gastos del equipo», la interfaz SHALL mostrar su detalle, igual que desde «Mis gastos». «Volver a la lista» MUST volver a «Gastos del equipo» en el mismo modo, mes, estado y persona, y pedir de nuevo la lista.

#### Scenario: Abrir y volver

- **GIVEN** que Ana abrió desde «Gastos del equipo», en noviembre de 2026 con el filtro «Pendientes» y «Marta» en «Persona», un gasto de Marta
- **WHEN** pulsa «Volver a la lista»
- **THEN** la interfaz muestra «Gastos del equipo» en noviembre de 2026 con «Pendientes» y «Marta», y pide `GET /api/v1/expenses?period=2026-11&status=PENDING&scope=all&authorId=<id de Marta>`

#### Scenario: Volver tras decidir

- **GIVEN** que Ana abrió un gasto Pendiente de Marta desde «Pendientes de todos los meses» y lo aprobó
- **WHEN** pulsa «Volver a la lista»
- **THEN** la interfaz vuelve a «Pendientes de todos los meses», pide la lista de nuevo y el gasto aprobado ya no aparece

#### Scenario: Gasto propio desde la lista del equipo

- **WHEN** Ana abre desde «Gastos del equipo» un gasto Pendiente marcado «Tuyo»
- **THEN** el detalle muestra «Editar» y «Borrar», y no muestra «Aprobar» ni «Rechazar»

### Requirement: Errores al cargar «Gastos del equipo»

Si la API responde `401 UNAUTHENTICATED` al pedir la lista del equipo, la interfaz SHALL volver a la pantalla de acceso. Si responde con cualquier otro error o no responde, MUST mostrar «No se han podido cargar los gastos del equipo.» y el botón «Reintentar».

#### Scenario: La sesión había caducado

- **WHEN** la API responde `401 UNAUTHENTICATED` al pedir la lista del equipo
- **THEN** la interfaz vuelve a la pantalla de acceso

#### Scenario: Servicio no disponible

- **WHEN** la API responde con un error `5xx`, con un `403` o no responde al pedir la lista del equipo
- **THEN** la interfaz muestra «No se han podido cargar los gastos del equipo.» y el botón «Reintentar», que vuelve a pedir la misma lista

### Requirement: Permisos de la lista propia y la del equipo

`GET /api/v1/expenses` SHALL exigir una sesión válida sin contraseña temporal. Con `scope=all` o con `authorId`, MUST responder `403 FORBIDDEN` a un miembro, sin ningún gasto. A un responsable le responde con la lista del equipo.

#### Scenario: Sin sesión

- **WHEN** alguien sin sesión pide `GET /api/v1/expenses?period=2026-12`
- **THEN** la API responde `401 UNAUTHENTICATED`

#### Scenario: Con contraseña temporal

- **WHEN** una persona con contraseña temporal pide `GET /api/v1/expenses?period=2026-12`
- **THEN** la API responde `403 PASSWORD_CHANGE_REQUIRED`

#### Scenario: Un miembro pide todos los gastos

- **WHEN** Marta, miembro, pide `GET /api/v1/expenses?period=2026-12&scope=all`
- **THEN** la API responde `403 FORBIDDEN` sin ningún gasto

#### Scenario: Un miembro pide los gastos de otra persona

- **WHEN** Marta, miembro, pide `GET /api/v1/expenses?period=2026-12&authorId=<id de Luis>`, y después con su propio `id`
- **THEN** la API responde las dos veces `403 FORBIDDEN` sin ningún gasto

#### Scenario: Un responsable pide todos los gastos

- **WHEN** Ana, responsable, pide `GET /api/v1/expenses?period=2026-12&scope=all`, y después con `authorId` el `id` de Marta
- **THEN** la API responde las dos veces `200` con la lista del equipo, y la segunda solo con los gastos de Marta

## MODIFIED Requirements

### Requirement: Validación de la consulta de la lista

`GET /api/v1/expenses` SHALL responder `400 VALIDATION_ERROR`, con un detalle `{ field, code, message }` por campo, si falta `period` y `status` no es `PENDING` (`REQUIRED`), o si `period` no tiene la forma `AAAA-MM` de un mes que existe, `status` no es `PENDING`, `APPROVED` ni `REJECTED`, `scope` no es `mine` ni `all`, o `authorId` no es un UUID o va junto a `scope=mine` (`INVALID`).

#### Scenario: Falta el periodo

- **WHEN** Marta pide `GET /api/v1/expenses`, y después `GET /api/v1/expenses?status=APPROVED`
- **THEN** la API responde las dos veces `400 VALIDATION_ERROR` con el detalle `{ field: "period", code: "REQUIRED" }`

#### Scenario: Periodo mal formado

- **WHEN** Marta pide la lista con `period` `2026-13`, otra vez con `2026-1` y otra con `diciembre`
- **THEN** la API responde las tres veces `400 VALIDATION_ERROR` con el detalle `{ field: "period", code: "INVALID" }`

#### Scenario: Estado desconocido

- **WHEN** Marta pide `GET /api/v1/expenses?period=2026-12&status=DRAFT`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "status", code: "INVALID" }`

#### Scenario: Ámbito desconocido

- **WHEN** Marta pide `GET /api/v1/expenses?period=2026-12&scope=team`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "scope", code: "INVALID" }`

#### Scenario: authorId que no es un UUID

- **WHEN** Ana, responsable, pide `GET /api/v1/expenses?period=2026-12&scope=all&authorId=abc`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "authorId", code: "INVALID" }`

#### Scenario: authorId con scope=mine

- **WHEN** Ana pide `GET /api/v1/expenses?period=2026-12&scope=mine&authorId=<id de Marta>`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "authorId", code: "INVALID" }`

#### Scenario: La forma va antes que el rol

- **WHEN** Marta, miembro, pide `GET /api/v1/expenses?period=2026-12&authorId=abc`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "authorId", code: "INVALID" }`, no `403`

## REMOVED Requirements

### Requirement: Permisos de la lista de gastos

**Reason**: Su escenario «Un responsable pide todos los gastos antes de tener su lista» era provisional: respondía `403` a un responsable con `scope=all` o `authorId` hasta que existiera su lista, y este change la abre. Un requisito MODIFIED no puede quitar un escenario.

**Migration**: Lo sustituye «Permisos de la lista propia y la del equipo», con los mismos escenarios de sesión y de miembro, y un responsable recibe la lista del equipo.

# Spec Delta

## ADDED Requirements

### Requirement: Lista de mis gastos de un periodo

Cualquier persona con sesión, responsable o miembro, SHALL poder pedir sus propios gastos de un periodo con `GET /api/v1/expenses?period=AAAA-MM`, opcionalmente filtrados por `status`. La API responde `200 { "expenses": [...] }`, sin paginación, con cada gasto en la misma forma que la respuesta del alta, ordenados de la fecha más reciente a la más antigua y, a igual fecha, del último apuntado al primero. Nunca incluye gastos de otras personas.

#### Scenario: Mis gastos de un periodo

- **GIVEN** que el mes de inicio es `2026-12` y Marta, miembro, tiene en el periodo `2026-12` tres gastos con las fechas `2026-12-05`, `2026-12-08` y `2026-11-20` (este último en `2026-12` por ser anterior al mes de inicio), y Luis tiene uno en `2026-12`
- **WHEN** Marta pide `GET /api/v1/expenses?period=2026-12`
- **THEN** la API responde `200` con `expenses` con sus tres gastos en el orden `2026-12-08`, `2026-12-05` y `2026-11-20`, cada uno con `id`, `date`, `amountCents`, `category`, `concept`, `period`, `status`, `author` y `createdAt`
- **AND** el gasto de Luis no aparece

#### Scenario: Mismo día, el último apuntado primero

- **GIVEN** que Marta apuntó dos gastos con la fecha `2026-12-05`, el de «Taxi» a las 09:00 y el de «Parking» a las 10:00
- **WHEN** Marta pide la lista del periodo `2026-12`
- **THEN** «Parking» aparece antes que «Taxi»

#### Scenario: Un responsable solo ve los suyos

- **GIVEN** que Ana es responsable y en el periodo `2026-12` hay un gasto suyo y otro de Marta
- **WHEN** Ana pide `GET /api/v1/expenses?period=2026-12`, y después `GET /api/v1/expenses?period=2026-12&scope=mine`
- **THEN** la API responde las dos veces `200` solo con el gasto de Ana

#### Scenario: Filtrar por estado

- **GIVEN** que Marta tiene en el periodo `2026-12` un gasto Pendiente, uno Aprobado y uno Rechazado
- **WHEN** Marta pide `GET /api/v1/expenses?period=2026-12&status=APPROVED`
- **THEN** la API responde `200` solo con el gasto Aprobado

#### Scenario: Todos mis Pendientes sin periodo

- **GIVEN** que Marta tiene un gasto Pendiente en `2026-11`, otro Pendiente en `2026-12` y uno Aprobado en `2026-12`, y Luis tiene uno Pendiente en `2026-12`
- **WHEN** Marta pide `GET /api/v1/expenses?status=PENDING`
- **THEN** la API responde `200` con sus dos gastos Pendientes y ninguno más

#### Scenario: Periodo sin gastos

- **WHEN** Marta pide la lista de un periodo en el que no tiene gastos
- **THEN** la API responde `200 { "expenses": [] }`

### Requirement: Validación de la consulta de la lista

`GET /api/v1/expenses` SHALL responder `400 VALIDATION_ERROR`, con un detalle `{ field, code, message }` por campo, si falta `period` y `status` no es `PENDING` (`REQUIRED`), o si `period` no tiene la forma `AAAA-MM` de un mes que existe, `status` no es `PENDING`, `APPROVED` ni `REJECTED`, o `scope` no es `mine` ni `all` (`INVALID`).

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

### Requirement: Permisos de la lista de gastos

`GET /api/v1/expenses` SHALL exigir una sesión válida sin contraseña temporal. Con `scope=all` o con `authorId`, MUST responder `403 FORBIDDEN` a un miembro. Hasta que exista la lista de todos los gastos para responsables, también responde `403 FORBIDDEN` a un responsable con `scope=all` o con `authorId`.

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

- **WHEN** Marta, miembro, pide `GET /api/v1/expenses?period=2026-12&authorId=<id de Luis>`
- **THEN** la API responde `403 FORBIDDEN` sin ningún gasto

#### Scenario: Un responsable pide todos los gastos antes de tener su lista

- **WHEN** Ana, responsable, pide `GET /api/v1/expenses?period=2026-12&scope=all`, y después con `authorId` el `id` de Marta
- **THEN** la API responde las dos veces `403 FORBIDDEN`

### Requirement: Detalle de un gasto con su historial

`GET /api/v1/expenses/{id}` SHALL responder `200` a quien apuntó el gasto y a cualquier responsable con el gasto, en la forma de la respuesta del alta, y `history`: la lista de sus eventos en orden cronológico, cada uno con `type` (`CREATED`, `APPROVED`, `REJECTED` o `REVERTED`), `actor` (`id` y `name`), `at` (instante ISO 8601) y `reason` (`null` si no tiene motivo).

#### Scenario: Quien lo apuntó ve su gasto

- **GIVEN** que Marta apuntó un gasto en el instante `2026-12-09T09:30:00.000Z`
- **WHEN** Marta pide `GET /api/v1/expenses/{id}` con su `id`
- **THEN** la API responde `200` con el gasto completo, `author` Marta y `createdAt` `2026-12-09T09:30:00.000Z`
- **AND** `history` tiene un único evento `{ type: "CREATED", actor: { id, name } de Marta, at: "2026-12-09T09:30:00.000Z", reason: null }`

#### Scenario: Un responsable ve un gasto ajeno

- **GIVEN** que Marta apuntó un gasto
- **WHEN** Ana, responsable, pide su detalle
- **THEN** la API responde `200` con el gasto y su historial, con `author` Marta

#### Scenario: Historial en orden cronológico

- **GIVEN** que un gasto de Marta tiene el evento `CREATED` de Marta a las 09:30 y después el evento `REJECTED` de Ana a las 11:00 con el motivo «Falta el ticket»
- **WHEN** Marta pide su detalle
- **THEN** `history` tiene primero el evento `CREATED` con `reason` `null` y después el `REJECTED` con Ana como `actor` y `reason` «Falta el ticket»

### Requirement: Permisos del detalle de un gasto

`GET /api/v1/expenses/{id}` SHALL exigir una sesión válida sin contraseña temporal. A un miembro que pide un gasto de otra persona MUST responderle `404 NOT_FOUND`, igual que a un gasto que no existe o a un `id` que no es un UUID, para no revelar que existe.

#### Scenario: Un miembro pide un gasto ajeno

- **GIVEN** que Luis apuntó un gasto
- **WHEN** Marta, miembro, pide su detalle
- **THEN** la API responde `404 NOT_FOUND`, con el mismo cuerpo que para un gasto que no existe

#### Scenario: Gasto que no existe o id mal formado

- **WHEN** Marta pide el detalle de un UUID que no es de ningún gasto, y después de `abc`
- **THEN** la API responde las dos veces `404 NOT_FOUND`

#### Scenario: Sin sesión

- **WHEN** alguien sin sesión pide el detalle de un gasto que existe
- **THEN** la API responde `401 UNAUTHENTICATED`

#### Scenario: Con contraseña temporal

- **WHEN** una persona con contraseña temporal pide el detalle de un gasto suyo
- **THEN** la API responde `403 PASSWORD_CHANGE_REQUIRED`

### Requirement: Pantalla «Mis gastos»

La pantalla de inicio SHALL ofrecer el botón «Mis gastos», que abre la lista de los gastos propios del mes en curso del navegador. Cada gasto muestra su fecha (`DD/MM/AAAA`), concepto, categoría con su etiqueta en español, importe en euros y estado («Pendiente», «Aprobado» o «Rechazado»). La pantalla ofrece «Apuntar gasto» y «Volver al inicio», y MUST poder usarse en un móvil de 360 px y en escritorio.

#### Scenario: Abrir mis gastos

- **GIVEN** que el reloj del navegador marca el 9 de diciembre de 2026 en su hora local
- **WHEN** la persona pulsa «Mis gastos» en la pantalla de inicio
- **THEN** la interfaz pide `GET /api/v1/expenses?period=2026-12` y muestra el título «Mis gastos» y el mes «diciembre de 2026»

#### Scenario: Un gasto en la lista

- **WHEN** la lista recibe un gasto con fecha `2026-12-05`, concepto «Comida en Zaragoza», categoría `MEALS_ALLOWANCE`, `amountCents` `1250` y `status` `PENDING`
- **THEN** la interfaz lo muestra con «05/12/2026», «Comida en Zaragoza», «Dietas», «12,50 €» y «Pendiente»

#### Scenario: Mes sin gastos

- **WHEN** la API responde `200 { "expenses": [] }` para diciembre de 2026 sin filtro de estado
- **THEN** la interfaz muestra «No tienes gastos en diciembre de 2026.»

#### Scenario: Volver al inicio

- **WHEN** la persona pulsa «Volver al inicio» en «Mis gastos»
- **THEN** la interfaz muestra la pantalla de inicio

### Requirement: Cambiar de mes en «Mis gastos»

«Mis gastos» SHALL ofrecer «Mes anterior» y «Mes siguiente» para pedir la lista de otro mes, conservando el filtro de estado. «Mes siguiente» MUST estar desactivado en el mes en curso del navegador.

#### Scenario: Ir al mes anterior

- **GIVEN** que «Mis gastos» muestra diciembre de 2026, el mes en curso del navegador
- **WHEN** la persona pulsa «Mes anterior»
- **THEN** la interfaz pide `GET /api/v1/expenses?period=2026-11` y muestra «noviembre de 2026»
- **AND** «Mes siguiente» queda activado

#### Scenario: No se pasa del mes en curso

- **WHEN** «Mis gastos» muestra el mes en curso del navegador
- **THEN** «Mes siguiente» está desactivado

#### Scenario: Cambio de año

- **GIVEN** que «Mis gastos» muestra enero de 2027
- **WHEN** la persona pulsa «Mes anterior»
- **THEN** la interfaz pide la lista de `2026-12` y muestra «diciembre de 2026»

### Requirement: Filtrar por estado en «Mis gastos»

«Mis gastos» SHALL ofrecer un filtro «Estado» con «Todos», «Pendientes», «Aprobados» y «Rechazados». Al elegir uno que no es «Todos», la interfaz pide la lista del mismo mes con su `status`.

#### Scenario: Elegir un estado

- **GIVEN** que «Mis gastos» muestra diciembre de 2026 con el filtro «Todos»
- **WHEN** la persona elige «Pendientes»
- **THEN** la interfaz pide `GET /api/v1/expenses?period=2026-12&status=PENDING`

#### Scenario: Ningún gasto con ese estado

- **WHEN** con el filtro «Rechazados» la API responde `200 { "expenses": [] }` para diciembre de 2026
- **THEN** la interfaz muestra «No tienes gastos con ese estado en diciembre de 2026.»

#### Scenario: El filtro se mantiene al cambiar de mes

- **GIVEN** que «Mis gastos» muestra diciembre de 2026 con el filtro «Aprobados»
- **WHEN** la persona pulsa «Mes anterior»
- **THEN** la interfaz pide `GET /api/v1/expenses?period=2026-11&status=APPROVED`

### Requirement: Detalle de un gasto en la interfaz

Al tocar un gasto de «Mis gastos», la interfaz SHALL mostrar su detalle: fecha, importe, categoría, concepto, periodo, estado, quién lo apuntó y cuándo, y el historial con cada evento, su autor, su fecha y hora en la hora local del navegador y su motivo si lo tiene. «Volver a la lista» MUST volver a «Mis gastos» con el mismo mes y el mismo filtro.

#### Scenario: Abrir el detalle

- **GIVEN** que el navegador está en la zona `Europe/Madrid`
- **WHEN** la persona toca en la lista el gasto de Marta con fecha `2026-12-05`, `amountCents` `1250`, categoría `MEALS_ALLOWANCE`, concepto «Comida en Zaragoza», `period` `2026-12`, `status` `PENDING` y `createdAt` `2026-12-09T09:30:00.000Z`
- **THEN** la interfaz pide `GET /api/v1/expenses/{id}` y muestra «05/12/2026», «12,50 €», «Dietas», «Comida en Zaragoza», «diciembre de 2026» y «Pendiente»
- **AND** muestra «Apuntado por Marta el 09/12/2026 a las 10:30.» y en el historial el evento «Apuntado», de Marta, el 09/12/2026 a las 10:30

#### Scenario: Eventos de decisión en el historial

- **WHEN** el detalle recibe un historial con `CREATED`, `REJECTED` con el motivo «Falta el ticket», `REVERTED` con el motivo «Ticket encontrado» y `APPROVED`
- **THEN** la interfaz muestra, en ese orden, «Apuntado», «Rechazado» con «Motivo: Falta el ticket», «Devuelto a Pendiente» con «Motivo: Ticket encontrado» y «Aprobado», cada uno con su autor, fecha y hora

#### Scenario: Volver a la lista

- **GIVEN** que la persona abrió el detalle desde «Mis gastos» en noviembre de 2026 con el filtro «Pendientes»
- **WHEN** pulsa «Volver a la lista»
- **THEN** la interfaz muestra «Mis gastos» en noviembre de 2026 con el filtro «Pendientes»

### Requirement: Errores al cargar mis gastos o un detalle

Si la API responde `401 UNAUTHENTICATED` al pedir la lista o un detalle, la interfaz SHALL volver a la pantalla de acceso. Si responde con un error `5xx` o no responde, MUST explicarlo en español y ofrecer «Reintentar». Si el detalle responde `404`, MUST decir que el gasto no está disponible y ofrecer «Volver a la lista».

#### Scenario: La sesión había caducado

- **WHEN** la API responde `401 UNAUTHENTICATED` al pedir la lista, o al pedir un detalle
- **THEN** la interfaz vuelve a la pantalla de acceso

#### Scenario: Servicio no disponible en la lista

- **WHEN** la API responde con un error `5xx` o no responde al pedir la lista
- **THEN** la interfaz muestra «No se han podido cargar tus gastos.» y el botón «Reintentar», que vuelve a pedir la misma lista

#### Scenario: Servicio no disponible en el detalle

- **WHEN** la API responde con un error `5xx` o no responde al pedir un detalle
- **THEN** la interfaz muestra «No se ha podido cargar el gasto.» y el botón «Reintentar», que vuelve a pedir el mismo detalle

#### Scenario: Gasto no disponible

- **WHEN** la API responde `404 NOT_FOUND` al pedir un detalle
- **THEN** la interfaz muestra «Este gasto no existe o ya no está disponible.» y el botón «Volver a la lista»

## MODIFIED Requirements

### Requirement: Formulario para apuntar un gasto

La pantalla de inicio y la pantalla «Mis gastos» SHALL ofrecer el botón «Apuntar gasto», que abre un formulario con fecha, importe en euros, categoría (con su etiqueta en español) y concepto. El formulario propone la fecha de hoy del navegador, se envía en un solo paso con «Apuntar gasto» y ofrece «Cancelar», que vuelve a la pantalla desde la que se abrió. MUST poder usarse en un móvil de 360 px y en escritorio.

#### Scenario: Abrir el formulario

- **GIVEN** que el reloj del navegador marca el 9 de diciembre de 2026 en su hora local
- **WHEN** la persona pulsa «Apuntar gasto» en la pantalla de inicio o en «Mis gastos»
- **THEN** la interfaz muestra el formulario con la fecha `2026-12-09`, el importe y el concepto vacíos, y la categoría sin elegir
- **AND** la categoría ofrece «Dietas», «Desplazamientos», «Material de oficina», «Comidas con clientes» y «Otros»

#### Scenario: Apuntar en un solo paso

- **WHEN** la persona escribe el importe `12,50`, elige «Dietas», escribe el concepto «Comida en Zaragoza» y pulsa «Apuntar gasto»
- **THEN** la interfaz envía `{ "date": "2026-12-09", "amountCents": 1250, "category": "MEALS_ALLOWANCE", "concept": "Comida en Zaragoza" }` a `POST /api/v1/expenses`
- **AND** el botón «Apuntar gasto» queda desactivado hasta que llega la respuesta

#### Scenario: Cancelar

- **WHEN** la persona pulsa «Cancelar» en el formulario abierto desde la pantalla de inicio
- **THEN** la interfaz vuelve a la pantalla de inicio sin llamar a `POST /api/v1/expenses`

#### Scenario: Cancelar desde mis gastos

- **GIVEN** que la persona abrió el formulario desde «Mis gastos» en noviembre de 2026 con el filtro «Pendientes»
- **WHEN** pulsa «Cancelar»
- **THEN** la interfaz vuelve a «Mis gastos» en noviembre de 2026 con el filtro «Pendientes», sin llamar a `POST /api/v1/expenses`

#### Scenario: Campos vacíos en el formulario

- **WHEN** la persona borra la fecha, deja vacíos el importe, la categoría y el concepto, y pulsa «Apuntar gasto»
- **THEN** la interfaz muestra «Indica la fecha del gasto.», «Indica el importe.», «Elige una categoría.» y «Escribe el concepto.», cada uno junto a su campo, sin llamar a la API

#### Scenario: Concepto demasiado largo en el formulario

- **WHEN** la persona escribe un concepto de 201 caracteres y pulsa «Apuntar gasto»
- **THEN** la interfaz muestra «El concepto admite como máximo 200 caracteres.» sin llamar a la API

### Requirement: Respuesta de la API en el formulario

Tras enviar el formulario, si la API responde `201`, la interfaz SHALL ir a «Mis gastos» en el periodo del gasto, sin filtro de estado, con un aviso del gasto apuntado; y SHALL explicar en español, junto a su campo y sin perder lo escrito, cada error de validación que devuelva la API.

#### Scenario: Aviso del gasto apuntado

- **WHEN** la API responde `201` con un gasto de `amountCents` `1250`, categoría `MEALS_ALLOWANCE`, fecha `2026-12-05` y `period` `2026-12`
- **THEN** la interfaz muestra «Mis gastos» en diciembre de 2026, con el filtro «Todos», el aviso «Gasto apuntado: 12,50 € en Dietas, periodo diciembre de 2026.» y la lista de ese periodo pedida de nuevo a la API

#### Scenario: Periodo distinto del mes de la fecha

- **WHEN** la API responde `201` con un gasto de `amountCents` `1250`, categoría `MEALS_ALLOWANCE`, fecha `2026-11-20` y `period` `2026-12`
- **THEN** la interfaz muestra «Mis gastos» en diciembre de 2026 con el aviso «Gasto apuntado: 12,50 € en Dietas, periodo diciembre de 2026 (su fecha es de noviembre de 2026).»

#### Scenario: Fecha rechazada por la API

- **WHEN** la API responde `400 VALIDATION_ERROR` con el detalle de `date` `DATE_IN_FUTURE`, `DATE_TOO_OLD` o `INVALID`
- **THEN** la interfaz sigue en el formulario con lo escrito y muestra junto a la fecha «La fecha no puede ser posterior a hoy.», «La fecha no puede tener más de 90 días.» o «La fecha no es válida.» respectivamente

#### Scenario: La sesión había caducado

- **WHEN** la persona envía el formulario y la API responde `401 UNAUTHENTICATED`
- **THEN** la interfaz vuelve a la pantalla de acceso

#### Scenario: Servicio no disponible al guardar

- **WHEN** la persona envía el formulario y la API responde con un error `5xx` o no responde
- **THEN** la interfaz sigue en el formulario con lo escrito y muestra «No se ha podido guardar el gasto. Inténtalo de nuevo.»

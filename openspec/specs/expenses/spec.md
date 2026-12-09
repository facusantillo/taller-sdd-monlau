# expenses Specification

## Purpose

Los gastos del equipo: apuntar un gasto propio con sus validaciones y verlo, editarlo o borrarlo mientras está Pendiente, tanto por la API como desde la interfaz en el móvil y en el escritorio.

## Requirements

### Requirement: Apuntar un gasto propio

Cualquier persona con sesión, responsable o miembro, SHALL poder apuntar un gasto con fecha (`AAAA-MM-DD`), importe en céntimos (`amountCents`), categoría y concepto mediante `POST /api/v1/expenses`. El sistema guarda a esa persona como autora, crea el gasto Pendiente con su periodo contable y responde `201` con `id`, `date`, `amountCents`, `category`, `concept`, `period`, `status`, `author` (`id` y `name`) y `createdAt`.

#### Scenario: Un miembro apunta un gasto

- **GIVEN** que hoy es 2026-12-09 en la zona horaria de la instalación, el mes de inicio es `2026-12` y Marta es miembro con sesión
- **WHEN** Marta envía `{ "date": "2026-12-05", "amountCents": 1250, "category": "MEALS_ALLOWANCE", "concept": "Comida en Zaragoza" }`
- **THEN** la API responde `201` con esa fecha, ese importe, esa categoría y ese concepto, `period` `2026-12`, `status` `PENDING`, `author` con el `id` y el nombre de Marta, un `id` nuevo y `createdAt`

#### Scenario: Un responsable apunta un gasto

- **WHEN** un responsable con sesión apunta un gasto válido
- **THEN** la API responde `201` con el gasto Pendiente y él como autor

#### Scenario: Autor, periodo y estado los pone el sistema

- **WHEN** Marta apunta un gasto válido y el cuerpo incluye además `"authorId"` con el `id` de otra persona, `"period": "2026-10"` y `"status": "APPROVED"`
- **THEN** la API responde `201` con `author` Marta, el periodo que calcula el sistema y `status` `PENDING`

#### Scenario: Concepto sin espacios sobrantes

- **WHEN** Marta apunta un gasto válido con el concepto `"  Taxi al aeropuerto  "`
- **THEN** la API responde `201` con el concepto `"Taxi al aeropuerto"`

#### Scenario: La creación queda en el historial

- **WHEN** Marta apunta un gasto válido
- **THEN** el historial del gasto tiene un único evento, de creación, con Marta como autora y el instante en que lo apuntó

### Requirement: Validación de los datos del gasto

Al apuntar un gasto, el sistema SHALL rechazar con `400 VALIDATION_ERROR`, sin crear nada, un dato no válido, con un detalle `{ field, code, message }` por campo: `REQUIRED` si falta o está vacío (también un concepto solo con espacios); `INVALID` si su forma o tipo no es correcto; `AMOUNT_NOT_POSITIVE`, `UNKNOWN_CATEGORY` y `CONCEPT_LENGTH` (más de 200 caracteres tras recortar) para las reglas de cada campo.

#### Scenario: Importe de cero o negativo

- **WHEN** Marta apunta un gasto con `amountCents` `0`, y otro con `amountCents` `-500`
- **THEN** la API responde las dos veces `400 VALIDATION_ERROR` con el detalle `{ field: "amountCents", code: "AMOUNT_NOT_POSITIVE" }`
- **AND** no se crea ningún gasto

#### Scenario: Importe que no es un entero de céntimos o es demasiado alto

- **WHEN** Marta apunta un gasto con `amountCents` `12.5`, otro con `"1250"` (texto) y otro con `2147483648`
- **THEN** la API responde las tres veces `400 VALIDATION_ERROR` con el detalle `{ field: "amountCents", code: "INVALID" }`

#### Scenario: Importe máximo aceptado

- **WHEN** Marta apunta un gasto con `amountCents` `2147483647`
- **THEN** la API responde `201`

#### Scenario: Categoría fuera de la lista

- **WHEN** Marta apunta un gasto con la categoría `"FUEL"`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "category", code: "UNKNOWN_CATEGORY" }`

#### Scenario: Las cinco categorías se aceptan

- **WHEN** Marta apunta un gasto con cada una de las categorías `MEALS_ALLOWANCE`, `TRAVEL`, `OFFICE_SUPPLIES`, `CLIENT_MEALS` y `OTHER`
- **THEN** la API responde `201` las cinco veces

#### Scenario: Concepto vacío o solo con espacios

- **WHEN** Marta apunta un gasto con el concepto `""`, y otro con `"   "`
- **THEN** la API responde las dos veces `400 VALIDATION_ERROR` con el detalle `{ field: "concept", code: "REQUIRED" }`

#### Scenario: Concepto demasiado largo

- **WHEN** Marta apunta un gasto con un concepto de 201 caracteres
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "concept", code: "CONCEPT_LENGTH" }`

#### Scenario: Concepto de 200 caracteres

- **WHEN** Marta apunta un gasto con un concepto de 200 caracteres, o de 200 caracteres rodeados de espacios
- **THEN** la API responde `201`

#### Scenario: Fecha con otra forma o que no existe

- **WHEN** Marta apunta un gasto con la fecha `"2026-02-30"`, otro con `"05/12/2026"` y otro con `"2026-12-05T10:00:00Z"`
- **THEN** la API responde las tres veces `400 VALIDATION_ERROR` con el detalle `{ field: "date", code: "INVALID" }`

#### Scenario: Campos que faltan

- **WHEN** Marta envía un cuerpo vacío `{}`
- **THEN** la API responde `400 VALIDATION_ERROR` con un detalle `REQUIRED` para `date`, `amountCents`, `category` y `concept`

#### Scenario: Varios datos no válidos a la vez

- **GIVEN** que hoy es 2026-12-09 en la zona horaria de la instalación
- **WHEN** Marta apunta un gasto con la fecha `2026-12-10`, `amountCents` `0`, la categoría `"FUEL"` y un concepto de 201 caracteres
- **THEN** la API responde `400 VALIDATION_ERROR` con un detalle para cada uno de los cuatro campos: `DATE_IN_FUTURE`, `AMOUNT_NOT_POSITIVE`, `UNKNOWN_CATEGORY` y `CONCEPT_LENGTH`

### Requirement: Fecha del gasto contada desde hoy en la zona de la instalación

Al apuntar un gasto, el sistema SHALL rechazar con `400 VALIDATION_ERROR` una fecha posterior a hoy (`DATE_IN_FUTURE`) y una fecha con más de 90 días de antigüedad (`DATE_TOO_OLD`), contados desde la fecha del gasto hasta hoy. «Hoy» MUST ser el día en curso en la zona horaria de la instalación, nunca en UTC ni en la del navegador.

#### Scenario: Fecha de hoy

- **GIVEN** que hoy es 2026-12-09 en la zona horaria de la instalación
- **WHEN** Marta apunta un gasto con la fecha `2026-12-09`
- **THEN** la API responde `201`

#### Scenario: Fecha de mañana

- **GIVEN** que hoy es 2026-12-09 en la zona horaria de la instalación
- **WHEN** Marta apunta un gasto con la fecha `2026-12-10`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "date", code: "DATE_IN_FUTURE" }`

#### Scenario: Exactamente 90 días

- **GIVEN** que hoy es 2026-12-09 en la zona horaria de la instalación
- **WHEN** Marta apunta un gasto con la fecha `2026-09-10`
- **THEN** la API responde `201`

#### Scenario: 91 días

- **GIVEN** que hoy es 2026-12-09 en la zona horaria de la instalación
- **WHEN** Marta apunta un gasto con la fecha `2026-09-09`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "date", code: "DATE_TOO_OLD" }`

#### Scenario: Primer día del año en Madrid y último en UTC

- **GIVEN** que la zona horaria de la instalación es `Europe/Madrid`, el instante actual es `2026-12-31T23:30:00Z` (00:30 del 1 de enero de 2027 en Madrid) y el mes de inicio es `2026-12`
- **WHEN** Marta apunta un gasto con la fecha `2027-01-01`
- **THEN** la API responde `201` con `period` `2027-01`

#### Scenario: Último día del mes en Madrid y primero del siguiente en otra zona

- **GIVEN** que la zona horaria de la instalación es `Europe/Madrid` y el instante actual es `2026-12-31T22:30:00Z` (23:30 del 31 de diciembre en Madrid)
- **WHEN** Marta apunta un gasto con la fecha `2027-01-01`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "date", code: "DATE_IN_FUTURE" }`

### Requirement: Permisos para apuntar un gasto

Apuntar un gasto SHALL exigir una sesión válida sin contraseña temporal. El gasto MUST tener siempre como autora a la persona de la sesión: nadie puede apuntar un gasto en nombre de otra persona.

#### Scenario: Sin sesión

- **WHEN** alguien sin sesión envía `POST /api/v1/expenses` con un gasto válido
- **THEN** la API responde `401 UNAUTHENTICATED` y no se crea ningún gasto

#### Scenario: Con contraseña temporal

- **WHEN** una persona con contraseña temporal envía `POST /api/v1/expenses` con un gasto válido
- **THEN** la API responde `403 PASSWORD_CHANGE_REQUIRED` y no se crea ningún gasto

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

### Requirement: Importe en euros en el formulario

El formulario SHALL aceptar el importe en euros con coma o punto decimal y como máximo dos decimales, sin separador de miles, sin signo y sin el símbolo €, y MUST enviarlo a la API como un número entero de céntimos.

#### Scenario: Formatos aceptados

- **WHEN** la persona escribe como importe `12`, `12,5`, `12,50`, `12.5` o `12.50` y envía el formulario
- **THEN** la interfaz envía `amountCents` `1200`, `1250`, `1250`, `1250` y `1250` respectivamente

#### Scenario: Céntimos exactos

- **WHEN** la persona escribe como importe `0,10`, `19,99` o `1234,56`
- **THEN** la interfaz envía `amountCents` `10`, `1999` y `123456` respectivamente

#### Scenario: Más de dos decimales

- **WHEN** la persona escribe como importe `12,505` y pulsa «Apuntar gasto»
- **THEN** la interfaz muestra «El importe admite como máximo dos decimales.» sin llamar a la API

#### Scenario: Formato no válido

- **WHEN** la persona escribe como importe `1.234,50`, `-12`, `12 €` o `doce`, y pulsa «Apuntar gasto»
- **THEN** la interfaz muestra «Escribe el importe en euros, sin puntos de miles; por ejemplo, 12,50.» sin llamar a la API

#### Scenario: Importe de cero

- **WHEN** la persona escribe como importe `0` o `0,00` y pulsa «Apuntar gasto»
- **THEN** la interfaz muestra «El importe tiene que ser mayor que cero.» sin llamar a la API

#### Scenario: Importe demasiado alto

- **WHEN** la persona escribe como importe `21474836,48` y pulsa «Apuntar gasto»
- **THEN** la interfaz muestra «El importe es demasiado alto.» sin llamar a la API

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

### Requirement: Detalle de un gasto con su historial

`GET /api/v1/expenses/{id}` SHALL responder `200` a quien apuntó el gasto y a cualquier responsable con el gasto, en la forma de la respuesta del alta, más `updatedAt` (instante ISO 8601 de la última edición o decisión; al apuntarlo, igual que `createdAt`) y `history`: sus eventos en orden cronológico, cada uno con `type` (`CREATED`, `APPROVED`, `REJECTED` o `REVERTED`), `actor` (`id` y `name`), `at` (instante ISO 8601) y `reason` (`null` si no tiene motivo).

#### Scenario: Quien lo apuntó ve su gasto

- **GIVEN** que Marta apuntó un gasto en el instante `2026-12-09T09:30:00.000Z`
- **WHEN** Marta pide `GET /api/v1/expenses/{id}` con su `id`
- **THEN** la API responde `200` con el gasto completo, `author` Marta, `createdAt` `2026-12-09T09:30:00.000Z` y `updatedAt` `2026-12-09T09:30:00.000Z`
- **AND** `history` tiene un único evento `{ type: "CREATED", actor: { id, name } de Marta, at: "2026-12-09T09:30:00.000Z", reason: null }`

#### Scenario: Un responsable ve un gasto ajeno

- **GIVEN** que Marta apuntó un gasto
- **WHEN** Ana, responsable, pide su detalle
- **THEN** la API responde `200` con el gasto, su `updatedAt` y su historial, con `author` Marta

#### Scenario: Historial en orden cronológico

- **GIVEN** que un gasto de Marta tiene el evento `CREATED` de Marta a las 09:30 y después el evento `REJECTED` de Ana a las 11:00 con el motivo «Falta el ticket»
- **WHEN** Marta pide su detalle
- **THEN** `history` tiene primero el evento `CREATED` con `reason` `null` y después el `REJECTED` con Ana como `actor` y `reason` «Falta el ticket»

#### Scenario: updatedAt tras una edición

- **GIVEN** que Marta apuntó un gasto en el instante `2026-12-09T09:30:00.000Z` y lo editó en el instante `2026-12-09T10:15:00.000Z`
- **WHEN** Marta pide su detalle
- **THEN** la API responde `200` con `createdAt` `2026-12-09T09:30:00.000Z` y `updatedAt` `2026-12-09T10:15:00.000Z`

#### Scenario: updatedAt solo en el detalle

- **WHEN** Marta pide la lista de su periodo, apunta un gasto o edita uno
- **THEN** ninguna de esas respuestas incluye `updatedAt`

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

### Requirement: Editar un gasto Pendiente propio

Quien apuntó un gasto Pendiente SHALL poder editarlo con `PUT /api/v1/expenses/{id}` enviando su fecha, importe en céntimos, categoría y concepto, los cuatro obligatorios. El sistema recalcula el periodo contable y responde `200` con el gasto en la misma forma que la respuesta del alta: el mismo `id`, autor y `createdAt`, y estado Pendiente. La edición MUST NOT añadir ningún evento al historial.

#### Scenario: Marta corrige el importe y el concepto

- **GIVEN** que hoy es 2026-12-09 en la zona horaria de la instalación, el mes de inicio es `2026-12` y Marta, miembro, apuntó el 2026-12-05 a las 09:30 un gasto Pendiente con fecha `2026-12-05`, `amountCents` `1250`, categoría `MEALS_ALLOWANCE` y concepto «Comida en Zaragoza»
- **WHEN** Marta envía a `PUT /api/v1/expenses/{id}` `{ "date": "2026-12-05", "amountCents": 1520, "category": "MEALS_ALLOWANCE", "concept": "Comida en Zaragoza con Luis" }`
- **THEN** la API responde `200` con el mismo `id`, `amountCents` `1520`, el concepto nuevo, `period` `2026-12`, `status` `PENDING`, `author` Marta y el mismo `createdAt`
- **AND** el detalle del gasto muestra después esos mismos datos

#### Scenario: La edición no se anota en el historial

- **GIVEN** que Marta apuntó un gasto Pendiente y su historial tiene un único evento, de creación
- **WHEN** Marta lo edita dos veces
- **THEN** el historial del gasto sigue teniendo un único evento, de creación, con el instante en que lo apuntó

#### Scenario: Autor, periodo y estado los sigue poniendo el sistema

- **WHEN** Marta edita un gasto Pendiente suyo con un cuerpo válido que incluye además `"authorId"` con el `id` de otra persona, `"period": "2026-10"` y `"status": "APPROVED"`
- **THEN** la API responde `200` con `author` Marta, el periodo que calcula el sistema y `status` `PENDING`

#### Scenario: Concepto sin espacios sobrantes al editar

- **WHEN** Marta edita un gasto Pendiente suyo con el concepto `"  Taxi al aeropuerto  "`
- **THEN** la API responde `200` con el concepto `"Taxi al aeropuerto"`

#### Scenario: Un responsable edita su propio gasto

- **WHEN** Ana, responsable, edita un gasto Pendiente que apuntó ella con un cuerpo válido
- **THEN** la API responde `200` con el gasto editado y ella como autora

#### Scenario: Dos ediciones seguidas, queda la última

- **GIVEN** que Marta tiene un gasto Pendiente con el concepto «Taxi»
- **WHEN** Marta lo edita con el concepto «Taxi al aeropuerto» y, desde otra pestaña que aún muestra «Taxi», lo edita con el concepto «Taxi a la estación»
- **THEN** la API responde `200` las dos veces y el detalle muestra el concepto «Taxi a la estación»

### Requirement: Validación de los datos al editar

Al editar un gasto, el sistema SHALL aplicar las mismas validaciones y responder los mismos errores `400 VALIDATION_ERROR` que al apuntarlo, con un detalle `{ field, code, message }` por campo. «Hoy» MUST ser el día de la edición en la zona horaria de la instalación, no el día en que se apuntó. Si la edición se rechaza, el gasto MUST quedar como estaba.

#### Scenario: Importe de cero al editar

- **WHEN** Marta edita un gasto Pendiente suyo con `amountCents` `0`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "amountCents", code: "AMOUNT_NOT_POSITIVE" }`
- **AND** el detalle del gasto muestra los datos que tenía antes

#### Scenario: Falta un campo al editar

- **WHEN** Marta edita un gasto Pendiente suyo enviando solo `{ "amountCents": 1520 }`
- **THEN** la API responde `400 VALIDATION_ERROR` con un detalle `REQUIRED` para `date`, `category` y `concept`
- **AND** el gasto no cambia

#### Scenario: La antigüedad se cuenta desde el día de la edición

- **GIVEN** que Marta apuntó el 2026-12-01 un gasto Pendiente con la fecha `2026-09-05`, y hoy es 2026-12-09 en la zona horaria de la instalación
- **WHEN** Marta lo edita cambiando solo el importe y manteniendo la fecha `2026-09-05`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "date", code: "DATE_TOO_OLD" }`

#### Scenario: Exactamente 90 días el día de la edición

- **GIVEN** que hoy es 2026-12-09 en la zona horaria de la instalación
- **WHEN** Marta edita un gasto Pendiente suyo con la fecha `2026-09-10`
- **THEN** la API responde `200`

#### Scenario: Fecha posterior al día de la edición

- **GIVEN** que hoy es 2026-12-09 en la zona horaria de la instalación
- **WHEN** Marta edita un gasto Pendiente suyo con la fecha `2026-12-10`
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "date", code: "DATE_IN_FUTURE" }`

#### Scenario: Varios datos no válidos a la vez al editar

- **GIVEN** que hoy es 2026-12-09 en la zona horaria de la instalación
- **WHEN** Marta edita un gasto Pendiente suyo con la fecha `2026-12-10`, `amountCents` `0`, la categoría `"FUEL"` y un concepto de 201 caracteres
- **THEN** la API responde `400 VALIDATION_ERROR` con un detalle para cada uno de los cuatro campos: `DATE_IN_FUTURE`, `AMOUNT_NOT_POSITIVE`, `UNKNOWN_CATEGORY` y `CONCEPT_LENGTH`

### Requirement: Permisos y estado para editar un gasto

Editar un gasto SHALL exigir una sesión válida sin contraseña temporal y ser quien lo apuntó. A un miembro que edita un gasto ajeno MUST responderle `404 NOT_FOUND`, igual que a un gasto que no existe o a un `id` que no es un UUID; a un responsable, `403 NOT_AUTHOR`. Un gasto que no está Pendiente MUST responder `409 INVALID_STATE`. En ningún caso cambia el gasto.

#### Scenario: Sin sesión al editar

- **WHEN** alguien sin sesión envía `PUT /api/v1/expenses/{id}` con un cuerpo válido sobre un gasto que existe
- **THEN** la API responde `401 UNAUTHENTICATED` y el gasto no cambia

#### Scenario: Con contraseña temporal al editar

- **WHEN** una persona con contraseña temporal edita un gasto Pendiente suyo con un cuerpo válido
- **THEN** la API responde `403 PASSWORD_CHANGE_REQUIRED` y el gasto no cambia

#### Scenario: Un miembro edita un gasto ajeno

- **GIVEN** que Luis apuntó un gasto Pendiente
- **WHEN** Marta, miembro, lo edita con un cuerpo válido
- **THEN** la API responde `404 NOT_FOUND`, con el mismo cuerpo que para un gasto que no existe, y el gasto de Luis no cambia

#### Scenario: Un responsable edita un gasto ajeno

- **GIVEN** que Marta apuntó un gasto Pendiente
- **WHEN** Ana, responsable, lo edita con un cuerpo válido
- **THEN** la API responde `403 NOT_AUTHOR` y el gasto de Marta no cambia

#### Scenario: Editar un gasto que no está Pendiente

- **GIVEN** que Marta tiene un gasto Aprobado y otro Rechazado
- **WHEN** Marta edita cada uno con un cuerpo válido
- **THEN** la API responde las dos veces `409 INVALID_STATE` y ninguno de los dos cambia

#### Scenario: Editar un gasto que no existe o con id mal formado

- **WHEN** Marta edita con un cuerpo válido un UUID que no es de ningún gasto, y después `abc`
- **THEN** la API responde las dos veces `404 NOT_FOUND`

### Requirement: Orden de los errores al editar

Cuando una edición falla por varios motivos, la API SHALL responder solo el primero en este orden: sesión (`401`, `403 PASSWORD_CHANGE_REQUIRED`); `id` que no es un UUID (`404`); forma del cuerpo, un campo que falta o no tiene su tipo (`400` `REQUIRED` o `INVALID`); gasto inexistente o ajeno para un miembro (`404`); responsable que no es el autor (`403 NOT_AUTHOR`); gasto que no está Pendiente (`409 INVALID_STATE`); y las demás reglas del gasto (`400`).

#### Scenario: Gasto Aprobado con una fecha de mañana

- **GIVEN** que hoy es 2026-12-09 en la zona horaria de la instalación y Marta tiene un gasto Aprobado
- **WHEN** Marta lo edita con la fecha `2026-12-10` y los demás datos válidos
- **THEN** la API responde `409 INVALID_STATE`

#### Scenario: Gasto Rechazado con un cuerpo vacío

- **GIVEN** que Marta tiene un gasto Rechazado
- **WHEN** Marta lo edita con el cuerpo `{}`
- **THEN** la API responde `400 VALIDATION_ERROR` con un detalle `REQUIRED` para `date`, `amountCents`, `category` y `concept`

#### Scenario: Un responsable con datos que incumplen las reglas sobre un gasto ajeno

- **GIVEN** que Marta apuntó un gasto Pendiente
- **WHEN** Ana, responsable, lo edita con `amountCents` `0` y los demás datos válidos
- **THEN** la API responde `403 NOT_AUTHOR`

#### Scenario: Un miembro con un cuerpo mal formado sobre un gasto ajeno

- **GIVEN** que Luis apuntó un gasto Pendiente
- **WHEN** Marta, miembro, lo edita con `amountCents` `"1250"` (texto) y los demás datos válidos
- **THEN** la API responde `400 VALIDATION_ERROR` con el detalle `{ field: "amountCents", code: "INVALID" }`

### Requirement: Borrar un gasto Pendiente propio

Quien apuntó un gasto Pendiente SHALL poder borrarlo con `DELETE /api/v1/expenses/{id}`, que responde `204` sin cuerpo. El gasto MUST desaparecer por completo, con su historial: no vuelve a aparecer en ninguna lista y su detalle responde `404 NOT_FOUND`.

#### Scenario: Marta borra un gasto Pendiente

- **GIVEN** que Marta, miembro, tiene en el periodo `2026-12` dos gastos Pendientes, «Taxi» y «Parking»
- **WHEN** Marta envía `DELETE /api/v1/expenses/{id}` con el `id` de «Taxi»
- **THEN** la API responde `204` sin cuerpo
- **AND** la lista de Marta del periodo `2026-12`, con y sin el filtro `PENDING`, y la de todos sus Pendientes solo tienen «Parking»
- **AND** el detalle de «Taxi» responde `404 NOT_FOUND`, también a un responsable

#### Scenario: Un responsable borra su propio gasto

- **WHEN** Ana, responsable, borra un gasto Pendiente que apuntó ella
- **THEN** la API responde `204` y el gasto ya no aparece en su lista

#### Scenario: Borrar dos veces el mismo gasto

- **GIVEN** que Marta acaba de borrar un gasto Pendiente suyo
- **WHEN** Marta envía otra vez `DELETE /api/v1/expenses/{id}` con el mismo `id`
- **THEN** la API responde `404 NOT_FOUND`

### Requirement: Permisos y estado para borrar un gasto

Borrar un gasto SHALL exigir una sesión válida sin contraseña temporal y ser quien lo apuntó. A un miembro que borra un gasto ajeno MUST responderle `404 NOT_FOUND`, igual que a un gasto que no existe o a un `id` que no es un UUID; a un responsable, `403 NOT_AUTHOR`. Un gasto que no está Pendiente MUST responder `409 INVALID_STATE`. En ningún caso se borra el gasto.

#### Scenario: Sin sesión al borrar

- **WHEN** alguien sin sesión envía `DELETE /api/v1/expenses/{id}` sobre un gasto que existe
- **THEN** la API responde `401 UNAUTHENTICATED` y el gasto sigue existiendo

#### Scenario: Con contraseña temporal al borrar

- **WHEN** una persona con contraseña temporal borra un gasto Pendiente suyo
- **THEN** la API responde `403 PASSWORD_CHANGE_REQUIRED` y el gasto sigue existiendo

#### Scenario: Un miembro borra un gasto ajeno

- **GIVEN** que Luis apuntó un gasto Pendiente
- **WHEN** Marta, miembro, lo borra
- **THEN** la API responde `404 NOT_FOUND`, con el mismo cuerpo que para un gasto que no existe, y el gasto de Luis sigue existiendo

#### Scenario: Un responsable borra un gasto ajeno

- **GIVEN** que Marta apuntó un gasto Pendiente
- **WHEN** Ana, responsable, lo borra
- **THEN** la API responde `403 NOT_AUTHOR` y el gasto de Marta sigue existiendo

#### Scenario: Borrar un gasto que no está Pendiente

- **GIVEN** que Marta tiene un gasto Aprobado y otro Rechazado
- **WHEN** Marta borra cada uno
- **THEN** la API responde las dos veces `409 INVALID_STATE` y los dos siguen existiendo con su historial

#### Scenario: Borrar un gasto que no existe o con id mal formado

- **WHEN** Marta borra un UUID que no es de ningún gasto, y después `abc`
- **THEN** la API responde las dos veces `404 NOT_FOUND`

### Requirement: Editar y borrar desde el detalle

El detalle de un gasto en la interfaz SHALL ofrecer «Editar» y «Borrar» solo cuando el gasto está Pendiente y lo apuntó la persona de la sesión. MUST poder usarse en un móvil de 360 px y en escritorio.

#### Scenario: Gasto Pendiente propio

- **WHEN** Marta abre el detalle de un gasto Pendiente suyo
- **THEN** la interfaz muestra «Editar» y «Borrar» además de «Volver a la lista»

#### Scenario: Gasto Aprobado o Rechazado

- **WHEN** Marta abre el detalle de un gasto suyo Aprobado, y después el de uno Rechazado
- **THEN** la interfaz no muestra «Editar» ni «Borrar», solo «Volver a la lista»

#### Scenario: Gasto Pendiente de otra persona

- **WHEN** Ana, responsable, ve el detalle de un gasto Pendiente de Marta
- **THEN** la interfaz no muestra «Editar» ni «Borrar»

### Requirement: Formulario para editar un gasto

«Editar» SHALL abrir el formulario del alta con el título «Editar gasto», los datos del gasto y el botón «Guardar cambios». El formulario aplica las mismas comprobaciones y mensajes que al apuntar y envía los cuatro datos en un solo paso. «Cancelar» MUST volver al detalle sin llamar a la API.

#### Scenario: Abrir el formulario de edición

- **WHEN** Marta pulsa «Editar» en el detalle de un gasto Pendiente con fecha `2026-12-05`, `amountCents` `1250`, categoría `MEALS_ALLOWANCE` y concepto «Comida en Zaragoza»
- **THEN** la interfaz muestra el formulario «Editar gasto» con la fecha `2026-12-05`, el importe `12,50`, la categoría «Dietas» y el concepto «Comida en Zaragoza», y el botón «Guardar cambios»

#### Scenario: Guardar los cambios en un solo paso

- **WHEN** Marta cambia el importe a `15,20` y pulsa «Guardar cambios»
- **THEN** la interfaz envía `{ "date": "2026-12-05", "amountCents": 1520, "category": "MEALS_ALLOWANCE", "concept": "Comida en Zaragoza" }` a `PUT /api/v1/expenses/{id}`
- **AND** el botón «Guardar cambios» queda desactivado hasta que llega la respuesta

#### Scenario: Cancelar la edición

- **WHEN** Marta cambia el concepto y pulsa «Cancelar»
- **THEN** la interfaz vuelve al detalle del gasto, con sus datos sin cambiar, sin llamar a `PUT /api/v1/expenses/{id}`

#### Scenario: Datos no válidos en el formulario de edición

- **WHEN** Marta borra el concepto, escribe como importe `12,505` y pulsa «Guardar cambios»
- **THEN** la interfaz muestra «Escribe el concepto.» y «El importe admite como máximo dos decimales.», cada uno junto a su campo, sin llamar a la API

### Requirement: Respuesta de la API al editar en la interfaz

Tras guardar los cambios, si la API responde `200`, la interfaz SHALL volver al detalle del gasto, pedido de nuevo, con el aviso «Cambios guardados.», que nombra el periodo nuevo si ha cambiado. Cada error de validación MUST explicarse junto a su campo sin perder lo escrito. Si el gasto ya no está Pendiente o ya no existe, MUST volver al detalle y explicarlo.

#### Scenario: Cambios guardados en el mismo periodo

- **WHEN** la API responde `200` a la edición de un gasto cuyo periodo era y sigue siendo `2026-12`
- **THEN** la interfaz muestra el detalle del gasto, pedido de nuevo a la API, con el aviso «Cambios guardados.»
- **AND** «Volver a la lista» lleva a «Mis gastos» con el mes y el filtro desde los que se abrió el detalle

#### Scenario: Cambios guardados con otro periodo

- **WHEN** la API responde `200` a la edición de un gasto cuyo periodo era `2026-12` y ahora es `2026-11`
- **THEN** la interfaz muestra el detalle con el aviso «Cambios guardados. Ahora cuenta en el periodo noviembre de 2026.»

#### Scenario: Fecha rechazada por la API al editar

- **WHEN** la API responde `400 VALIDATION_ERROR` con el detalle de `date` `DATE_TOO_OLD`
- **THEN** la interfaz sigue en el formulario con lo escrito y muestra junto a la fecha «La fecha no puede tener más de 90 días.»

#### Scenario: El gasto ya no está Pendiente al guardar

- **WHEN** la API responde `409 INVALID_STATE` a la edición
- **THEN** la interfaz vuelve al detalle del gasto, pedido de nuevo a la API, con el aviso «Este gasto ya no está Pendiente: no se puede editar.»

#### Scenario: El gasto ya no existe al guardar

- **WHEN** la API responde `404 NOT_FOUND` a la edición
- **THEN** la interfaz vuelve al detalle, que muestra «Este gasto no existe o ya no está disponible.» y el botón «Volver a la lista»

#### Scenario: La sesión había caducado al guardar

- **WHEN** la API responde `401 UNAUTHENTICATED` a la edición
- **THEN** la interfaz vuelve a la pantalla de acceso

#### Scenario: Servicio no disponible al guardar los cambios

- **WHEN** la API responde con un error `5xx` o no responde a la edición
- **THEN** la interfaz sigue en el formulario con lo escrito y muestra «No se han podido guardar los cambios. Inténtalo de nuevo.»

### Requirement: Borrar un gasto desde el detalle

«Borrar» SHALL pedir confirmación en el propio detalle con «¿Borrar este gasto? No se puede deshacer.», «Sí, borrar» y «No, conservarlo». Solo «Sí, borrar» llama a la API. Si responde `204`, la interfaz MUST volver a «Mis gastos» con el mismo mes y filtro, pedir la lista de nuevo y mostrar un aviso con el importe y la categoría del gasto borrado.

#### Scenario: Pedir confirmación

- **WHEN** Marta pulsa «Borrar» en el detalle de un gasto Pendiente suyo
- **THEN** la interfaz muestra «¿Borrar este gasto? No se puede deshacer.» con «Sí, borrar» y «No, conservarlo», sin llamar a la API

#### Scenario: Conservar el gasto

- **WHEN** Marta pulsa «No, conservarlo»
- **THEN** la interfaz deja de mostrar la confirmación y sigue en el detalle sin llamar a `DELETE /api/v1/expenses/{id}`

#### Scenario: Confirmar el borrado

- **GIVEN** que Marta abrió el detalle desde «Mis gastos» en noviembre de 2026 con el filtro «Pendientes», de un gasto con `amountCents` `1250` y categoría `MEALS_ALLOWANCE`
- **WHEN** pulsa «Borrar» y después «Sí, borrar», y la API responde `204`
- **THEN** la interfaz envía `DELETE /api/v1/expenses/{id}` una sola vez, con «Sí, borrar» desactivado hasta la respuesta
- **AND** muestra «Mis gastos» en noviembre de 2026 con el filtro «Pendientes», la lista pedida de nuevo a la API y el aviso «Gasto borrado: 12,50 € en Dietas.»

### Requirement: Errores al borrar en la interfaz

Si al borrar la API responde `409 INVALID_STATE`, la interfaz SHALL volver a pedir el detalle y explicar que el gasto ya no está Pendiente; si responde `404`, MUST decir que el gasto no está disponible; si responde `401`, volver a la pantalla de acceso; y con un error `5xx` o sin respuesta, seguir en el detalle y explicarlo.

#### Scenario: El gasto ya no está Pendiente al borrar

- **WHEN** Marta confirma el borrado y la API responde `409 INVALID_STATE`
- **THEN** la interfaz muestra el detalle del gasto, pedido de nuevo a la API, con el aviso «Este gasto ya no está Pendiente: no se puede borrar.»

#### Scenario: El gasto ya no existe al borrar

- **WHEN** Marta confirma el borrado y la API responde `404 NOT_FOUND`
- **THEN** la interfaz muestra «Este gasto no existe o ya no está disponible.» y el botón «Volver a la lista»

#### Scenario: La sesión había caducado al borrar

- **WHEN** Marta confirma el borrado y la API responde `401 UNAUTHENTICATED`
- **THEN** la interfaz vuelve a la pantalla de acceso

#### Scenario: Servicio no disponible al borrar

- **WHEN** Marta confirma el borrado y la API responde con un error `5xx` o no responde
- **THEN** la interfaz sigue en el detalle del gasto y muestra «No se ha podido borrar el gasto. Inténtalo de nuevo.»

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

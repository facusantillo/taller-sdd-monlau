# Spec Delta

## ADDED Requirements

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

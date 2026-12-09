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

La pantalla de inicio SHALL ofrecer el botón «Apuntar gasto», que abre un formulario con fecha, importe en euros, categoría (con su etiqueta en español) y concepto. El formulario propone la fecha de hoy del navegador, se envía en un solo paso con «Apuntar gasto» y ofrece «Cancelar». MUST poder usarse en un móvil de 360 px y en escritorio.

#### Scenario: Abrir el formulario

- **GIVEN** que el reloj del navegador marca el 9 de diciembre de 2026 en su hora local
- **WHEN** la persona pulsa «Apuntar gasto» en la pantalla de inicio
- **THEN** la interfaz muestra el formulario con la fecha `2026-12-09`, el importe y el concepto vacíos, y la categoría sin elegir
- **AND** la categoría ofrece «Dietas», «Desplazamientos», «Material de oficina», «Comidas con clientes» y «Otros»

#### Scenario: Apuntar en un solo paso

- **WHEN** la persona escribe el importe `12,50`, elige «Dietas», escribe el concepto «Comida en Zaragoza» y pulsa «Apuntar gasto»
- **THEN** la interfaz envía `{ "date": "2026-12-09", "amountCents": 1250, "category": "MEALS_ALLOWANCE", "concept": "Comida en Zaragoza" }` a `POST /api/v1/expenses`
- **AND** el botón «Apuntar gasto» queda desactivado hasta que llega la respuesta

#### Scenario: Cancelar

- **WHEN** la persona pulsa «Cancelar» en el formulario
- **THEN** la interfaz vuelve a la pantalla de inicio sin llamar a la API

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

Tras enviar el formulario, la interfaz SHALL volver a la pantalla de inicio con un aviso del gasto apuntado si la API responde `201`, y SHALL explicar en español, junto a su campo y sin perder lo escrito, cada error de validación que devuelva la API.

#### Scenario: Aviso del gasto apuntado

- **WHEN** la API responde `201` con un gasto de `amountCents` `1250`, categoría `MEALS_ALLOWANCE`, fecha `2026-12-05` y `period` `2026-12`
- **THEN** la interfaz vuelve a la pantalla de inicio con el aviso «Gasto apuntado: 12,50 € en Dietas, periodo diciembre de 2026.»

#### Scenario: Periodo distinto del mes de la fecha

- **WHEN** la API responde `201` con un gasto de `amountCents` `1250`, categoría `MEALS_ALLOWANCE`, fecha `2026-11-20` y `period` `2026-12`
- **THEN** la interfaz vuelve a la pantalla de inicio con el aviso «Gasto apuntado: 12,50 € en Dietas, periodo diciembre de 2026 (su fecha es de noviembre de 2026).»

#### Scenario: Fecha rechazada por la API

- **WHEN** la API responde `400 VALIDATION_ERROR` con el detalle de `date` `DATE_IN_FUTURE`, `DATE_TOO_OLD` o `INVALID`
- **THEN** la interfaz sigue en el formulario con lo escrito y muestra junto a la fecha «La fecha no puede ser posterior a hoy.», «La fecha no puede tener más de 90 días.» o «La fecha no es válida.» respectivamente

#### Scenario: La sesión había caducado

- **WHEN** la persona envía el formulario y la API responde `401 UNAUTHENTICATED`
- **THEN** la interfaz vuelve a la pantalla de acceso

#### Scenario: Servicio no disponible al guardar

- **WHEN** la persona envía el formulario y la API responde con un error `5xx` o no responde
- **THEN** la interfaz sigue en el formulario con lo escrito y muestra «No se ha podido guardar el gasto. Inténtalo de nuevo.»

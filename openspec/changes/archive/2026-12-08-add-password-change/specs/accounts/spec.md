# Spec Delta

## ADDED Requirements

### Requirement: Cambio de la propia contraseña

El sistema SHALL ofrecer `PUT /api/v1/me/password` con `{ currentPassword, newPassword }` a cualquier persona con sesión, también con contraseña temporal. Si `currentPassword` es su contraseña y `newPassword` cumple la política, responde `204`: la nueva sustituye a la anterior, la cuenta deja de tener contraseña temporal y la sesión desde la que se cambia sigue siendo válida.

#### Scenario: Cambio voluntario

- **GIVEN** una persona con sesión, sin contraseña temporal y con la contraseña `Actual-Segura-2026`
- **WHEN** llama a `PUT /api/v1/me/password` con `Actual-Segura-2026` en `currentPassword` y `Nueva-Segura-2026` en `newPassword`
- **THEN** el sistema responde `204`
- **AND** después puede iniciar sesión con `Nueva-Segura-2026`
- **AND** un inicio de sesión con `Actual-Segura-2026` responde `401 INVALID_CREDENTIALS`

#### Scenario: Cambio de la contraseña temporal

- **GIVEN** un responsable recién instalado, con contraseña temporal, que acaba de iniciar sesión
- **WHEN** cambia su contraseña indicando la temporal como actual y una nueva válida
- **THEN** el sistema responde `204`
- **AND** `GET /api/v1/me` con la misma sesión responde `200` con `mustChangePassword` `false`

#### Scenario: Contraseña actual incorrecta

- **GIVEN** una persona con sesión y la contraseña `Actual-Segura-2026`
- **WHEN** llama a `PUT /api/v1/me/password` con `currentPassword` `Otra-Distinta-2026` y una nueva válida
- **THEN** el sistema responde `403` con el código `INVALID_CURRENT_PASSWORD`
- **AND** su contraseña sigue siendo `Actual-Segura-2026` y no se cierra ninguna de sus sesiones

#### Scenario: Sin sesión

- **WHEN** alguien llama a `PUT /api/v1/me/password` sin cookie de sesión
- **THEN** el sistema responde `401 UNAUTHENTICATED` y no cambia ninguna contraseña

### Requirement: Política de la nueva contraseña

La nueva contraseña SHALL tener al menos 12 caracteres, sin reglas de composición (D-40), y MUST ser distinta de la contraseña actual. Si no cumple, o si falta algún campo, el sistema responde `400 VALIDATION_ERROR` con un detalle por campo, sin cambiar nada; los códigos del detalle de `newPassword` son `TOO_SHORT` y `SAME_AS_CURRENT`. Un error de validación no cuenta como intento fallido.

#### Scenario: Nueva demasiado corta

- **WHEN** una persona con sesión cambia su contraseña con la actual correcta y la nueva `Corta-12345` (11 caracteres)
- **THEN** el sistema responde `400 VALIDATION_ERROR` con un detalle para `newPassword` con el código `TOO_SHORT`
- **AND** su contraseña no cambia

#### Scenario: Sin reglas de composición

- **WHEN** una persona con sesión cambia su contraseña con la actual correcta y la nueva `solominusculas` (14 letras minúsculas, sin números ni símbolos)
- **THEN** el sistema responde `204`

#### Scenario: Nueva igual a la actual

- **GIVEN** un responsable con la contraseña temporal `Temporal-Uno-2026`
- **WHEN** cambia su contraseña con `currentPassword` y `newPassword` iguales a `Temporal-Uno-2026`
- **THEN** el sistema responde `400 VALIDATION_ERROR` con un detalle para `newPassword` con el código `SAME_AS_CURRENT`
- **AND** su contraseña sigue siendo temporal

#### Scenario: Campos que faltan

- **WHEN** una persona con sesión llama a `PUT /api/v1/me/password` con el cuerpo `{}`
- **THEN** el sistema responde `400 VALIDATION_ERROR` con un detalle con el código `REQUIRED` para `currentPassword` y otro para `newPassword`

### Requirement: Cambiar la contraseña cierra las demás sesiones

Al cambiar su contraseña, el sistema SHALL invalidar todas las demás sesiones de esa persona en el mismo momento. La sesión desde la que se cambia sigue siendo válida, y las sesiones de otras personas no se ven afectadas.

#### Scenario: La sesión de otro dispositivo deja de valer

- **GIVEN** una persona con dos sesiones válidas, una en el móvil y otra en el ordenador
- **WHEN** cambia su contraseña desde el ordenador
- **THEN** `GET /api/v1/me` con la sesión del móvil responde `401 UNAUTHENTICATED`
- **AND** `GET /api/v1/me` con la sesión del ordenador responde `200`

#### Scenario: Las sesiones de otras personas siguen abiertas

- **GIVEN** dos responsables, cada uno con una sesión válida
- **WHEN** el primero cambia su contraseña
- **THEN** la sesión del segundo sigue respondiendo `200` en `GET /api/v1/me`

### Requirement: Límite de intentos fallidos al cambiar la contraseña

Cuando una cuenta acumula 5 cambios de contraseña con la contraseña actual incorrecta en 15 minutos, el sistema SHALL rechazar durante los 15 minutos siguientes todo cambio de contraseña de esa cuenta con `429 TOO_MANY_ATTEMPTS` y la cabecera `Retry-After` en segundos, aunque la actual sea correcta. Un cambio correcto pone a cero sus fallos. El bloqueo MUST NOT impedir el inicio de sesión ni cerrar sesiones.

#### Scenario: Sexto intento tras cinco fallos

- **GIVEN** que una persona ha indicado 5 veces una contraseña actual incorrecta en los últimos 15 minutos
- **WHEN** cambia su contraseña con la actual correcta y una nueva válida
- **THEN** el sistema responde `429` con el código `TOO_MANY_ATTEMPTS` y una cabecera `Retry-After` de como mucho 900 segundos
- **AND** su contraseña no cambia

#### Scenario: Cuatro fallos no bloquean

- **GIVEN** que una persona ha indicado 4 veces una contraseña actual incorrecta en los últimos 15 minutos
- **WHEN** cambia su contraseña con la actual correcta y una nueva válida
- **THEN** el sistema responde `204`

#### Scenario: El bloqueo termina

- **GIVEN** que el cambio de contraseña de una persona quedó bloqueado tras su quinto fallo
- **WHEN** pasan 15 minutos desde ese fallo y cambia su contraseña con la actual correcta
- **THEN** el sistema responde `204`

#### Scenario: El bloqueo no afecta al inicio de sesión

- **GIVEN** que el cambio de contraseña de una persona está bloqueado
- **WHEN** inicia sesión con su correo y su contraseña correcta, y usa su sesión abierta en `GET /api/v1/me`
- **THEN** el inicio de sesión responde `200` y `GET /api/v1/me` responde `200`

### Requirement: Contraseña temporal obligatoria

Con contraseña temporal, toda operación de `/api/v1` que exige sesión SHALL responder `403 PASSWORD_CHANGE_REQUIRED` con el formato de error común, salvo `GET /api/v1/me`, `PUT /api/v1/me/password` y `DELETE /api/v1/session`. Sin sesión válida, la respuesta sigue siendo `401 UNAUTHENTICATED`.

#### Scenario: Otra operación con contraseña temporal

- **GIVEN** un responsable con contraseña temporal y una sesión válida
- **WHEN** llama a cualquier operación de `/api/v1` que exige sesión y no es una de las tres permitidas
- **THEN** el sistema responde `403` con el código `PASSWORD_CHANGE_REQUIRED`
- **AND** la operación no se ejecuta

#### Scenario: Las tres operaciones permitidas

- **GIVEN** un responsable con contraseña temporal y una sesión válida
- **WHEN** llama a `GET /api/v1/me`, a `PUT /api/v1/me/password` y a `DELETE /api/v1/session`
- **THEN** ninguna de las tres responde `403 PASSWORD_CHANGE_REQUIRED`

#### Scenario: Después del cambio ya no se bloquea

- **GIVEN** un responsable que acaba de cambiar su contraseña temporal
- **WHEN** llama, con la misma sesión, a una operación que exige sesión y no es una de las tres permitidas
- **THEN** el sistema no responde `403 PASSWORD_CHANGE_REQUIRED`

#### Scenario: Sin sesión manda el 401

- **WHEN** alguien sin sesión llama a una operación que exige sesión y no es una de las tres permitidas
- **THEN** el sistema responde `401 UNAUTHENTICATED`, no `403 PASSWORD_CHANGE_REQUIRED`

### Requirement: Pantalla de cambio de contraseña

La interfaz SHALL ofrecer una pantalla con los campos «Contraseña actual», «Nueva contraseña» y «Repite la nueva contraseña» y el botón «Cambiar contraseña». Antes de enviar comprueba que los campos están escritos, que la nueva tiene al menos 12 caracteres, que es distinta de la actual y que las dos nuevas coinciden, y explica cada error de la API en español. MUST poder usarse en un móvil de 360 px y en escritorio sin desplazamiento horizontal.

#### Scenario: Cambio correcto

- **WHEN** la persona rellena los tres campos correctamente, pulsa «Cambiar contraseña» y la API responde `204`
- **THEN** la interfaz muestra la pantalla de inicio con el mensaje «Tu contraseña se ha cambiado.»

#### Scenario: Campos vacíos en la pantalla de cambio

- **WHEN** la persona pulsa «Cambiar contraseña» sin escribir nada
- **THEN** la interfaz muestra «Escribe tu contraseña actual.», «Escribe la nueva contraseña.» y «Repite la nueva contraseña.», cada uno en su campo
- **AND** no llama a la API

#### Scenario: Nueva contraseña no válida antes de enviar

- **WHEN** la persona pulsa «Cambiar contraseña» con una nueva de 11 caracteres, con una nueva igual a la actual o con las dos nuevas distintas
- **THEN** la interfaz indica, respectivamente, «La nueva contraseña necesita al menos 12 caracteres.» y «La nueva contraseña debe ser distinta de la actual.» en «Nueva contraseña», o «Las contraseñas no coinciden.» en «Repite la nueva contraseña»
- **AND** no llama a la API

#### Scenario: Contraseña actual incorrecta en la pantalla

- **WHEN** la persona pulsa «Cambiar contraseña» y la API responde `403 INVALID_CURRENT_PASSWORD`
- **THEN** la interfaz muestra en el campo «Contraseña actual» el mensaje «La contraseña actual no es correcta.» y sigue en la pantalla

#### Scenario: Demasiados intentos en la pantalla

- **WHEN** la persona pulsa «Cambiar contraseña» y la API responde `429 TOO_MANY_ATTEMPTS` con `Retry-After: 600`
- **THEN** la interfaz muestra «Demasiados intentos fallidos. Vuelve a intentarlo dentro de 10 minutos.»

#### Scenario: La sesión había caducado

- **WHEN** la persona pulsa «Cambiar contraseña» y la API responde `401 UNAUTHENTICATED`
- **THEN** la interfaz vuelve a la pantalla de acceso

#### Scenario: Móvil y escritorio en la pantalla de cambio

- **WHEN** alguien abre la pantalla de cambio de contraseña en un navegador de 360 px de ancho y en uno de escritorio
- **THEN** en los dos se ven completos los tres campos y los botones, y la página no tiene desplazamiento horizontal

### Requirement: Cambio obligatorio y voluntario en la interfaz

Con contraseña temporal, la interfaz SHALL mostrar la pantalla de cambio de contraseña en lugar de la de inicio, sin opción de saltarla: solo se puede cambiar la contraseña o pulsar «Cerrar sesión». Sin contraseña temporal, la pantalla de inicio SHALL ofrecer «Cambiar contraseña», que abre la misma pantalla con un botón «Cancelar» para volver al inicio sin cambiar nada.

#### Scenario: Cambio obligatorio al volver con la sesión abierta

- **GIVEN** una persona con contraseña temporal y una sesión abierta
- **WHEN** abre la aplicación y `GET /api/v1/me` responde `200` con `mustChangePassword` `true`
- **THEN** la interfaz muestra la pantalla de cambio de contraseña con «Tu contraseña es temporal. Para seguir, elige una nueva de al menos 12 caracteres.»
- **AND** no muestra el botón «Cancelar», pero sí «Cerrar sesión»

#### Scenario: Cerrar sesión desde el cambio obligatorio

- **WHEN** la persona pulsa «Cerrar sesión» en la pantalla de cambio obligatorio y la API responde `204`
- **THEN** la interfaz vuelve a la pantalla de acceso

#### Scenario: Cambio voluntario desde el inicio

- **GIVEN** que la pantalla de inicio se muestra para una persona sin contraseña temporal
- **WHEN** pulsa «Cambiar contraseña»
- **THEN** la interfaz muestra la pantalla de cambio de contraseña con el botón «Cancelar»

#### Scenario: Cancelar el cambio voluntario

- **WHEN** la persona pulsa «Cancelar» en la pantalla de cambio voluntario
- **THEN** la interfaz vuelve a la pantalla de inicio sin llamar a la API

## MODIFIED Requirements

### Requirement: Pantalla de acceso

Sin sesión, la interfaz SHALL mostrar la pantalla de acceso con los campos «Correo» y «Contraseña» y el botón «Entrar». Comprueba los campos antes de enviar y, con la respuesta de la API, pasa a la pantalla de inicio (o a la de cambio de contraseña, si la contraseña es temporal) o explica el error en español. MUST poder usarse en un móvil de 360 px de ancho y en escritorio sin desplazamiento horizontal.

#### Scenario: Entrar con credenciales correctas

- **GIVEN** que la persona no tiene sesión, su contraseña no es temporal y el servicio está disponible
- **WHEN** abre la aplicación, escribe su correo y su contraseña y pulsa «Entrar», y la API responde `200`
- **THEN** la interfaz muestra la pantalla de inicio con su nombre

#### Scenario: Entrar con contraseña temporal

- **GIVEN** que la persona no tiene sesión y su contraseña es temporal
- **WHEN** escribe su correo y su contraseña temporal y pulsa «Entrar», y la API responde `200` con `mustChangePassword` `true`
- **THEN** la interfaz muestra la pantalla de cambio de contraseña obligatorio, no la de inicio

#### Scenario: Campos vacíos

- **WHEN** la persona pulsa «Entrar» sin escribir el correo ni la contraseña
- **THEN** la interfaz indica en cada campo que hay que rellenarlo y no llama a la API

#### Scenario: Credenciales incorrectas

- **WHEN** la persona pulsa «Entrar» y la API responde `401 INVALID_CREDENTIALS`
- **THEN** la interfaz muestra «El correo o la contraseña no son correctos.» y sigue en la pantalla de acceso

#### Scenario: Demasiados intentos

- **WHEN** la persona pulsa «Entrar» y la API responde `429 TOO_MANY_ATTEMPTS` con `Retry-After: 600`
- **THEN** la interfaz muestra «Demasiados intentos fallidos. Vuelve a intentarlo dentro de 10 minutos.»

#### Scenario: Móvil y escritorio

- **WHEN** alguien abre la pantalla de acceso en un navegador de 360 px de ancho y en uno de escritorio
- **THEN** en los dos se ven completos los campos y el botón, y la página no tiene desplazamiento horizontal

### Requirement: Pantalla de inicio y salida

Con sesión y sin contraseña temporal, la interfaz SHALL mostrar la pantalla de inicio con el nombre de la persona, su rol («Responsable» o «Miembro») y los botones «Cambiar contraseña» y «Cerrar sesión». Al abrir la aplicación con una sesión válida y sin contraseña temporal, va directamente a esta pantalla. MUST poder usarse en un móvil de 360 px y en escritorio.

#### Scenario: Volver con la sesión abierta

- **GIVEN** que la persona inició sesión hace unos días, no la cerró y su contraseña no es temporal
- **WHEN** vuelve a abrir la aplicación y `GET /api/v1/me` responde `200` con `mustChangePassword` `false`
- **THEN** la interfaz muestra la pantalla de inicio con su nombre y su rol, sin pedir la contraseña

#### Scenario: Aviso de contraseña temporal

- **WHEN** la persona con sesión tiene `mustChangePassword` `true`
- **THEN** la interfaz no muestra la pantalla de inicio, sino la de cambio de contraseña obligatorio con su aviso de contraseña temporal

#### Scenario: Botón para cambiar la contraseña

- **WHEN** la pantalla de inicio se muestra para una persona sin contraseña temporal
- **THEN** la pantalla muestra el botón «Cambiar contraseña» y no muestra ningún aviso de contraseña temporal

#### Scenario: Cerrar sesión

- **WHEN** la persona pulsa «Cerrar sesión» y la API responde `204`
- **THEN** la interfaz vuelve a la pantalla de acceso

#### Scenario: La sesión ya había caducado

- **WHEN** la persona pulsa «Cerrar sesión» y la API responde `401 UNAUTHENTICATED`
- **THEN** la interfaz vuelve igualmente a la pantalla de acceso

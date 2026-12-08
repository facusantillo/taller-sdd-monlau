# accounts Specification

## Purpose

El acceso a la aplicación y las cuentas del equipo: la instalación que crea los dos primeros responsables, el inicio y el cierre de sesión, la sesión en el servidor, el límite de intentos fallidos, el guardado de las contraseñas y las pantallas de acceso.

## Requirements

### Requirement: Instalación inicial con dos responsables

El sistema SHALL ofrecer un comando de instalación (`npm run setup`) que, en una sola operación, crea dos cuentas con rol de responsable, activas y con contraseña temporal, y fija el mes de inicio de la instalación. Los nombres, correos y contraseñas temporales de los dos responsables, y el mes de inicio opcional, se leen de variables de entorno. Si una parte falla, no se crea nada.

#### Scenario: Instalación con los valores por defecto

- **GIVEN** que no existe ninguna cuenta, la zona horaria de la instalación es `Europe/Madrid` y hoy es 2026-12-08 en esa zona
- **WHEN** quien instala ejecuta el comando con los nombres, correos y contraseñas temporales de los dos responsables y sin mes de inicio
- **THEN** existen exactamente dos cuentas, las dos con rol de responsable, activas y con contraseña temporal
- **AND** el mes de inicio de la instalación es `2026-12`
- **AND** el comando termina con código de salida 0 y su salida nombra a los dos responsables y el mes de inicio

#### Scenario: Correo guardado sin distinguir mayúsculas

- **WHEN** quien instala ejecuta el comando con el correo `Ana.Lopez@Ejemplo.es` para el primer responsable
- **THEN** ese responsable puede iniciar sesión después con `ana.lopez@ejemplo.es`

#### Scenario: Los dos correos coinciden

- **WHEN** quien instala ejecuta el comando con `ana@ejemplo.es` y `ANA@ejemplo.es` como correos de los dos responsables
- **THEN** el comando termina con un código de salida distinto de cero, con un mensaje en español que dice que los correos deben ser distintos
- **AND** no se crea ninguna cuenta ni se fija el mes de inicio

### Requirement: Mes de inicio de la instalación

El mes de inicio SHALL ser, si no se indica, el mes en curso en la zona horaria de la instalación. Si se indica, MUST tener la forma `AAAA-MM` y ser el mes en curso o el anterior; cualquier otro valor se rechaza sin crear nada.

#### Scenario: Mes anterior indicado

- **GIVEN** que hoy es 2026-12-08 en la zona horaria de la instalación
- **WHEN** quien instala ejecuta el comando con el mes de inicio `2026-11`
- **THEN** la instalación se completa y el mes de inicio es `2026-11`

#### Scenario: Cambio de mes según la zona horaria

- **GIVEN** que la zona horaria de la instalación es `Europe/Madrid` y el instante actual es 2026-11-30T23:30:00Z (1 de diciembre a las 00:30 en Madrid)
- **WHEN** quien instala ejecuta el comando sin mes de inicio
- **THEN** el mes de inicio es `2026-12`

#### Scenario: Mes no admitido

- **GIVEN** que hoy es 2026-12-08 en la zona horaria de la instalación
- **WHEN** quien instala ejecuta el comando con el mes de inicio `2026-10`, con `2027-01` o con `diciembre`
- **THEN** el comando termina con un código de salida distinto de cero y un mensaje en español que dice qué meses se admiten
- **AND** no se crea ninguna cuenta

### Requirement: La instalación solo funciona sin cuentas

El comando de instalación MUST NOT cambiar nada si ya existe alguna cuenta: termina con un código de salida distinto de cero y un mensaje en español que dice que la instalación ya está hecha. Dos ejecuciones simultáneas MUST dejar como mucho una instalación.

#### Scenario: Ya hay cuentas

- **GIVEN** que la instalación ya se hizo y existen sus dos responsables
- **WHEN** alguien vuelve a ejecutar el comando con otros nombres, correos y contraseñas
- **THEN** el comando termina con un código de salida distinto de cero y un mensaje que dice que la instalación ya está hecha
- **AND** siguen existiendo solo las dos cuentas originales, con sus contraseñas, y el mes de inicio no cambia

#### Scenario: Dos instalaciones a la vez

- **GIVEN** que no existe ninguna cuenta
- **WHEN** se ejecutan dos instalaciones al mismo tiempo con datos distintos
- **THEN** una se completa y la otra termina con el mensaje de que la instalación ya está hecha
- **AND** existen exactamente dos cuentas, las de la instalación que se completó

### Requirement: Datos de la instalación validados sin revelar contraseñas

El comando de instalación SHALL validar todos sus datos antes de crear nada: nombres de 1 a 100 caracteres, correos con formato válido y contraseñas temporales de al menos 12 caracteres (D-40). Si alguno falla, termina con un código de salida distinto de cero y un mensaje en español que nombra cada variable que falla. Ni ese mensaje ni ninguna otra salida del comando MUST incluir una contraseña.

#### Scenario: Falta una variable

- **WHEN** quien instala ejecuta el comando sin el correo del segundo responsable
- **THEN** el comando termina con un código de salida distinto de cero, el mensaje nombra la variable del correo del segundo responsable y no se crea ninguna cuenta

#### Scenario: Contraseña temporal demasiado corta

- **WHEN** quien instala ejecuta el comando con la contraseña temporal `corta-123` (9 caracteres) para el primer responsable
- **THEN** el comando termina con un código de salida distinto de cero, el mensaje nombra la variable de esa contraseña y dice que necesita al menos 12 caracteres
- **AND** el mensaje no contiene `corta-123`

#### Scenario: La salida nunca muestra las contraseñas

- **WHEN** la instalación se completa con las contraseñas temporales `Temporal-Uno-2026` y `Temporal-Dos-2026`
- **THEN** ni la salida estándar ni la de errores del comando contienen ninguna de las dos contraseñas

### Requirement: Inicio de sesión con correo y contraseña

El sistema SHALL ofrecer `POST /api/v1/session`, sin sesión, con `{ email, password }`. Con las credenciales de una cuenta activa responde `200` con el perfil (`id`, `name`, `email`, `role`, `mustChangePassword`) y fija la cookie de sesión. El correo se compara sin distinguir mayúsculas ni espacios al principio o al final.

#### Scenario: Credenciales correctas

- **GIVEN** una cuenta activa de responsable con el correo `ana@ejemplo.es`
- **WHEN** alguien llama a `POST /api/v1/session` con `{ "email": "ana@ejemplo.es", "password": <su contraseña> }`
- **THEN** el sistema responde `200` con `id`, `name`, `email`, `role` y `mustChangePassword`
- **AND** la respuesta no contiene la contraseña ni su hash
- **AND** la respuesta fija la cookie de sesión

#### Scenario: Correo con otras mayúsculas

- **GIVEN** una cuenta activa con el correo `ana@ejemplo.es`
- **WHEN** alguien inicia sesión con `" Ana@Ejemplo.ES "` y la contraseña correcta
- **THEN** el sistema responde `200` con el perfil de esa cuenta

#### Scenario: Cuerpo incompleto

- **WHEN** alguien llama a `POST /api/v1/session` con `{ "email": "ana@ejemplo.es" }`
- **THEN** el sistema responde `400 VALIDATION_ERROR` con un detalle para el campo `password`
- **AND** no fija ninguna cookie

### Requirement: Credenciales rechazadas sin revelar qué falla

Una contraseña incorrecta, un correo que no corresponde a ninguna cuenta y una cuenta desactivada SHALL recibir la misma respuesta: `401 INVALID_CREDENTIALS`, con el mismo mensaje y sin fijar ninguna cookie.

#### Scenario: Contraseña incorrecta

- **GIVEN** una cuenta activa con el correo `ana@ejemplo.es`
- **WHEN** alguien inicia sesión con ese correo y una contraseña incorrecta
- **THEN** el sistema responde `401` con el código `INVALID_CREDENTIALS` y no fija ninguna cookie

#### Scenario: Correo desconocido

- **WHEN** alguien inicia sesión con `nadie@ejemplo.es`, que no corresponde a ninguna cuenta
- **THEN** el sistema responde `401 INVALID_CREDENTIALS` con el mismo cuerpo que con una contraseña incorrecta

#### Scenario: Cuenta desactivada

- **GIVEN** una cuenta desactivada con el correo `luis@ejemplo.es`
- **WHEN** alguien inicia sesión con ese correo y su contraseña correcta
- **THEN** el sistema responde `401 INVALID_CREDENTIALS` con el mismo cuerpo que con una contraseña incorrecta y no fija ninguna cookie

### Requirement: Cookie de sesión protegida

La cookie de sesión SHALL salir con los atributos `HttpOnly`, `Secure`, `SameSite=Lax` y `Path=/`, y durar 30 días. Su valor es un identificador aleatorio que no contiene datos de la persona. El sistema MUST guardar solo un hash de ese identificador, nunca el identificador.

#### Scenario: Atributos de la cookie

- **WHEN** alguien inicia sesión con credenciales correctas
- **THEN** la cabecera `Set-Cookie` de la respuesta incluye `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` y una duración de 30 días

#### Scenario: El identificador no se guarda en claro

- **WHEN** alguien inicia sesión con credenciales correctas
- **THEN** el valor de la cookie no aparece en ninguna fila guardada de sesiones
- **AND** el valor de la cookie no contiene el correo ni el identificador de la cuenta

### Requirement: Operaciones que exigen sesión

Toda ruta de `/api/v1` salvo `GET /api/v1/health` y `POST /api/v1/session` SHALL exigir una sesión válida. Sin cookie, con una cookie que no corresponde a ninguna sesión o con una sesión caducada, responde `401 UNAUTHENTICATED` con el formato de error común.

#### Scenario: Sin cookie

- **WHEN** alguien llama a `GET /api/v1/me` sin cookie de sesión
- **THEN** el sistema responde `401` con el código `UNAUTHENTICATED`

#### Scenario: Cookie inventada

- **WHEN** alguien llama a `GET /api/v1/me` con una cookie de sesión cuyo valor no corresponde a ninguna sesión
- **THEN** el sistema responde `401 UNAUTHENTICATED`

### Requirement: Caducidad de la sesión por falta de uso

Una sesión SHALL caducar cuando pasan 30 días sin usarse. Cada petición con una sesión válida cuenta como uso y vuelve a empezar los 30 días, también en la duración de la cookie.

#### Scenario: Sesión usada dentro del plazo

- **GIVEN** una sesión usada por última vez hace 29 días
- **WHEN** su dueña llama a `GET /api/v1/me` con ella
- **THEN** el sistema responde `200` con su perfil
- **AND** la sesión sigue siendo válida durante otros 30 días a partir de ese momento

#### Scenario: Sesión sin usar más de 30 días

- **GIVEN** una sesión usada por última vez hace 30 días y un minuto
- **WHEN** su dueña llama a `GET /api/v1/me` con ella
- **THEN** el sistema responde `401 UNAUTHENTICATED`
- **AND** esa sesión ya no vale aunque se vuelva a usar

### Requirement: Perfil de la persona con sesión

El sistema SHALL ofrecer `GET /api/v1/me`, que responde `200` con el perfil de la persona dueña de la sesión: `id`, `name`, `email`, `role` y `mustChangePassword`. Nunca incluye la contraseña ni su hash.

#### Scenario: Perfil de un responsable recién instalado

- **GIVEN** un responsable creado por la instalación que acaba de iniciar sesión
- **WHEN** llama a `GET /api/v1/me` con su sesión
- **THEN** el sistema responde `200` con su `name`, su `email` en minúsculas, `role` `MANAGER` y `mustChangePassword` `true`

#### Scenario: Sin sesión

- **WHEN** alguien llama a `GET /api/v1/me` sin sesión
- **THEN** el sistema responde `401 UNAUTHENTICATED` y no devuelve ningún dato de ninguna cuenta

### Requirement: Cierre de sesión

El sistema SHALL ofrecer `DELETE /api/v1/session`, que invalida la sesión actual, responde `204` y borra la cookie. Las demás sesiones de la misma persona siguen siendo válidas.

#### Scenario: Cerrar la sesión

- **GIVEN** una persona con una sesión válida
- **WHEN** llama a `DELETE /api/v1/session` con esa sesión
- **THEN** el sistema responde `204` y la cabecera `Set-Cookie` borra la cookie de sesión
- **AND** una llamada posterior a `GET /api/v1/me` con el mismo valor de cookie responde `401 UNAUTHENTICATED`

#### Scenario: Otra sesión de la misma persona sigue abierta

- **GIVEN** una persona con dos sesiones válidas, una en el móvil y otra en el ordenador
- **WHEN** cierra la sesión del móvil
- **THEN** la sesión del ordenador sigue respondiendo `200` en `GET /api/v1/me`

#### Scenario: Cerrar sesión sin sesión

- **WHEN** alguien llama a `DELETE /api/v1/session` sin cookie de sesión
- **THEN** el sistema responde `401 UNAUTHENTICATED`

### Requirement: Límite de intentos fallidos por correo

Cuando un mismo correo acumula 5 inicios de sesión fallidos en 15 minutos, el sistema SHALL rechazar durante los 15 minutos siguientes todo inicio de sesión con ese correo con `429 TOO_MANY_ATTEMPTS` y la cabecera `Retry-After` en segundos, aunque la contraseña sea correcta. Cuenta igual si el correo corresponde a una cuenta o no. Un inicio de sesión correcto pone a cero los fallos de ese correo.

#### Scenario: Sexto intento tras cinco fallos

- **GIVEN** que el correo `ana@ejemplo.es` ha fallado 5 veces en los últimos 15 minutos
- **WHEN** alguien inicia sesión con ese correo y la contraseña correcta
- **THEN** el sistema responde `429` con el código `TOO_MANY_ATTEMPTS` y una cabecera `Retry-After` de como mucho 900 segundos
- **AND** no fija ninguna cookie

#### Scenario: Cuatro fallos no bloquean

- **GIVEN** que el correo `ana@ejemplo.es` ha fallado 4 veces en los últimos 15 minutos
- **WHEN** alguien inicia sesión con ese correo y la contraseña correcta
- **THEN** el sistema responde `200`
- **AND** los fallos de ese correo vuelven a cero

#### Scenario: El bloqueo termina

- **GIVEN** que el correo `ana@ejemplo.es` quedó bloqueado tras su quinto fallo
- **WHEN** pasan 15 minutos desde ese fallo y alguien inicia sesión con ese correo y la contraseña correcta
- **THEN** el sistema responde `200`

#### Scenario: Un correo que no existe se bloquea igual

- **GIVEN** que el correo `nadie@ejemplo.es`, que no corresponde a ninguna cuenta, ha fallado 5 veces en los últimos 15 minutos
- **WHEN** alguien vuelve a iniciar sesión con ese correo
- **THEN** el sistema responde `429 TOO_MANY_ATTEMPTS`, igual que con un correo que sí existe

### Requirement: Límite de intentos fallidos por origen

Cuando un mismo origen (dirección IP) acumula 20 inicios de sesión fallidos en 15 minutos, con cualquier correo, el sistema SHALL rechazar durante los 15 minutos siguientes todo inicio de sesión desde ese origen con `429 TOO_MANY_ATTEMPTS` y la cabecera `Retry-After`. Los demás orígenes no se ven afectados.

#### Scenario: Muchos correos desde el mismo origen

- **GIVEN** que desde un mismo origen ha habido 20 inicios de sesión fallidos en los últimos 15 minutos, con 20 correos distintos
- **WHEN** desde ese origen alguien inicia sesión con un correo nuevo y su contraseña correcta
- **THEN** el sistema responde `429 TOO_MANY_ATTEMPTS` con la cabecera `Retry-After`

#### Scenario: Otro origen no queda bloqueado

- **GIVEN** que un origen está bloqueado por 20 fallos
- **WHEN** alguien inicia sesión desde otro origen con credenciales correctas
- **THEN** el sistema responde `200`

### Requirement: Contraseñas guardadas solo como hash

El sistema SHALL guardar las contraseñas únicamente como hash lento con sal propia de cada contraseña (D-40). MUST NOT guardar ni registrar una contraseña en claro, y dos cuentas con la misma contraseña tienen hashes distintos.

#### Scenario: La contraseña no se guarda en claro

- **WHEN** la instalación crea un responsable con la contraseña temporal `Temporal-Uno-2026`
- **THEN** ningún dato guardado de esa cuenta contiene `Temporal-Uno-2026`
- **AND** ese responsable puede iniciar sesión con `Temporal-Uno-2026`

#### Scenario: Misma contraseña, hashes distintos

- **WHEN** la instalación crea los dos responsables con la misma contraseña temporal
- **THEN** los hashes guardados de las dos cuentas son distintos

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

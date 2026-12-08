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

Sin sesión, la interfaz SHALL mostrar la pantalla de acceso con los campos «Correo» y «Contraseña» y el botón «Entrar». Comprueba los campos antes de enviar y, con la respuesta de la API, pasa a la pantalla de inicio o explica el error en español. MUST poder usarse en un móvil de 360 px de ancho y en escritorio sin desplazamiento horizontal.

#### Scenario: Entrar con credenciales correctas

- **GIVEN** que la persona no tiene sesión y el servicio está disponible
- **WHEN** abre la aplicación, escribe su correo y su contraseña y pulsa «Entrar», y la API responde `200`
- **THEN** la interfaz muestra la pantalla de inicio con su nombre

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

Con sesión, la interfaz SHALL mostrar la pantalla de inicio con el nombre de la persona, su rol («Responsable» o «Miembro») y el botón «Cerrar sesión». Si la contraseña es temporal, avisa de que habrá que cambiarla. Al abrir la aplicación con una sesión válida, va directamente a esta pantalla. MUST poder usarse en un móvil de 360 px y en escritorio.

#### Scenario: Volver con la sesión abierta

- **GIVEN** que la persona inició sesión hace unos días y no la cerró
- **WHEN** vuelve a abrir la aplicación y `GET /api/v1/me` responde `200`
- **THEN** la interfaz muestra la pantalla de inicio con su nombre y su rol, sin pedir la contraseña

#### Scenario: Aviso de contraseña temporal

- **WHEN** la pantalla de inicio se muestra para una persona con `mustChangePassword` `true`
- **THEN** la pantalla muestra «Tu contraseña es temporal: tendrás que cambiarla antes de seguir.»

#### Scenario: Cerrar sesión

- **WHEN** la persona pulsa «Cerrar sesión» y la API responde `204`
- **THEN** la interfaz vuelve a la pantalla de acceso

#### Scenario: La sesión ya había caducado

- **WHEN** la persona pulsa «Cerrar sesión» y la API responde `401 UNAUTHENTICATED`
- **THEN** la interfaz vuelve igualmente a la pantalla de acceso

# platform Specification

## Purpose

Lo transversal a toda la aplicación y ajeno al dominio de gastos: saber si el servicio está disponible, responder los errores con un formato común, negarse a arrancar con una configuración inválida y entregar la interfaz desde el mismo origen que la API.

## Requirements

### Requirement: Comprobación de disponibilidad

El sistema SHALL ofrecer `GET /api/v1/health`, accesible sin sesión, que responde `200` con `{ "status": "ok" }` cuando el servicio y su base de datos responden, y `503` con el código `DATABASE_UNAVAILABLE` cuando la base de datos no responde. La respuesta MUST NOT incluir datos del equipo ni detalles internos (versiones, cadenas de conexión, trazas).

#### Scenario: Servicio y base de datos disponibles

- **WHEN** alguien llama a `GET /api/v1/health` sin sesión y la base de datos responde
- **THEN** el sistema responde `200` con el cuerpo `{ "status": "ok" }` y nada más

#### Scenario: Base de datos caída

- **WHEN** alguien llama a `GET /api/v1/health` y la base de datos no responde
- **THEN** el sistema responde `503` con `{ "error": { "code": "DATABASE_UNAVAILABLE", "message": <texto en español>, "details": [] } }`
- **AND** la respuesta no contiene la cadena de conexión, el nombre del servidor de base de datos ni ninguna traza

### Requirement: Formato de error común

Toda respuesta de error de `/api/v1` SHALL tener la forma `{ "error": { "code", "message", "details" } }`, con un `code` estable en inglés, un `message` en español y `details` como lista (vacía si no hay detalle). Una ruta o un método que no existen bajo `/api/v1` responden `404 NOT_FOUND`, y un cuerpo que no es JSON válido responde `400 VALIDATION_ERROR`.

#### Scenario: Ruta desconocida

- **WHEN** alguien llama a `GET /api/v1/no-existe`
- **THEN** el sistema responde `404` con `{ "error": { "code": "NOT_FOUND", "message": <texto en español>, "details": [] } }`

#### Scenario: Método no soportado en una ruta existente

- **WHEN** alguien llama a `POST /api/v1/health`
- **THEN** el sistema responde `404` con el código `NOT_FOUND` y el mismo formato

#### Scenario: Cuerpo JSON mal formado

- **WHEN** alguien envía a una ruta de `/api/v1` una petición con `Content-Type: application/json` y el cuerpo `{"fecha":`
- **THEN** el sistema responde `400` con el código `VALIDATION_ERROR`, un `message` en español y sin incluir el texto del error del analizador

### Requirement: Fallos inesperados sin detalles internos

Cuando una petición falla por un error no previsto, el sistema SHALL responder `500 INTERNAL_ERROR` con un mensaje genérico en español y MUST NOT incluir en la respuesta la traza, el mensaje original del error ni datos de la base de datos. El detalle del error SHALL quedar en el registro del servidor.

#### Scenario: Error no previsto en una ruta

- **WHEN** una ruta de `/api/v1` lanza un error no previsto con el mensaje «connection string postgres://usuario:clave@db»
- **THEN** el sistema responde `500` con `{ "error": { "code": "INTERNAL_ERROR", "message": <texto genérico en español>, "details": [] } }`
- **AND** el cuerpo de la respuesta no contiene «postgres://», «clave» ni la traza

#### Scenario: El detalle queda en el registro del servidor

- **WHEN** una ruta de `/api/v1` lanza un error no previsto
- **THEN** el registro del servidor contiene el mensaje original y la traza de ese error

### Requirement: Interfaz servida desde el mismo origen

En producción, el mismo servidor SHALL entregar la interfaz y la API. Toda ruta `GET` fuera de `/api/v1` que no corresponde a un fichero de la interfaz responde con la página principal de la interfaz, para que las direcciones de sus pantallas funcionen al recargarlas. Las rutas de `/api/v1` MUST responder siempre JSON, nunca la interfaz.

#### Scenario: Abrir la aplicación

- **WHEN** alguien abre `/` en el navegador con la aplicación arrancada en producción
- **THEN** el sistema responde `200` con la página HTML de la interfaz

#### Scenario: Recargar una pantalla de la interfaz

- **WHEN** alguien abre directamente `/gastos/nuevo` con la aplicación arrancada en producción
- **THEN** el sistema responde `200` con la misma página HTML de la interfaz

#### Scenario: Una ruta de la API desconocida no devuelve la interfaz

- **WHEN** alguien abre `/api/v1/pantalla` con la aplicación arrancada en producción
- **THEN** el sistema responde `404 NOT_FOUND` en JSON con el formato de error común, no la página HTML

### Requirement: Zona horaria de la instalación

El sistema SHALL tomar la zona horaria de la instalación de la variable de entorno `APP_TIMEZONE`, con `Europe/Madrid` cuando no está definida. Si su valor no es una zona horaria IANA válida, la aplicación MUST NOT arrancar: termina con un código de salida distinto de cero y un mensaje en español que nombra `APP_TIMEZONE`.

#### Scenario: Sin zona horaria configurada

- **WHEN** la aplicación arranca sin `APP_TIMEZONE` y con el resto de la configuración válida
- **THEN** la aplicación arranca y el mensaje de arranque indica la zona horaria `Europe/Madrid`

#### Scenario: Zona horaria configurada

- **WHEN** la aplicación arranca con `APP_TIMEZONE=Atlantic/Canary`
- **THEN** la aplicación arranca y el mensaje de arranque indica la zona horaria `Atlantic/Canary`

#### Scenario: Zona horaria no válida

- **WHEN** la aplicación arranca con `APP_TIMEZONE=Europa/Madriz`
- **THEN** la aplicación no arranca, termina con un código de salida distinto de cero y el mensaje nombra `APP_TIMEZONE`

### Requirement: Configuración obligatoria al arrancar

La aplicación MUST NOT arrancar si falta la cadena de conexión a la base de datos (`DATABASE_URL`) o si `DATABASE_URL` o `PORT` no tienen un formato válido. Termina con un código de salida distinto de cero y un mensaje en español que nombra cada variable que falla. El mensaje MUST NOT incluir el valor de ninguna variable.

#### Scenario: Falta la cadena de conexión

- **WHEN** la aplicación arranca sin `DATABASE_URL`
- **THEN** la aplicación no arranca, termina con un código de salida distinto de cero y el mensaje nombra `DATABASE_URL`

#### Scenario: Valor mal formado sin revelar el secreto

- **WHEN** la aplicación arranca con `DATABASE_URL=clave-secreta-123`, que no es una URL de PostgreSQL
- **THEN** la aplicación no arranca, el mensaje nombra `DATABASE_URL` y no contiene «clave-secreta-123»

#### Scenario: Puerto no válido

- **WHEN** la aplicación arranca con `PORT=ochenta`
- **THEN** la aplicación no arranca y el mensaje nombra `PORT`

### Requirement: Pantalla de disponibilidad

Al abrir la aplicación, la interfaz SHALL comprobar `GET /api/v1/health`. Si la respuesta es un error o no llega, muestra «El servicio no está disponible. Inténtalo de nuevo en unos minutos.». Si es `200`, pasa a la pantalla de acceso o a la de inicio según haya sesión (capacidad `accounts`). La pantalla MUST poder usarse en un móvil de 360 px de ancho y en escritorio sin desplazamiento horizontal.

#### Scenario: Servicio disponible

- **WHEN** alguien sin sesión abre la aplicación y `GET /api/v1/health` responde `200`
- **THEN** la interfaz muestra la pantalla de acceso
- **AND** no muestra el mensaje de servicio no disponible

#### Scenario: Servicio no disponible

- **WHEN** alguien abre la aplicación y `GET /api/v1/health` responde `503`
- **THEN** la pantalla muestra «El servicio no está disponible. Inténtalo de nuevo en unos minutos.»
- **AND** no muestra la pantalla de acceso

#### Scenario: Sin respuesta del servidor

- **WHEN** alguien abre la aplicación y la petición a `GET /api/v1/health` falla por red
- **THEN** la pantalla muestra «El servicio no está disponible. Inténtalo de nuevo en unos minutos.»

#### Scenario: Móvil y escritorio

- **WHEN** alguien abre la aplicación con el servicio no disponible en un navegador de 360 px de ancho y en uno de escritorio
- **THEN** en los dos el mensaje se lee completo y la página no tiene desplazamiento horizontal

### Requirement: Aviso de instalación pendiente al arrancar en desarrollo

Después de aplicar las migraciones, `npm run dev` SHALL comprobar si existe alguna cuenta. Si no existe ninguna, muestra un aviso en español que explica cómo hacer la instalación (las variables que hay que definir y `npm run setup`) y arranca la API y la interfaz igualmente. `npm run dev` MUST NOT ejecutar la instalación ni crear ninguna cuenta.

#### Scenario: Instalación pendiente

- **GIVEN** una base de datos con las migraciones aplicadas y sin ninguna cuenta
- **WHEN** alguien ejecuta `npm run dev`
- **THEN** la salida incluye el aviso de instalación pendiente, que nombra `npm run setup`
- **AND** la API y la interfaz arrancan
- **AND** sigue sin existir ninguna cuenta

#### Scenario: Instalación hecha

- **GIVEN** una base de datos en la que ya existen los dos responsables de la instalación
- **WHEN** alguien ejecuta `npm run dev`
- **THEN** la salida no incluye el aviso de instalación pendiente y la API y la interfaz arrancan

#### Scenario: No se puede comprobar

- **WHEN** alguien ejecuta `npm run dev` y la comprobación de la instalación falla por un motivo distinto de que no haya cuentas
- **THEN** la salida dice que no se ha podido comprobar si la instalación está hecha
- **AND** la API y la interfaz arrancan igualmente

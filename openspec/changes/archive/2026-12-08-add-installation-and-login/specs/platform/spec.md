# Spec Delta

## MODIFIED Requirements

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

## ADDED Requirements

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

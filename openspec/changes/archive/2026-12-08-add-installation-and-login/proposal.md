# Proposal

## Why

Avanza el slice **S-01: Instalar y entrar** (issue #8) de [`03-slices.md`](../../../docs/initiatives/expense-tracker-mvp/03-slices.md). Su sub-issue es #20. Cubre RF-23, RF-18 (inicio y cierre de sesión) y la parte de RF-24 de las pantallas de acceso.

Hoy la aplicación arranca, pero nadie puede usarla: no existe ninguna cuenta, no hay forma de crear la primera sin dejar una puerta abierta y no hay manera de entrar. Quien instala necesita crear a los dos primeros responsables sin escribir ningún secreto en el repositorio y sin que un desconocido pueda adelantarse y quedarse con una instalación recién desplegada (D-22, D-38). Después, cada responsable tiene que poder entrar con su correo y su contraseña desde el ordenador o desde el móvil, seguir dentro durante semanas sin volver a escribirla (D-30) y salir cuando quiera. Mientras tanto, alguien que pruebe contraseñas a ciegas tiene que toparse con un límite (RK-09). Sin esto, ningún otro slice se puede usar.

## What Changes

- **Comando de instalación, `npm run setup`** (RF-23, D-22, D-28, D-38):
  - Crea los dos primeros responsables con contraseña temporal y fija el mes de inicio, todo de una vez.
  - Lee los nombres, correos y contraseñas temporales de variables de entorno, nunca de un fichero del repositorio.
  - El mes de inicio es opcional. Vale el mes en curso o el anterior (decidido por la persona) y, si no se indica, el mes en curso de la zona horaria de la instalación.
  - Se niega a ejecutarse si ya existe alguna cuenta, sin cambiar nada.
  - Las contraseñas temporales cumplen ya la política de D-40 (mínimo 12 caracteres) y nunca aparecen en la salida del comando.
- **Aviso en `npm run dev`** cuando la instalación está pendiente (no hay ninguna cuenta): explica cómo hacerla, pero no la ejecuta, y la aplicación arranca igual. Ocupa el paso de avisos previos que dejó preparado `add-project-bootstrap` (D-54).
- **Inicio y cierre de sesión** (RF-18, D-30):
  - Se entra con correo (sin distinguir mayúsculas) y contraseña. La sesión es una cookie del servidor `httpOnly`, `Secure` y `SameSite=Lax` que caduca tras 30 días sin uso.
  - Una contraseña incorrecta, un correo que no existe y una cuenta desactivada reciben exactamente la misma respuesta.
  - Toda operación que exige sesión responde `401 UNAUTHENTICATED` sin una sesión válida.
  - Las contraseñas se guardan solo como hash lento con sal (D-40).
- **Límite de intentos fallidos** (RK-09, S-01-G3, decidido por la persona): 5 fallos seguidos con el mismo correo en 15 minutos bloquean ese correo durante 15 minutos, y 20 fallos desde el mismo origen en 15 minutos bloquean ese origen durante 15 minutos. Mientras dura el bloqueo, el inicio de sesión responde `429 TOO_MANY_ATTEMPTS`, aunque la contraseña sea correcta. Cuenta igual si el correo existe o no, para no revelar qué cuentas hay.
- **Pantallas de acceso** (RF-24, D-39): una pantalla para entrar y una pantalla de inicio con el nombre de la persona, su rol y el botón para salir. Si la contraseña es temporal, la pantalla de inicio lo avisa (el cambio llega en `add-password-change`). Se usan igual en un móvil de 360 px y en el escritorio.
- **La pantalla de disponibilidad cambia:** al abrir la aplicación, si el servicio no está disponible se sigue mostrando el mensaje de siempre; si lo está, se pasa directamente a la pantalla de acceso o a la de inicio, en lugar de mostrar «El servicio está disponible».
- **Documentos de la iniciativa** (aprobado por la persona en esta propuesta): `02-solution.md`, sección 4.1, añade a `POST /api/v1/session` los errores `400 VALIDATION_ERROR` y `429 TOO_MANY_ATTEMPTS` (con la cabecera `Retry-After`). `AGENTS.md` y el `README.md` documentan `npm run setup` (S-01-G4).

### Endpoints `/api/v1`

| Método | Ruta | Cambio | Quién puede llamarla |
|---|---|---|---|
| POST | `/api/v1/session` | Nuevo. Inicia sesión con `{ email, password }`, fija la cookie y devuelve el perfil. Errores: `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS` (también con una cuenta desactivada) y `429 TOO_MANY_ATTEMPTS` con `Retry-After`. | Cualquiera, sin sesión. |
| DELETE | `/api/v1/session` | Nuevo. Cierra la sesión actual y borra la cookie; responde `204`. Sin sesión, `401 UNAUTHENTICATED`. | Cualquier persona con sesión. |
| GET | `/api/v1/me` | Nuevo. Devuelve el perfil: `id`, `name`, `email`, `role` y `mustChangePassword`. Sin sesión, `401 UNAUTHENTICATED`. | Cualquier persona con sesión. |

## Capabilities

### New Capabilities

- `accounts`: el acceso, las contraseñas y las cuentas del equipo. Este change aporta la instalación inicial, el inicio y el cierre de sesión, la sesión en el servidor, el límite de intentos fallidos, el guardado de contraseñas y las pantallas de acceso. `add-password-change` y S-05 la amplían.

### Modified Capabilities

- `platform`: cambia el requisito «Pantalla de disponibilidad» (con el servicio disponible se pasa a la pantalla de acceso o a la de inicio) y se añade el aviso de instalación pendiente de `npm run dev`.

## Out of scope

- El cambio de contraseña, tanto el obligatorio con contraseña temporal como el voluntario, y la respuesta `403 PASSWORD_CHANGE_REQUIRED`: van en `add-password-change` (#21). Las tres rutas de este change son justo las que esa regla deja pasar, así que no hay nada que bloquear todavía.
- Crear, modificar, desactivar y reactivar cuentas, y restablecer contraseñas: van en S-05. El inicio de sesión ya trata una cuenta desactivada como unas credenciales incorrectas, pero hasta S-05 no hay forma de desactivar ninguna desde la aplicación.
- Cerrar las demás sesiones de una persona al cambiar o restablecer su contraseña, o al desactivarla: llega con esas operaciones.
- Guardar los intentos fallidos en la base de datos: viven en la memoria del servidor y se pierden al reiniciarlo (decidido por la persona).
- Despliegue, HTTPS y la configuración de un proxy inverso delante del servidor.
- Un router en la interfaz: con dos pantallas que dependen de si hay sesión, no hace falta todavía.
- Cualquier modelo de gastos, periodos o cierres.

## Impact

- **Código nuevo o cambiado:** `src/backend/` (las cuatro capas, `main.ts` y un nuevo `setup.ts`), el esquema de Prisma con su primera migración, y `src/frontend/app/` (cliente de la API, pantalla de acceso, pantalla de inicio y `App`).
- **Base de datos:** primera migración, con las tablas de cuentas, sesiones y datos de la instalación.
- **Dependencias nuevas** (versión exacta, justificadas en `design.md`): en el frontend, `react-hook-form`, `@hookform/resolvers`, `zod` y, para los tests, `@testing-library/user-event`. El backend no añade ninguna.
- **Harness:** `scripts/dev.mjs` y `scripts/dev.test.mjs` (aviso de instalación pendiente). Son rutas de `CODEOWNERS`.
- **Configuración:** `.env.example` documenta las variables de la instalación, sin valores reales. El `package.json` raíz y el del backend añaden `setup`.
- **Documentación y fuentes de verdad:** `AGENTS.md` (*Commands*), `README.md`, `02-solution.md` (sección 4.1) y, al archivar, la tabla de progreso de `03-slices.md`.

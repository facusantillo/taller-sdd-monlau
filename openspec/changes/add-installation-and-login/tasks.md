# Tasks

Las rutas de los grupos 2 a 7 son relativas a `src/backend/`, y sus tests van en `src/backend/test/`. Las del grupo 8 son relativas a `src/frontend/`, y sus tests van en `src/frontend/test/`.

## 1. Contrato, dependencias y modelo de datos

- [x] 1.1 Actualizar `docs/initiatives/expense-tracker-mvp/02-solution.md` con lo aprobado por la persona en la propuesta, antes de escribir código (regla 6.7):
  - Sección 4.1, fila de `POST /api/v1/session`: los errores pasan a ser `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS` (también si la cuenta está desactivada) y `429 TOO_MANY_ATTEMPTS` (con la cabecera `Retry-After`).
  - RK-09: la mitigación cita los límites de D-59 (5 fallos por correo y 20 por origen en 15 minutos, 15 minutos de bloqueo).
  - Campo *Fecha*: anotar la actualización en `add-installation-and-login`.

  Verificar: el diff solo toca esas líneas y `npm run check` pasa.
- [x] 1.2 Instalar en `src/frontend` las dependencias de la tabla de `design.md` con versión exacta: `react-hook-form@7.93.0`, `@hookform/resolvers@7.0.12` y `zod@4.6.7`, y `@testing-library/user-event@14.6.14` como dependencia de desarrollo. Verificar: `npm run check:deps` pasa, `npm audit --audit-level=high` no informa de nada y `package-lock.json` tiene una sola copia de `zod`.
- [x] 1.3 [MANUAL] Con la base de datos local levantada (`npm run db:up`), añadir a `prisma/schema.prisma` los modelos `User`, `Session` e `Installation` y el enum `Role` de D-55, y generar la migración con `npm run db:migrate:dev -- --name add_accounts_sessions_installation`. Verificar: la migración se aplica desde cero sin errores (salida anotada para `VALIDATION.md`, G-08), `npm run db:generate` y `npm run typecheck` pasan y no se ha editado a mano ningún fichero de `prisma/migrations/`.
- [x] 1.4 [MANUAL] Aislar los tests de integración en un esquema propio (D-63): parámetro opcional `{ schema }` en `createPrismaClient`, que pasa a `PrismaPg`; `globalSetup` en `vitest.integration.config.ts` que crea `it_<marca de tiempo>`, aplica `prisma migrate deploy` en él, lo borra al terminar y borra los `it_*` de más de un día. Verificar: con la base de datos levantada, `npm run test:integration` pasa (el test de salud sigue en verde) y, al terminar, no queda ningún esquema `it_*` nuevo ni ha cambiado ninguna fila del esquema `public`.

## 2. Reloj y mes de inicio (domain)

- [x] 2.1 RED: tests de dominio de `monthOf`, `previousMonth` y `resolveStartMonth` con instantes fijos (G-05):
  - `2026-11-30T23:30:00Z` es `2026-12` en `Europe/Madrid` y `2026-11` en `UTC`; `2026-12-31T23:30:00Z` es `2027-01` en Madrid.
  - `previousMonth("2027-01")` es `"2026-12"`.
  - Sin mes solicitado, devuelve el mes en curso; `2026-11` se acepta el 2026-12-08; `2026-10`, `2027-01` y `diciembre` se rechazan; en enero se acepta diciembre del año anterior.

  Verificar: `npm test -w src/backend` falla en los tests nuevos.
- [x] 2.2 GREEN: escribir `domain/clock.ts`, `domain/calendar.ts`, la regla `resolveStartMonth` en `domain/installation.ts` e `infrastructure/clock/system-clock.ts` (D-62). Verificar: los tests de 2.1 pasan y `npm run check:layers` pasa.

## 3. Hash de contraseñas

- [x] 3.1 RED: tests de `ScryptPasswordHasher` con parámetros baratos (N = 2^10): `verify` acepta la contraseña correcta y rechaza otra; dos `hash` de la misma contraseña son distintos; el formato es `scrypt$<N>$<r>$<p>$<sal>$<clave>`; un hash con parámetros distintos de los actuales se sigue verificando; la instancia de producción usa N = 2^17, r = 8 y p = 1. Verificar: los tests fallan.
- [x] 3.2 GREEN: escribir el puerto `PasswordHasher` en `domain/accounts.ts` e `infrastructure/security/scrypt-password-hasher.ts` (D-57). Verificar: los tests de 3.1 pasan.

## 4. Comando de instalación

- [x] 4.1 RED: tests de `loadSetupConfig` (función pura). Cubren cada variable `SETUP_*` que falta, un nombre vacío y uno de 101 caracteres, un correo mal formado, la contraseña `corta-123`, un `SETUP_START_MONTH` con otra forma (`diciembre`) y que el mensaje nombra cada variable y nunca contiene su valor. Verificar: los tests fallan.
- [x] 4.2 GREEN: escribir `infrastructure/config/load-setup-config.ts` con Zod y `ConfigError`, importando `PASSWORD_MIN_LENGTH` de `domain` (D-60). Verificar: los tests de 4.1 pasan.
- [x] 4.3 RED: tests de aplicación de `createInstall` y `createCheckInstallation` con un repositorio en memoria, un reloj fijo y el hasher real barato. Cubren los escenarios «Instalación con los valores por defecto», «Correo guardado sin distinguir mayúsculas», «Los dos correos coinciden» (no llama al repositorio), «Mes anterior indicado», «Cambio de mes según la zona horaria», «Mes no admitido», «Ya hay cuentas» (`already-installed`), «La contraseña no se guarda en claro» y «Misma contraseña, hashes distintos». Verificar: los tests fallan.
- [x] 4.4 GREEN: escribir los tipos y puertos de `domain/accounts.ts` y `domain/installation.ts` (`normalizeEmail`, `InstallationRepository`) y los servicios `application/install.ts` y `application/check-installation.ts`. Verificar: los tests de 4.3 pasan y `npm run check:layers` pasa.
- [x] 4.5 [MANUAL] RED: tests de integración de `PrismaInstallationRepository` en su esquema (D-63): instala en vacío (dos `MANAGER` activos con `mustChangePassword` y la fila de `Installation`); con cuentas devuelve `already-installed` sin cambiar nada («Ya hay cuentas»); dos `install` en paralelo dejan una sola instalación y dos cuentas («Dos instalaciones a la vez»); `hasAccounts` responde antes y después. Verificar: `npm run test:integration` falla porque el repositorio no existe.
- [x] 4.6 [MANUAL] GREEN: escribir `infrastructure/prisma/installation-repository.ts` con la transacción de D-60, que traduce la violación de la clave primaria de `Installation` a `already-installed`. Verificar: `npm run test:integration` pasa.
- [x] 4.7 RED: tests de proceso que lanzan `tsx setup.ts` (y `setup.ts --check`) con un entorno controlado y sin `.env`, como `test/process/startup.test.ts`: con una variable `SETUP_*` que falta o una contraseña corta, código de salida 1, la variable en `stderr` y ninguna contraseña en `stdout` ni en `stderr`, sin conectar a la base de datos. Verificar: los tests fallan.
- [x] 4.8 GREEN: escribir `setup.ts` como raíz de composición del comando (D-60): mensajes en español, códigos de salida 0, 1, 2 y, con `--check`, 0, 3 y 1. Añadir `setup` a `src/backend/package.json` (`tsx --env-file-if-exists=../../.env setup.ts`) y al `package.json` raíz (`npm run setup -w src/backend --`), e incluir `setup.ts` en `tsconfig.json` y `tsconfig.build.json`. Verificar: los tests de 4.7 pasan, `npm run build -w src/backend` genera `dist/setup.js` y `npm run check:layers` pasa.
- [x] 4.9 REFACTOR: revisar los nombres, la duplicación entre `main.ts` y `setup.ts` (lectura de la configuración) y los mensajes, sin cambiar el comportamiento. Verificar: `npm test -w src/backend` y `npm run check:layers` siguen en verde.
- [x] 4.10 Documentar la instalación: las variables `SETUP_*` en `.env.example` con valores de ejemplo que no son secretos y una nota para borrar las contraseñas tras instalar; `npm run setup` en `AGENTS.md` (*Commands*, en inglés) y en el `README.md` (sección *Levantar la app*, en español). Verificar: `npm run check` pasa y los comandos documentados coinciden con los de `package.json`.

## 5. Aviso de instalación pendiente en `npm run dev`

- [x] 5.1 RED: tests en `scripts/dev.test.mjs` con el `run` falso. Cubren los escenarios «Instalación pendiente» (código 3: aviso con `npm run setup`), «Instalación hecha» (código 0: sin aviso) y «No se puede comprobar» (otro código: aviso de comprobación fallida); que se llama a `npm run setup -- --check` y nunca a `npm run setup` sin `--check`; y que la comprobación va después de las migraciones. Verificar: `npm run test:harness` falla en los casos nuevos.
- [x] 5.2 GREEN: sustituir `PRE_START_NOTICES` de `scripts/dev.mjs` por `installationNotice({ npm, run })` y los mensajes `installPending` e `installCheckFailed` (D-61), y actualizar el comentario de cabecera del script. Verificar: `npm run test:harness` pasa.

## 6. Inicio de sesión

- [x] 6.1 RED: tests de dominio de `LoginThrottle` con un reloj fijo que se puede avanzar. Cubren «Cuatro fallos no bloquean», el bloqueo tras el quinto fallo con los segundos que quedan, «El bloqueo termina» a los 15 minutos, la ventana de 15 minutos desde el primer fallo, que un acierto pone a cero el correo pero no la IP, «Muchos correos desde el mismo origen» (20 fallos), «Otro origen no queda bloqueado» y que las entradas vencidas desaparecen. Verificar: los tests fallan.
- [x] 6.2 GREEN: escribir `domain/login-throttle.ts` (D-59). Verificar: los tests de 6.1 pasan.
- [x] 6.3 RED: tests de aplicación de `createLogin` con repositorios en memoria, `SessionTokens` falso y el hasher real barato. Cubren «Credenciales correctas» (crea la sesión con el hash del token y devuelve el perfil), «Correo con otras mayúsculas», «Contraseña incorrecta», «Correo desconocido» (el hasher se llama igualmente), «Cuenta desactivada», que con el correo bloqueado no se consulta el repositorio y que un fallo suma en el limitador y un acierto lo pone a cero. Verificar: los tests fallan.
- [x] 6.4 GREEN: escribir los puertos de `domain/sessions.ts` (`SessionRepository`, `SessionTokens`), `infrastructure/security/session-tokens.ts` (32 bytes aleatorios en base64url y SHA-256) y `application/login.ts` con el hash ficticio de D-56. Verificar: los tests de 6.3 pasan y `npm run check:layers` pasa.
- [x] 6.5 RED: tests de endpoint de `POST /api/v1/session` con supertest sobre `createApp`, los servicios reales y repositorios en memoria (en `test/api/support.ts`). Cubren «Credenciales correctas» (perfil sin hash), «Atributos de la cookie», «El identificador no se guarda en claro», «Correo con otras mayúsculas», «Cuerpo incompleto» (`400` con detalle `{ field: "password", code: "REQUIRED" }` y sin cookie), el mismo cuerpo `401 INVALID_CREDENTIALS` para «Contraseña incorrecta», «Correo desconocido» y «Cuenta desactivada», «Sexto intento tras cinco fallos» (`429` con `Retry-After` ≤ 900), «Un correo que no existe se bloquea igual» y «Muchos correos desde el mismo origen». Verificar: los tests fallan.
- [x] 6.6 GREEN: escribir `api/cookies.ts`, `api/validation.ts`, la ruta `POST /session` de `api/session.ts` y los códigos `UNAUTHENTICATED`, `INVALID_CREDENTIALS` y `TOO_MANY_ATTEMPTS` en `api/errors.ts`; `createApp` recibe los servicios nuevos. Adaptar los tests existentes de `createApp` a sus nuevas dependencias sin cambiar lo que comprueban. Verificar: los tests de 6.5 y todos los de `src/backend` pasan.

## 7. Sesión: perfil, caducidad y cierre

- [x] 7.1 RED: tests de aplicación de `createAuthenticate` y `createLogout` con un reloj fijo y repositorios en memoria. Cubren «Sesión usada dentro del plazo» (29 días: perfil y `lastSeenAt` actualizado), «Sesión sin usar más de 30 días» (30 días y 1 minuto: no válida y borrada), un token desconocido y que `logout` borra solo esa sesión. Verificar: los tests fallan.
- [x] 7.2 GREEN: escribir la regla `isSessionExpired` en `domain/sessions.ts`, `application/authenticate.ts` y `application/logout.ts` (D-58). Verificar: los tests de 7.1 pasan.
- [x] 7.3 RED: tests de endpoint de `GET /api/v1/me` y `DELETE /api/v1/session`. Cubren «Sin cookie», «Cookie inventada», «Perfil de un responsable recién instalado», la renovación de la cookie (otros 30 días) en una petición con sesión, «Cerrar la sesión», «Otra sesión de la misma persona sigue abierta» y «Cerrar sesión sin sesión». Verificar: los tests fallan.
- [x] 7.4 GREEN: escribir `api/require-session.ts`, `api/me.ts` y la ruta `DELETE /session`, montadas en `createApp` delante del 404 de `/api/v1`. Verificar: los tests de 7.3 y todos los de `src/backend` pasan.
- [x] 7.5 [MANUAL] RED: tests de integración de `PrismaAccountRepository` y `PrismaSessionRepository` en su esquema (D-63): buscar por correo normalizado y por `id`; correo único; crear, buscar, actualizar `lastSeenAt` y borrar una sesión; la fila guarda el hash y no el identificador; borrar una sesión no toca las demás de la misma cuenta. Verificar: `npm run test:integration` falla porque los repositorios no existen.
- [x] 7.6 [MANUAL] GREEN: escribir `infrastructure/prisma/account-repository.ts` y `infrastructure/prisma/session-repository.ts`, y cablear en `main.ts` los repositorios, el hasher de producción, `SessionTokens`, `SystemClock`, `LoginThrottle` y los servicios. Verificar: `npm run test:integration` pasa, `npm test -w src/backend` sigue en verde y el test de proceso de arranque sigue pasando.
- [x] 7.7 REFACTOR: revisar `api/` y `application/` (nombres, duplicación entre `login` y `authenticate`, mensajes en español y que ninguna respuesta incluya `passwordHash`) sin cambiar el comportamiento. Verificar: `npm test -w src/backend`, `npm run typecheck` y `npm run check:layers` siguen en verde.

## 8. Interfaz: acceso, inicio y disponibilidad

- [x] 8.1 RED: tests de `app/api/client.ts` con `fetch` simulado: `getProfile`, `login` y `logout` devuelven `ok`, `invalid-credentials`, `throttled` (con los segundos de `Retry-After`), `unauthenticated` o `unavailable` según la respuesta, y `unavailable` si `fetch` rechaza. Verificar: `npm test -w src/frontend` falla.
- [x] 8.2 GREEN: ampliar `app/api/client.ts` con esas funciones y sus tipos de resultado (D-64). Verificar: los tests de 8.1 pasan.
- [x] 8.3 RED: tests de `LoginScreen` con Testing Library y user-event. Cubren «Campos vacíos» (mensaje en cada campo y ninguna llamada), un correo mal formado, «Entrar con credenciales correctas» (avisa con el perfil), «Credenciales incorrectas» y «Demasiados intentos» con `Retry-After: 600` (10 minutos) y con `Retry-After: 30` (1 minuto), y el botón desactivado mientras envía. Verificar: los tests fallan.
- [x] 8.4 GREEN: escribir `app/LoginScreen.tsx` con `react-hook-form` y `zodResolver`, y los estilos de formulario pensados primero para el móvil en `app/styles.css` (D-64). Verificar: los tests de 8.3 pasan y `npm run typecheck -w src/frontend` no da errores.
- [x] 8.5 RED: tests de `HomeScreen` y de `App`. Cubren el nombre y el rol («Responsable» o «Miembro»), «Aviso de contraseña temporal», «Cerrar sesión» (`204`) y «La sesión ya había caducado» (`401`), y en `App`: «Servicio disponible» (health `200` y `/me` `401` lleva a la pantalla de acceso), «Volver con la sesión abierta» (`/me` `200` lleva a la de inicio), «Servicio no disponible» (`503`) y «Sin respuesta del servidor». Sustituir el test de «El servicio está disponible», que deja de existir con el requisito modificado. Verificar: los tests nuevos fallan.
- [x] 8.6 GREEN: escribir `app/HomeScreen.tsx` y convertir `app/App.tsx` en la máquina de estados de D-64. Verificar: los tests de 8.5 y todos los de `src/frontend` pasan, y `npm run typecheck -w src/frontend` no da errores.
- [x] 8.7 REFACTOR: revisar los componentes y el CSS (nombres, textos en español idénticos a la spec, sin anchos fijos) sin cambiar el comportamiento. Verificar: `npm test -w src/frontend` y `npm run build -w src/frontend` siguen en verde.

## 9. Comprobación de punta a punta y validación

- [x] 9.1 [MANUAL] Instalación con la base de datos local vacía. La persona define las variables `SETUP_*` en su `.env` (el agente nunca lo lee ni lo escribe). Comprobar:
  - `npm run dev` muestra el aviso de instalación pendiente y arranca igual; tras instalar, ya no lo muestra.
  - `npm run setup` termina con 0, nombra a los dos responsables y el mes de inicio, y su salida no contiene ninguna contraseña.
  - Una segunda ejecución termina con 2 y no cambia nada.
  - Con `SETUP_START_MONTH` fuera de lo admitido, termina con 1 sin crear nada (probado antes de la instalación buena).

  Verificar: lo comprobado, con los códigos de salida y la salida sin contraseñas, queda anotado para `VALIDATION.md` (S-01-G1).

  Estado (2026-12-08): hecho, con una desviación anotada en `VALIDATION.md`: el aviso de `npm run dev` antes de instalar no se vio en una ejecución real (lo cubren `dev.test.mjs` y `--check` con 3 antes de instalar).
- [x] 9.2 [MANUAL] Flujo de acceso con la aplicación arrancada, en `npm run dev` y en `npm run build` con `npm start`, en Edge a 360 px y en escritorio: entrar con un responsable recién instalado, ver su nombre, su rol y el aviso de contraseña temporal, cerrar sesión y volver a entrar; recargar con la sesión abierta y seguir dentro; ver en las herramientas de desarrollo que la cookie `session` es `HttpOnly`, `Secure` y `SameSite=Lax`; probar 6 contraseñas incorrectas y ver el mensaje de demasiados intentos. Sin desplazamiento horizontal en ninguna pantalla. Lo hace la persona, o el agente con el MCP de Playwright si la persona lo autoriza. Verificar: lo comprobado en cada dispositivo queda anotado para `VALIDATION.md` (G-06). El paso de cambiar la contraseña temporal de S-01-G5 llega con `add-password-change`.
- [x] 9.3 Ejecutar la suite completa: `npm run check`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:integration` y `openspec validate add-installation-and-login --strict`. Verificar: todo en verde, con las salidas anotadas para `VALIDATION.md`.
- [x] 9.4 Redactar `openspec/changes/add-installation-and-login/VALIDATION.md` a partir de `docs/templates/VALIDATION.md`, rellenando las secciones 1 a 8 solo con lo que de verdad se ha ejecutado: cada escenario de las dos specs con su test, S-01-G1, S-01-G2 (la parte de la cookie; el `403 PASSWORD_CHANGE_REQUIRED` llega con `add-password-change`), S-01-G3 y G-01 a G-08 según apliquen. La sección 9 (firma) queda vacía.
- [ ] [MANUAL] Validación registrada en VALIDATION.md y firmada por la persona responsable

## Workflow follow-up

- Cuando la persona apruebe la propuesta, sustituir el cuerpo de la sub-issue #20 por el resumen de `proposal.md` (problema, alcance, fuera de alcance y endpoints) con el MCP de GitHub.
- La PR dice `Closes #20`. No cierra #8, porque `add-password-change` (#21) sigue abierto y su `VALIDATION.md` cubrirá el gate del slice.
- Al archivar, sincronizar las specs en `openspec/specs/` y actualizar la fila de S-01 en la tabla de progreso de `03-slices.md`.

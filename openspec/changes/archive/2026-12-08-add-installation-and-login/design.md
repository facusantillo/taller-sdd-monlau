# Design

## Context

El motivo está en `proposal.md` (*Why*) y el comportamiento, en `specs/accounts/spec.md` y `specs/platform/spec.md`. Aquí se explica cómo se construye.

Lo que deja `add-project-bootstrap` y da forma a este diseño:

- **Patrón de capas (D-43):** puerto en `domain`, servicio en `application`, adaptador en `infrastructure`, handler en `api` y cableado en `main.ts`. `createApp` recibe servicios de aplicación, nunca infraestructura. `scripts/check_layers.mjs` lo comprueba (D-48), y los ficheros de la raíz del backend fuera de las capas (`main.ts`) no tienen reglas.
- **Configuración (D-44):** `loadConfig(env)` es una función pura y el único punto que lee el entorno. `ConfigError` nombra las variables sin sus valores.
- **Errores (D-45):** `ErrorCode` y `sendError` en `api/errors.ts`, ampliables.
- **Prisma 7.10.1 (D-47):** esquema sin modelos, cliente generado fuera de git y `createPrismaClient(url)` con `@prisma/adapter-pg`. El adaptador admite la opción `schema` (`PrismaPgOptions`, comprobado en `node_modules/@prisma/adapter-pg`).
- **Interfaz (D-49):** un único cliente HTTP (`app/api/client.ts`), sin router ni librería de componentes, y CSS propio pensado primero para el móvil.
- **`npm run dev` (D-54):** el paso 6 (avisos previos al arranque) está vacío y espera este change.
- **Reloj:** todavía no hay puerto de reloj. Llega aquí, con la primera regla que lee «hoy» (el mes de inicio).

Decisiones de `02-solution.md` que aplica este change: D-22, D-27 (la cuenta nace con contraseña temporal), D-28, D-29, D-30, D-37, D-38, D-39 y D-40, más las reglas 6.5 (reloj inyectado) y 6.6 (permisos en cada endpoint) y los riesgos RK-09 y RK-11. Las decisiones propias continúan la numeración a partir de D-55.

## Goals / Non-Goals

**Goals:**

- Dejar el patrón de autenticación que reutilizarán todos los endpoints posteriores: un middleware que exige sesión y deja la persona en la petición.
- Que todas las reglas con tiempo (mes de inicio, caducidad de la sesión, ventanas del límite de intentos) se prueben con el reloj fijado.
- Que los tests de integración nunca toquen los datos de la base de datos de desarrollo de la persona.

**Non-Goals:**

- La regla `403 PASSWORD_CHANGE_REQUIRED`: la añade `add-password-change` como un segundo middleware sobre el de sesión.
- Persistir el límite de intentos o compartirlo entre varios procesos.
- Confiar en cabeceras `X-Forwarded-For`: no hay proxy delante (sin despliegue).

## Decisions

### D-55: Modelo de datos y primera migración

Esquema de Prisma (rutas relativas a `src/backend/`, `prisma/schema.prisma`):

| Modelo (tabla) | Campos | Notas |
|---|---|---|
| `User` (`users`) | `id` uuid, `name`, `email` único, `passwordHash`, `role` (`MEMBER` \| `MANAGER`), `active` (por defecto `true`), `mustChangePassword` (por defecto `true`), `createdAt` | El correo se guarda ya normalizado (sin espacios a los lados y en minúsculas), así que el índice único de Prisma basta para «único sin distinguir mayúsculas». |
| `Session` (`sessions`) | `tokenHash` (clave primaria), `userId` (índice, relación con `User`), `createdAt`, `lastSeenAt` | Nunca guarda el identificador de la cookie, solo su SHA-256 (D-58). |
| `Installation` (`installation`) | `id` entero, clave primaria fija a `1`; `startMonth` (`AAAA-MM`); `installedAt` | Una sola fila posible: una segunda inserción viola la clave primaria (D-60). |

Migración: `add_accounts_sessions_installation`, generada con `npm run db:migrate:dev -- --name add_accounts_sessions_installation` y nunca editada a mano (G-08).

- **Motivo:** es el subconjunto del modelo de la sección 3 de `02-solution.md` que necesita este change. `Installation` añade `id` e `installedAt` al `startMonth` del modelo para garantizar una sola fila y dejar constancia de cuándo se instaló.
- **Alternativas descartadas:**
  - Tipo `citext` para el correo: obliga a una extensión de PostgreSQL y a SQL a mano en la migración.
  - Guardar el correo tal cual y un segundo campo normalizado: dos fuentes de verdad para el mismo dato, sin ninguna pantalla que necesite las mayúsculas originales.
  - Tabla `Installation` sin clave fija: no impide dos filas si dos instalaciones coinciden en el tiempo.
- **Riesgos:** el correo se muestra siempre en minúsculas. Se acepta: es lo que la persona usa para entrar.

### D-56: Piezas por capa y flujo del inicio de sesión

Todas las rutas son relativas a `src/backend/`.

| Capa | Piezas |
|---|---|
| `domain/` | `clock.ts` (puerto `Clock { now(): Date }`); `calendar.ts` (mes de un instante en una zona, mes anterior); `accounts.ts` (tipos `Role`, `Account`, `Profile`, `normalizeEmail`, `PASSWORD_MIN_LENGTH = 12`, puertos `AccountRepository`, `PasswordHasher`); `sessions.ts` (puertos `SessionRepository`, `SessionTokens`, regla `isSessionExpired`); `installation.ts` (puerto `InstallationRepository`, regla `resolveStartMonth`); `login-throttle.ts` (D-59) |
| `application/` | `install.ts` (`createInstall`), `check-installation.ts` (`createCheckInstallation`), `login.ts` (`createLogin`), `authenticate.ts` (`createAuthenticate`: del identificador de la cookie al perfil, con caducidad y renovación), `logout.ts` (`createLogout`) |
| `infrastructure/` | `clock/system-clock.ts`; `security/scrypt-password-hasher.ts` (D-57); `security/session-tokens.ts` (`node:crypto`); `prisma/` (repositorios de cuentas, sesiones e instalación); `config/load-setup-config.ts` (D-60) |
| `api/` | `cookies.ts` (leer, fijar y borrar la cookie de sesión); `require-session.ts` (middleware); `session.ts` (`POST` y `DELETE /session`); `me.ts` (`GET /me`); `validation.ts` (de un error de Zod a `400 VALIDATION_ERROR`); nuevos códigos en `errors.ts` |
| Raíz | `main.ts` cablea las piezas nuevas; `setup.ts` es la raíz de composición del comando de instalación (D-60) |

```mermaid
sequenceDiagram
    participant UI as frontend (LoginScreen)
    participant API as api (session.ts)
    participant APP as application (login)
    participant THR as domain (LoginThrottle)
    participant REP as AccountRepository / SessionRepository
    participant HSH as PasswordHasher

    UI->>API: POST /api/v1/session { email, password }
    API->>API: Zod: cuerpo válido, si no 400 VALIDATION_ERROR
    API->>APP: login({ email, password, ip })
    APP->>THR: check(email normalizado, ip)
    alt bloqueado
        THR-->>APP: bloqueado, quedan N s
        APP-->>API: throttled
        API-->>UI: 429 TOO_MANY_ATTEMPTS, Retry-After: N
    else no bloqueado
        APP->>REP: findByEmail(email)
        APP->>HSH: verify(password, hash o hash ficticio)
        alt cuenta activa y contraseña correcta
            APP->>THR: recordSuccess(email)
            APP->>REP: create(sesión con hash del token)
            APP-->>API: ok(token, perfil)
            API-->>UI: 200 perfil + Set-Cookie
        else no existe, inactiva o contraseña incorrecta
            APP->>THR: recordFailure(email, ip)
            APP-->>API: invalid
            API-->>UI: 401 INVALID_CREDENTIALS
        end
    end
```

- Si el correo no existe, `login` verifica igualmente la contraseña contra un hash ficticio calculado al arrancar con los mismos parámetros, para que el tiempo de respuesta no revele qué correos tienen cuenta. El orden es siempre: verificar y, después, comprobar `active`.
- `requireSession` lee la cookie, llama a `authenticate` y deja el perfil y el hash del token en `res.locals`. Sin cookie, o si `authenticate` no encuentra una sesión válida, responde `401 UNAUTHENTICATED`. Con sesión válida, vuelve a fijar la cookie con otros 30 días (D-58).
- `POST /session` es la única ruta, junto a `GET /health`, que no pasa por `requireSession`. `GET /me` y `DELETE /session` sí.
- **Validación de entradas:** `POST /session` valida con Zod `{ email: string (1 a 254), password: string (1 a 1024) }`. El tope de la contraseña evita calcular el hash de cuerpos enormes. Cada fallo va a `details` como `{ field, code, message }`, con `code` `REQUIRED` (falta o está vacío) o `INVALID` (tipo o longitud). Un error de validación no cuenta como intento fallido.

- **Motivo:** sigue el patrón de D-43 y deja la autenticación como un middleware que los changes siguientes solo tienen que montar.
- **Alternativas descartadas:**
  - Passport o express-session: dependencias y conceptos (estrategias, almacenes) para un único método de acceso que caben en unas decenas de líneas.
  - Comprobar la sesión dentro de cada handler: se repite en cada ruta y es fácil olvidarlo.
- **Riesgos:** una ruta futura montada antes de `requireSession` quedaría abierta. Lo cubre la regla 6.6 (cada endpoint tiene su escenario sin sesión) y G-04.

### D-57: Hash de contraseñas con scrypt de `node:crypto`

`ScryptPasswordHasher` usa `crypto.scrypt` (asíncrono) con N = 2^17, r = 8, p = 1, sal aleatoria de 16 bytes y clave de 64 bytes, y `maxmem` de 256 MiB (el cálculo necesita 128 MiB y el límite por defecto de Node es 32 MiB). El hash se guarda como `scrypt$<N>$<r>$<p>$<sal base64>$<clave base64>`, así que unos parámetros futuros conviven con los actuales. La comparación usa `crypto.timingSafeEqual`.

Los parámetros se inyectan: producción usa los de arriba y los tests, N = 2^10, para no tardar. Un test comprueba que la instancia de producción usa los parámetros de producción.

- **Motivo:** D-40 pide un hash lento con sal y que el algoritmo se justifique aquí. scrypt es un algoritmo de memoria dura que OWASP admite (N = 2^17, r = 8, p = 1 es su configuración mínima), viene en Node y no añade ninguna dependencia.
- **Alternativas descartadas:**
  - `argon2` (Argon2id, la primera opción de OWASP): es un módulo nativo con binarios por plataforma o compilación en la instalación. CI instala con `--ignore-scripts`, y sería la primera dependencia nativa del backend.
  - `bcrypt` o `bcryptjs`: corta las contraseñas a 72 bytes y no es de memoria dura; el primero también es nativo.
  - PBKDF2: no es de memoria dura y necesita cientos de miles de iteraciones para un coste equivalente.
- **Riesgos:** cada cálculo usa 128 MiB. Como `crypto.scrypt` se ejecuta en el pool de libuv (4 hilos por defecto), como mucho hay 4 cálculos a la vez, unos 512 MiB en el peor caso. El límite de intentos (D-59) acota además la frecuencia.

### D-58: Sesión: identificador aleatorio, hash en la base de datos y caducidad deslizante

- **Identificador:** 32 bytes de `crypto.randomBytes`, en base64url. En la base de datos se guarda su SHA-256 en hexadecimal. Un hash rápido basta, porque el identificador tiene 256 bits de entropía y no se puede adivinar.
- **Cookie:** se llama `session`, con `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/` y `Max-Age=2592000` (30 días). Se fija con `res.cookie` de Express y se lee con un análisis propio de la cabecera `Cookie` (solo hace falta una cookie).
- **Caducidad:** una sesión ha caducado si han pasado más de 30 días desde `lastSeenAt` (`isSessionExpired(lastSeenAt, now)` en `domain`). `authenticate` borra la sesión caducada y responde como si no existiera. Con una sesión válida actualiza `lastSeenAt` y la API vuelve a fijar la cookie con otros 30 días. Así, quien usa la aplicación a diario no tiene que volver a entrar.
- **Cierre:** `DELETE /session` borra solo la fila de esa sesión y responde con la cookie vacía y `Max-Age=0`.
- **CSRF:** `SameSite=Lax` impide que otro sitio envíe la cookie en un `POST` o un `DELETE`. Además, la API solo interpreta cuerpos `application/json`, que un formulario de otro sitio no puede enviar sin una petición previa de CORS, y no hay CORS.

- **Motivo:** es lo que fija D-30, con revocación inmediata y sin JavaScript que pueda leer la cookie.
- **Alternativas descartadas:**
  - `cookie-parser`: una dependencia para leer una sola cookie.
  - Guardar el identificador en claro: quien leyera la tabla de sesiones podría entrar como cualquiera.
  - Caducidad fija desde el inicio de sesión: obliga a entrar de nuevo cada 30 días aunque se use a diario (D-24).
  - Actualizar `lastSeenAt` solo cada cierto tiempo: ahorra escrituras que, con 30 personas, no importan.
- **Riesgos:**
  - Una escritura por petición autenticada. Es irrelevante con el volumen previsto (D-41).
  - Las sesiones caducadas que nadie vuelve a usar se quedan en la tabla. No molestan, porque nunca se aceptan, y se pueden limpiar en un change posterior.
  - `Secure` exige HTTPS fuera de `localhost`. Chromium y Firefox aceptan cookies `Secure` en `http://localhost`, que es como se trabaja en desarrollo (Vite) y con `npm start`; la tarea `[MANUAL]` lo comprueba en Edge. Un despliegue real necesitará HTTPS, que ya estaba fuera del alcance.

### D-59: Límite de intentos en la memoria del proceso

`LoginThrottle` es una clase de `domain` sin entrada ni salida: recibe el `Clock` y guarda en dos `Map` los fallos por correo normalizado y por IP.

| Clave | Umbral | Ventana | Bloqueo |
|---|---|---|---|
| Correo normalizado | 5 fallos | 15 min desde el primer fallo de la ventana | 15 min desde el quinto fallo |
| IP (`req.ip`) | 20 fallos | 15 min desde el primer fallo de la ventana | 15 min desde el vigésimo fallo |

- `check(email, ip)` devuelve si alguna de las dos claves está bloqueada y cuántos segundos quedan (el mayor de los dos). La API los manda, redondeados hacia arriba, en `Retry-After`.
- `recordFailure(email, ip)` suma un fallo a las dos claves. `recordSuccess(email)` borra el contador del correo, pero no el de la IP: un acierto no debe dar 20 intentos más a quien prueba muchos correos.
- Mientras una clave está bloqueada, los intentos no llegan a comprobar la contraseña, así que no suman fallos ni alargan el bloqueo.
- Las entradas vencidas se borran cuando se consultan, y cada cierto número de llamadas se recorre el mapa entero para que no crezca sin límite.
- `req.ip` es la dirección del socket, porque Express no confía en `X-Forwarded-For` por defecto y aquí no se activa `trust proxy`.

- **Motivo:** cumple RK-09 y S-01-G3 con la opción que eligió la persona. Al estar en `domain` con el reloj inyectado, las ventanas se prueban sin esperar.
- **Alternativas descartadas:**
  - `express-rate-limit`: limita peticiones, no fallos, y no permite que un acierto ponga a cero el contador de un correo sin código propio igualmente.
  - Guardarlo en PostgreSQL: lo descartó la persona (otra tabla y otra migración para un MVP de un solo proceso).
- **Riesgos:**
  - Al reiniciar el servidor, los contadores vuelven a cero. Aceptado por la persona.
  - Cualquiera que conozca el correo de alguien puede bloquear su acceso durante 15 minutos. Es el precio de frenar ataques dirigidos a una cuenta. El bloqueo por correo dura poco y no afecta a sus sesiones abiertas.
  - Detrás de un proxy, todas las peticiones tendrían la misma IP. No hay proxy (despliegue fuera del alcance); si llega, ese change configura `trust proxy`.

### D-60: Comando de instalación `npm run setup`

`src/backend/setup.ts` es la raíz de composición del comando, como `main.ts` lo es del servidor. Desde la raíz, `npm run setup` ejecuta `npm run setup -w src/backend --`, y el paquete, `tsx --env-file-if-exists=../../.env setup.ts`.

| Variable | Obligatoria | Validación |
|---|---|---|
| `DATABASE_URL`, `APP_TIMEZONE` | Como en `loadConfig` (D-44) | Se reutiliza `loadConfig` |
| `SETUP_MANAGER1_NAME`, `SETUP_MANAGER2_NAME` | Sí | De 1 a 100 caracteres, sin espacios a los lados |
| `SETUP_MANAGER1_EMAIL`, `SETUP_MANAGER2_EMAIL` | Sí | Formato de correo; los dos distintos una vez normalizados |
| `SETUP_MANAGER1_PASSWORD`, `SETUP_MANAGER2_PASSWORD` | Sí | Al menos `PASSWORD_MIN_LENGTH` (12) caracteres |
| `SETUP_START_MONTH` | No | `AAAA-MM`, el mes en curso o el anterior en `APP_TIMEZONE` |

- `loadSetupConfig(env)` (infraestructura, pura) valida el formato con Zod y lanza `ConfigError` con los nombres de las variables y un motivo, nunca con su valor. Importa `PASSWORD_MIN_LENGTH` de `domain`.
- `createInstall` (aplicación) comprueba que los correos son distintos, resuelve el mes de inicio con `resolveStartMonth(solicitado, clock.now(), zona)`, calcula los dos hashes y llama a `InstallationRepository.install`.
- `install` hace en una transacción: si existe alguna cuenta, devuelve `already-installed`; si no, crea la fila de `Installation` (clave fija 1) y las dos cuentas (`MANAGER`, activas, `mustChangePassword = true`). Si dos instalaciones coinciden, la segunda viola la clave primaria de `Installation` y también devuelve `already-installed`.
- **Salida:** con éxito, nombra a los dos responsables con sus correos y el mes de inicio, recuerda que deberán cambiar la contraseña temporal al entrar y pide borrar las variables `SETUP_*_PASSWORD` del `.env`. Nunca escribe una contraseña.
- **Códigos de salida:** 0 si instala; 1 si la configuración o los datos no son válidos, o ante un error inesperado; 2 si la instalación ya está hecha.
- **Modo `--check`** (`npm run setup -- --check`), para `npm run dev` (D-61): solo necesita `DATABASE_URL`. Sale con 0 si existe alguna cuenta, con 3 si no existe ninguna y con 1 si no ha podido comprobarlo. No escribe nada en la base de datos.
- `tsconfig.json` y `tsconfig.build.json` incluyen `setup.ts`. Como `main.ts`, queda fuera de las reglas de capas.

- **Motivo:** cumple RF-23, D-38 y S-01-G1. El comando se prueba como el arranque del servidor: la lógica en funciones puras y servicios con puertos falsos, y el proceso solo para los códigos de salida y los mensajes.
- **Alternativas descartadas:**
  - Un `prisma db seed`: Prisma lo asocia a datos de prueba y lo ejecuta en `migrate reset`, justo lo que no debe pasar con cuentas reales.
  - Leer los datos con preguntas interactivas: no se puede automatizar y no encaja con D-38.
  - Un fichero de datos en el repositorio: secretos versionados (descartado en D-38).
- **Riesgos:**
  - Las contraseñas temporales quedan en el `.env` de quien instala. La salida pide borrarlas, y D-27 obliga a cambiarlas en el primer acceso.
  - El comando se ejecuta con `tsx`, que es una dependencia de desarrollo. Basta mientras no haya despliegue; `tsconfig.build.json` lo compila igualmente a `dist/setup.js`.

### D-61: Aviso de instalación pendiente en `npm run dev`

El paso 6 de `scripts/dev.mjs` deja de ser una lista vacía y pasa a ser una función exportada, `installationNotice({ npm, run })`. Ejecuta `npm run setup -- --check` sin mostrar su salida y devuelve:

| Código de salida | Resultado |
|---|---|
| 0 | Ningún aviso |
| 3 | `MESSAGES.installPending`: no hay ninguna cuenta; explica que hay que definir las variables `SETUP_*` en `.env` (ver `.env.example`) y ejecutar `npm run setup` en otra terminal |
| Cualquier otro | `MESSAGES.installCheckFailed`: no se ha podido comprobar si la instalación está hecha |

En los tres casos, `npm run dev` continúa y arranca la API y la interfaz. Nunca ejecuta la instalación.

- **Motivo:** cumple lo que D-54 dejó preparado y la sub-issue #20. Reutiliza el comando de instalación, así que `dev.mjs` sigue sin leer `.env` ni hablar con la base de datos, y no gana dependencias.
- **Alternativas descartadas:**
  - Consultar la base de datos desde `dev.mjs`: necesitaría el cliente de Prisma o `pg` en el harness y leer `DATABASE_URL`.
  - Que la API avise al arrancar: el aviso quedaría mezclado con la salida `[api]` y no llegaría a quien usa `npm start`.
  - Ejecutar la instalación desde `npm run dev`: lo prohíbe la sub-issue (avisa, no instala).
- **Riesgos:** la comprobación añade un arranque de `tsx` (1 o 2 segundos) a `npm run dev`. Se acepta.

### D-62: Reloj inyectado y meses en la zona de la instalación

- `Clock` es un puerto de `domain`; `SystemClock` (infraestructura) devuelve `new Date()`. Los tests usan un reloj fijo que se puede avanzar.
- `monthOf(instante, zona)` en `domain/calendar.ts` usa `Intl.DateTimeFormat` con `timeZone` para obtener el año y el mes locales y devuelve `AAAA-MM`. `previousMonth("2026-01")` devuelve `"2025-12"`. `Intl` es parte del lenguaje, así que `domain` no importa nada.
- `resolveStartMonth` acepta el valor solicitado solo si coincide con `monthOf(ahora)` o con el mes anterior.

- **Motivo:** regla 6.5 y D-29. Es la base que reutilizarán las reglas de fechas de S-02 y S-07.
- **Alternativas descartadas:** una librería de fechas (date-fns-tz, Luxon): para el mes de un instante en una zona basta `Intl`, y añadiría una dependencia.
- **Riesgos:** un cálculo de mes erróneo en los bordes. Lo cubren los tests de G-05 con instantes en los cambios de mes y de año en `Europe/Madrid`.

### D-63: Tests de integración en un esquema propio de PostgreSQL

Los tests de integración nuevos (repositorios de cuentas, sesiones e instalación) borran y crean datos. Para no tocar nunca la base de datos de desarrollo:

- Un `globalSetup` de `vitest.integration.config.ts` crea un esquema `it_<marca de tiempo>`, aplica en él las migraciones con `prisma migrate deploy` (con `?schema=` en la URL) y lo borra al terminar con `DROP SCHEMA … CASCADE`.
- Los tests crean el cliente con `createPrismaClient(url, { schema })`. `createPrismaClient` gana un segundo parámetro opcional que pasa a `PrismaPg`.
- Cada test vacía las tablas de su esquema antes de empezar.
- Como en el bootstrap, sin `DATABASE_URL` los tests fallan; no se saltan.

- **Motivo:** con la base de datos del `.env`, ejecutar `npm run test:integration` borraría la instalación real de quien desarrolla.
- **Alternativas descartadas:**
  - Vaciar las tablas de la base de datos de desarrollo: destruye datos de la persona.
  - Una segunda base de datos en docker-compose: otro servicio que mantener y otra variable en `.env`.
  - Envolver cada test en una transacción que se deshace: no sirve para probar la instalación concurrente, que necesita dos transacciones reales.
- **Riesgos:** si el proceso muere a mitad, queda un esquema `it_*` huérfano. No afecta a nada y el siguiente `globalSetup` borra los que tengan más de un día.

### D-64: Interfaz: estado de sesión sin router y primer formulario

- `App` es una pequeña máquina de estados: `checking` → `unavailable` (health falla) o `loading-session` → `login` (`GET /me` responde `401`) o `home` (`200`). Si `GET /me` falla por red o por `5xx`, también pasa a `unavailable`.
- `LoginScreen` usa `react-hook-form` con `zodResolver` (stack de `config.yaml`). Valida que el correo esté escrito y tenga formato de correo y que la contraseña esté escrita, con mensajes en español en cada campo. Con `401` muestra «El correo o la contraseña no son correctos.»; con `429`, «Demasiados intentos fallidos. Vuelve a intentarlo dentro de N minutos.», donde N es `Retry-After` dividido entre 60 y redondeado hacia arriba (como mínimo 1). Mientras envía, el botón queda desactivado para evitar el doble envío.
- `HomeScreen` muestra «Hola, <nombre>», el rol («Responsable» o «Miembro»), el aviso de contraseña temporal si `mustChangePassword` y el botón «Cerrar sesión». Con `204` o `401` vuelve a `login`.
- `app/api/client.ts` añade `getProfile`, `login` y `logout`, que devuelven resultados con tipo (`{ kind: "ok", profile }`, `{ kind: "invalid-credentials" }`, `{ kind: "throttled", retryAfterSeconds }`, `{ kind: "unauthenticated" }`, `{ kind: "unavailable" }`), así que las pantallas nunca leen códigos HTTP.
- El CSS añade estilos de formulario pensados primero para el móvil: campos y botón al 100 % del contenedor, con un área táctil de al menos 44 px.

- **Motivo:** dos pantallas que dependen de si hay sesión no son navegación; un router llegará con la primera pantalla que tenga dirección propia (S-02). El formulario es el primero del proyecto y fija cómo se usarán `react-hook-form` y Zod en la interfaz.
- **Alternativas descartadas:**
  - React Router ya: no hay direcciones que mantener todavía (D-49).
  - Un formulario con `useState` y validación a mano: sería una segunda forma de hacer formularios, distinta de la que fija el stack.
- **Riesgos:** al llegar el router, `App` tendrá que reorganizarse. El cambio es pequeño, porque las pantallas no dependen de cómo se elige cuál mostrar.

### Dependencias nuevas

Todas existen en npm con ese nombre exacto y esa versión (comprobado con `npm view` el 2026-12-08), con licencia MIT, permitida por el dependency review. Se instalan con versión exacta en `src/frontend` (`.npmrc` ya tiene `save-exact=true`). El backend no añade ninguna.

| Paquete | Versión | Tipo | Para qué | Alternativa descartada | Mantenimiento | Licencia |
|---|---|---|---|---|---|---|
| `react-hook-form` | 7.93.0 | dependencia | Formularios (stack de `config.yaml`); es la versión `latest` y admite React 19 | `useState` con validación a mano (D-64) | Proyecto react-hook-form, activo | MIT |
| `@hookform/resolvers` | 7.0.12 | dependencia | Conecta el esquema de Zod con el formulario (stack); admite `zod` 4 y `react-hook-form` ≥ 7.55 | Validar dentro de `onSubmit` (duplica la lógica de errores por campo) | Proyecto react-hook-form, activo | MIT |
| `zod` | 4.6.7 | dependencia | Esquemas de validación de los formularios (stack); la misma versión que el backend, así que npm instala una sola copia | Otra librería de esquemas (sería una segunda forma de validar) | Activo | MIT |
| `@testing-library/user-event` | 14.6.14 | desarrollo | Simula escribir y pulsar en los tests de formularios como lo hace una persona | `fireEvent` (dispara eventos sueltos, sin el foco ni la secuencia real de teclas) | Testing Library, activo | MIT |

### Puntos de test

| Comportamiento (spec) | Punto de test | Cómo se observa |
|---|---|---|
| Mes de inicio y zona horaria | Dominio: `resolveStartMonth` y `monthOf` con instantes fijos | Mes en curso por defecto; mes anterior aceptado; `2026-10`, `2027-01` y `diciembre` rechazados; 2026-11-30T23:30Z es `2026-12` en Madrid; cambio de año (enero acepta diciembre del año anterior) |
| Instalación inicial | Aplicación: `createInstall` con repositorio y reloj falsos y el hasher real con parámetros baratos | Dos responsables activos con contraseña temporal; correos repetidos sin distinguir mayúsculas rechazados sin llamar al repositorio; `already-installed` se propaga; los datos guardados no contienen las contraseñas y los dos hashes son distintos |
| La instalación solo funciona sin cuentas | Integración: `PrismaInstallationRepository` en su esquema (D-63) | Instala en vacío; con cuentas devuelve `already-installed` sin cambiar nada; dos `install` en paralelo dejan una sola instalación y dos cuentas |
| Datos de la instalación validados | Infraestructura: `loadSetupConfig` (pura) | Cada variable que falta, nombre vacío o largo, correo mal formado y contraseña de 11 caracteres; el mensaje nombra la variable y nunca contiene el valor |
| Comando de instalación | Proceso: `tsx setup.ts` con entorno controlado, como `startup.test.ts` | Con configuración no válida, código 1 y el mensaje sin contraseñas, sin conectar a la base de datos. El camino completo (código 0 y 2, salida sin contraseñas) se comprueba con la base de datos en la tarea `[MANUAL]` |
| Inicio de sesión y credenciales rechazadas | Aplicación: `createLogin` con repositorios falsos; endpoint con supertest sobre `createApp` y los servicios reales con repositorios en memoria | `200` con perfil y cookie; correo con mayúsculas y espacios; mismo cuerpo `401` para contraseña incorrecta, correo desconocido y cuenta desactivada; `400` con detalle de `password`; el hasher se llama también con un correo desconocido |
| Cookie de sesión protegida | Endpoint | Atributos de `Set-Cookie`; el repositorio en memoria guarda el SHA-256 y no el valor; el valor no contiene el correo ni el `id` |
| Operaciones que exigen sesión y perfil | Endpoint | `GET /me` sin cookie y con cookie inventada responde `401 UNAUTHENTICATED`; con sesión, `200` con el perfil sin hash |
| Caducidad de la sesión | Aplicación: `createAuthenticate` con reloj fijo; endpoint para la renovación de la cookie | 29 días: válida y `lastSeenAt` actualizado; 30 días y 1 minuto: no válida y borrada |
| Cierre de sesión | Endpoint | `204`, cookie borrada, la misma cookie da después `401`; otra sesión de la misma persona sigue valiendo; sin cookie, `401` |
| Límite de intentos | Dominio: `LoginThrottle` con reloj fijo; aplicación: `createLogin`; endpoint para `429` y `Retry-After` | 4 fallos no bloquean y un acierto los pone a cero; el sexto intento tras 5 fallos responde `429` aunque la contraseña sea correcta; a los 15 minutos vuelve a entrar; correo desconocido igual; 20 fallos por IP bloquean esa IP y no otra |
| Contraseñas guardadas como hash | Infraestructura: `ScryptPasswordHasher` | `verify` acepta la correcta y rechaza otra; dos `hash` de la misma contraseña difieren; formato `scrypt$…`; la instancia de producción usa N = 2^17 |
| Persistencia de cuentas y sesiones | Integración: repositorios de Prisma en su esquema (D-63) | Correo único; crear, buscar, actualizar `lastSeenAt` y borrar sesiones; la fila guarda el hash y no el identificador |
| Pantallas de acceso, de inicio y de disponibilidad | Componentes con Testing Library, user-event y `fetch` simulado | Los escenarios de las pantallas: campos vacíos sin llamada a la API, `401`, `429` con 10 minutos, entrada, vuelta con sesión, aviso temporal, salida con `204` y `401`, servicio no disponible |
| Pantallas en móvil y escritorio | `[MANUAL]` | A 360 px y en escritorio, sin desplazamiento horizontal. Lo hace la persona, o el agente con el MCP de Playwright si la persona lo autoriza |
| Aviso de instalación pendiente | Harness: `scripts/dev.test.mjs` con `run` falso | Código 3 da el aviso con `npm run setup`; 0 no da aviso; otro código da el aviso de comprobación fallida; en los tres casos arrancan los servicios; se llama a `setup -- --check` después de las migraciones |

**Permisos (regla 6.6 y G-04).** `POST /api/v1/session` es pública por diseño, con su escenario sin sesión. `GET /api/v1/me` y `DELETE /api/v1/session` exigen sesión y tienen su escenario sin sesión. Ninguna de las tres depende del rol ni de la autoría, y las tres son justo las que la regla de contraseña temporal deja pasar, así que el `403` de G-04 empieza en `add-password-change`.

**Determinismo.** Ningún test unitario, de servicio ni de endpoint lee el reloj real ni sale a la red: el reloj se inyecta y supertest escucha en `localhost`. Los tests de proceso no conectan con la base de datos, porque la configuración se valida antes.

### Comandos de producto

| Comando | Qué hace |
|---|---|
| `npm run setup` | Nuevo. Instala: crea los dos primeros responsables con contraseña temporal y fija el mes de inicio, a partir de las variables `SETUP_*` del `.env`. Se niega si ya hay alguna cuenta. |

Se documenta en `AGENTS.md` (*Commands*) y en el `README.md`, junto con las variables de `.env.example` (S-01-G4).

## Risks / Trade-offs

- [El límite de intentos se pierde al reiniciar y no se comparte entre procesos] → Aceptado por la persona para el MVP de un solo proceso (D-59).
- [Cualquiera que conozca un correo puede bloquear su inicio de sesión 15 minutos] → El bloqueo es corto, no cierra las sesiones abiertas y es el precio de frenar ataques dirigidos (D-59).
- [La cookie `Secure` depende de que el navegador trate `localhost` como origen seguro] → Chromium y Firefox lo hacen; la tarea `[MANUAL]` lo comprueba en Edge. Fuera de `localhost` hará falta HTTPS (D-58).
- [scrypt usa 128 MiB por cálculo] → Como mucho 4 a la vez por el pool de libuv, y el límite de intentos acota la frecuencia (D-57).
- [Las contraseñas temporales quedan en el `.env` de quien instala] → La salida del comando pide borrarlas, y D-27 obliga a cambiarlas en el primer acceso (D-60).
- [Una ruta futura podría quedar fuera de `requireSession`] → Regla 6.6 y G-04: cada endpoint tiene su escenario sin sesión.
- [El cambio toca el harness (`scripts/dev.mjs`) en una PR de producto] → Es ruta de `CODEOWNERS` y lleva sus tests en `scripts/dev.test.mjs`.

## Migration Plan

Primera migración con datos: `add_accounts_sessions_installation`, que solo crea tablas. No hay datos previos que transformar. La vuelta atrás es revertir la PR y, en una base de datos local, borrar las tablas con `prisma migrate reset` (solo en desarrollo).

## Open Questions

Ninguna. Los dos huecos de las fuentes se resolvieron con la persona antes de escribir este diseño: el límite de intentos (por correo y por origen, `429 TOO_MANY_ATTEMPTS`, en memoria) y los meses de inicio admitidos (el mes en curso o el anterior).

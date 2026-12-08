# Design

## Context

El motivo está en `proposal.md` (*Why*) y el comportamiento, en `specs/accounts/spec.md`. Aquí se explica cómo se construye.

Lo que deja `add-installation-and-login` y da forma a este diseño (todas las rutas, relativas a `src/backend/` salvo que se diga otra cosa):

- **Sesión (D-56, D-58):** `api/require-session.ts` lee la cookie, llama a `authenticate`, renueva la cookie y deja `{ profile, tokenHash }` en `res.locals.session`. Se monta en cada ruta protegida, así que una ruta desconocida sigue respondiendo `404`. `createApp` crea una sola instancia y la pasa a `sessionRouter` y `meRouter`.
- **Cuentas:** `domain/accounts.ts` tiene `PASSWORD_MIN_LENGTH = 12`, los puertos `AccountRepository` (`findByEmail`, `findById`) y `PasswordHasher`. El perfil ya incluye `mustChangePassword`, que `authenticate` lee de la cuenta en cada petición.
- **Hash (D-57):** `ScryptPasswordHasher`, con parámetros baratos en los tests.
- **Límite de intentos (D-59):** `domain/login-throttle.ts`, una clase sin entrada ni salida con el reloj inyectado y dos mapas (correo e IP) con la misma lógica de ventana y bloqueo.
- **Validación (D-56):** `api/validation.ts` traduce un error de Zod a `400 VALIDATION_ERROR` con detalles `{ field, code, message }`, hoy con los códigos `REQUIRED` e `INVALID`.
- **Interfaz (D-64):** `App` elige la pantalla con una pequeña máquina de estados, sin router; `LoginScreen` fija cómo se usan `react-hook-form` y `zodResolver`; `app/api/client.ts` devuelve resultados con tipo.
- **Esquema de datos:** `User` ya tiene `passwordHash` y `mustChangePassword`, y `Session` tiene `userId` con índice. Este change no toca el esquema.

Decisiones de `02-solution.md` que aplica este change: D-27, D-30 (cambiar la contraseña cierra las demás sesiones), D-37, D-39 y D-40, más la regla 6.6 (permisos en cada endpoint), G-04 y los riesgos RK-09 y RK-11. Las decisiones propias continúan la numeración a partir de D-65.

## Goals / Non-Goals

**Goals:**

- Que la regla de la contraseña temporal proteja por defecto toda ruta que llegue después, sin que cada change tenga que acordarse de montarla.
- Que cambiar la contraseña y cerrar las demás sesiones ocurra a la vez o no ocurra.
- Un único mecanismo de límite de intentos para el inicio de sesión y para el cambio de contraseña.

**Non-Goals:**

- Restablecer la contraseña de otra persona (S-05). El método de persistencia de D-67 se diseña para que `add-password-reset` lo amplíe, pero no se implementa aquí.
- Avisar a la persona de que sus otras sesiones se han cerrado: simplemente dejan de valer y piden entrar de nuevo.

## Decisions

### D-65: La contraseña temporal se bloquea por defecto en `requireSession`

`requireSession(authenticate, options?)` gana una opción `allowTemporaryPassword` (por defecto `false`). Tras validar la sesión, si `profile.mustChangePassword` es `true` y la opción no está activa, responde `403 PASSWORD_CHANGE_REQUIRED` («Tienes que cambiar tu contraseña temporal antes de seguir.») y no llama a `next()`. El `401` se decide antes, así que sin sesión válida manda el `401`.

`createApp` crea dos instancias:

| Instancia | Opción | Rutas |
|---|---|---|
| `requireSession` | por defecto | Todas las rutas protegidas que lleguen a partir de S-02 |
| `requireSessionAllowingTemporaryPassword` | `allowTemporaryPassword: true` | Solo `GET /me`, `PUT /me/password` y `DELETE /session` |

`meRouter` y `sessionRouter` reciben la segunda; el nuevo router de la contraseña también. `ErrorCode` gana `PASSWORD_CHANGE_REQUIRED`.

- **Motivo:** D-27 y S-01-G2. Con el bloqueo por defecto, una ruta nueva montada con `requireSession` queda protegida sin hacer nada; dejar pasar a alguien con contraseña temporal exige escribirlo a propósito, y solo se hace en las tres rutas de la lista.
- **Alternativas descartadas:**
  - Un segundo middleware `requirePasswordChanged` que cada ruta monta detrás de `requireSession`: hay que acordarse en cada ruta, y olvidarlo deja la ruta abierta sin que falle nada.
  - Un middleware global en `/api/v1` con una lista de rutas permitidas: compara rutas como texto, se ejecuta también en rutas que no existen (que responderían `403` en vez de `404`) y se separa de la definición de cada ruta.
- **Riesgos:** hoy no existe ninguna ruta que la regla bloquee. Se prueba con una ruta de prueba montada en una app de Express mínima en el test (ver *Puntos de test*), y cada change posterior prueba su propio `403` con contraseña temporal (G-04).

### D-66: Flujo del cambio de contraseña y validación por capas

Piezas nuevas (rutas relativas a `src/backend/`):

| Capa | Piezas |
|---|---|
| `domain/` | `accounts.ts`: regla `checkNewPassword(currentPassword, newPassword)` que devuelve `"TOO_SHORT"`, `"SAME_AS_CURRENT"` o `null`; método `changePassword` en `AccountRepository` (D-67). `failure-limiter.ts` (D-68) |
| `application/` | `change-password.ts` (`createChangePassword`) |
| `infrastructure/` | `PrismaAccountRepository.changePassword` (D-67) |
| `api/` | `me-password.ts` (`PUT /me/password`); códigos `PASSWORD_CHANGE_REQUIRED` e `INVALID_CURRENT_PASSWORD` en `errors.ts`; códigos `TOO_SHORT` y `SAME_AS_CURRENT` en `FieldError` de `validation.ts` |
| Raíz | `main.ts` cablea el servicio y su limitador |

```mermaid
sequenceDiagram
    participant UI as frontend (ChangePasswordScreen)
    participant MW as api (requireSession, permite temporal)
    participant API as api (me-password.ts)
    participant APP as application (changePassword)
    participant LIM as domain (FailureLimiter)
    participant REP as AccountRepository
    participant HSH as PasswordHasher

    UI->>MW: PUT /api/v1/me/password { currentPassword, newPassword }
    MW->>MW: sesión válida, si no 401 UNAUTHENTICATED
    MW->>API: perfil y tokenHash en res.locals
    API->>API: Zod: forma del cuerpo, si no 400 (REQUIRED / INVALID)
    API->>APP: changePassword({ userId, tokenHash, currentPassword, newPassword })
    APP->>APP: checkNewPassword, si falla invalid-new-password
    APP->>LIM: check(userId)
    alt bloqueado
        APP-->>API: throttled, quedan N s
        API-->>UI: 429 TOO_MANY_ATTEMPTS, Retry-After: N
    else no bloqueado
        APP->>REP: findById(userId)
        APP->>HSH: verify(currentPassword, passwordHash)
        alt actual incorrecta
            APP->>LIM: recordFailure(userId)
            APP-->>API: invalid-current-password
            API-->>UI: 403 INVALID_CURRENT_PASSWORD
        else actual correcta
            APP->>LIM: recordSuccess(userId)
            APP->>HSH: hash(newPassword)
            APP->>REP: changePassword({ userId, passwordHash, keepTokenHash })
            APP-->>API: ok
            API-->>UI: 204 (la cookie renovada se mantiene)
        end
    end
```

- **Forma del cuerpo (API, Zod):** `{ currentPassword: string (1 a 1024), newPassword: string (1 a 1024) }`, con los mensajes «Escribe tu contraseña actual.» y «Escribe la nueva contraseña.» para `REQUIRED`. El tope de 1024 es el mismo del inicio de sesión: evita calcular el hash de cuerpos enormes.
- **Política (domain):** `checkNewPassword` aplica D-40 (`PASSWORD_MIN_LENGTH`) y compara la nueva con la actual **como texto, tal como llegan**. Si la actual es correcta, ser igual al texto enviado es ser igual a la contraseña actual. Si la actual es incorrecta, la respuesta es `400` en lugar de `403`, lo que no revela nada (las dos cadenas las ha enviado quien llama). Así no hace falta calcular ningún hash para esta regla, y la interfaz puede aplicar exactamente la misma comprobación antes de enviar. La longitud se cuenta en caracteres de JavaScript (`length`), como en la instalación.
- **Orden:** forma → política → límite → verificación. Un error de validación no cuenta como intento fallido ni consulta el límite, igual que en el inicio de sesión (D-56).
- **Resultado del servicio:** `{ kind: "ok" } | { kind: "invalid-new-password", reason } | { kind: "invalid-current-password" } | { kind: "throttled", retryAfterSeconds }`. La API traduce `invalid-new-password` a `400 VALIDATION_ERROR` con el detalle `{ field: "newPassword", code: reason, message }`, con los mensajes «La nueva contraseña necesita al menos 12 caracteres.» y «La nueva contraseña debe ser distinta de la actual.».
- **Respuesta `204`:** la sesión actual sigue valiendo y `requireSession` ya ha renovado su cookie. La interfaz sabe que `mustChangePassword` pasa a `false` sin otra petición.

- **Motivo:** sigue el patrón de D-43 y de `POST /session`. La regla de la política vive en `domain` porque es del negocio (D-40) y la reutilizarán `add-account-management` y `add-password-reset` para las contraseñas temporales.
- **Alternativas descartadas:**
  - Comprobar «distinta de la actual» con `hasher.verify(newPassword, passwordHash)`: un segundo cálculo de scrypt (128 MiB) por petición para el mismo resultado.
  - Responder `200` con el perfil: la interfaz ya conoce el único dato que cambia.
  - Meter la política en el esquema de Zod de la API: la regla quedaría en la capa HTTP y no la podrían reutilizar los servicios de S-05.
- **Riesgos:** el código `INVALID` de `FieldError` sigue cubriendo tipo y longitud máxima; los dos códigos nuevos son solo para `newPassword`. Se documentan en el comentario del tipo.

### D-67: Cambiar la contraseña y cerrar las demás sesiones en una transacción

`AccountRepository` gana:

```ts
changePassword(input: { userId: string; passwordHash: string; keepTokenHash: string }): Promise<void>;
```

`PrismaAccountRepository` lo implementa con `prisma.$transaction([...])`: actualiza `passwordHash` y pone `mustChangePassword` a `false` en `users`, y borra de `sessions` las filas con ese `userId` y un `tokenHash` distinto de `keepTokenHash`. El repositorio en memoria de los tests hace lo mismo sobre `InMemoryStore`.

- **Motivo:** D-30. Si se cambiara la contraseña y después, en otra llamada, se borraran las sesiones, un fallo entre las dos dejaría la contraseña cambiada con las sesiones antiguas abiertas, justo lo que la persona quería cortar (RK-11).
- **Alternativas descartadas:**
  - Dos puertos, `AccountRepository.updatePassword` y `SessionRepository.deleteOthers`: no son atómicos.
  - Un puerto de unidad de trabajo que abra transacciones desde `application`: más abstracción para una sola operación, y el patrón no existe todavía en el repositorio.
- **Riesgos:**
  - `AccountRepository` escribe en la tabla de sesiones. Se acepta y se documenta en el comentario del método: es la operación de negocio «cambiar la contraseña», que por D-30 incluye cerrar sesiones. `add-password-reset` podrá ampliarlo con `keepTokenHash` opcional (sin él, borra todas).
  - Si la cuenta se borrara entre la verificación y la transacción, `update` fallaría. Las cuentas nunca se borran (D-23).

### D-68: Un limitador de fallos común para el inicio de sesión y el cambio de contraseña

Se extrae de `LoginThrottle` la lógica de un mapa con una clave y unos límites a `domain/failure-limiter.ts`:

```ts
class FailureLimiter {
  constructor(clock: Clock, limits: ThrottleLimits);
  check(key: string): ThrottleCheck;
  recordFailure(key: string): void;
  recordSuccess(key: string): void;
  size(): number;
}
```

- `LoginThrottle` pasa a componer dos `FailureLimiter` (correo e IP) sin cambiar su interfaz pública ni su comportamiento: sus tests actuales siguen pasando sin tocarlos.
- El cambio de contraseña usa una instancia propia, con `PASSWORD_CHANGE_LIMITS = { threshold: 5, windowMs: 15 min, blockMs: 15 min }` y el `id` de la cuenta como clave, separada de la del inicio de sesión (decidido por la persona). Vive en la memoria del proceso, como la del inicio de sesión (D-59).
- `ThrottleLimits` y `ThrottleCheck` se mueven a `failure-limiter.ts`, y `login-throttle.ts` los reexporta.

- **Motivo:** RK-09 y la decisión de la persona. Una sola implementación de ventana, bloqueo y limpieza, probada una vez con el reloj fijo.
- **Alternativas descartadas:**
  - Copiar `LoginThrottle` en un `PasswordChangeThrottle`: dos copias de la misma lógica (regla de *tasks*: no añadir una segunda forma de hacer lo mismo).
  - Añadir un tercer mapa a `LoginThrottle`: mezcla dos límites con semánticas distintas (el acierto del inicio de sesión no limpia la IP) en una clase con nombre de otra cosa.
  - Usar el correo como clave: el `id` es lo que deja la sesión en la petición y no depende de cómo se escriba el correo.
- **Riesgos:** la extracción toca código ya validado. La cubren los tests de `LoginThrottle`, que no cambian, y los nuevos de `FailureLimiter`.

### D-69: Interfaz: pantalla de cambio de contraseña, obligatoria o voluntaria

`App` añade un estado a la máquina de D-64:

```mermaid
stateDiagram-v2
    [*] --> checking
    checking --> unavailable: health falla o /me 5xx
    checking --> login: /me 401
    checking --> changeRequired: /me 200 y mustChangePassword
    checking --> home: /me 200
    login --> changeRequired: entrar con contraseña temporal
    login --> home: entrar
    changeRequired --> home: 204 (aviso «Tu contraseña se ha cambiado.»)
    changeRequired --> login: Cerrar sesión o 401
    home --> changeVoluntary: Cambiar contraseña
    changeVoluntary --> home: Cancelar, o 204 con el aviso
    changeVoluntary --> login: 401
    home --> login: Cerrar sesión
```

- **`ChangePasswordScreen`** (`app/ChangePasswordScreen.tsx`) recibe `mode: "required" | "voluntary"`. Usa `react-hook-form` con `zodResolver`, con un esquema que aplica las mismas reglas que la API (al menos 12 caracteres y distinta de la actual) más «las dos nuevas coinciden», que solo comprueba la interfaz. Los campos usan `type="password"` y `autoComplete` `current-password` y `new-password`, para que los gestores de contraseñas los reconozcan.
  - `required`: muestra el aviso de contraseña temporal y el botón «Cerrar sesión»; no muestra «Cancelar».
  - `voluntary`: muestra «Cancelar», que vuelve al inicio sin llamar a la API.
  - El botón «Cambiar contraseña» queda desactivado mientras envía.
- **Cliente:** `app/api/client.ts` añade `changePassword({ currentPassword, newPassword })`, con los resultados `ok`, `invalid-current-password`, `invalid-new-password` (con `reason`: `TOO_SHORT`, `SAME_AS_CURRENT` u otro), `throttled` (con `retryAfterSeconds`), `unauthenticated` y `unavailable`. La pantalla elige sus propios mensajes por el código, nunca muestra el texto de la API (D-37).
- **`HomeScreen`:** pierde el aviso de contraseña temporal, gana el botón «Cambiar contraseña» y recibe un aviso opcional para mostrar «Tu contraseña se ha cambiado.» tras volver de un cambio.
- **Código compartido (REFACTOR):** el mensaje «Demasiados intentos fallidos. Vuelve a intentarlo dentro de N minutos.» sale de `LoginScreen` a `app/messages.ts` como `tooManyAttemptsMessage(seconds)`, y el botón «Cerrar sesión» con su manejo de `204`, `401` y fallo de red sale de `HomeScreen` a un componente `LogoutButton`, que usan las dos pantallas.

- **Motivo:** D-27 obliga a cambiar la contraseña antes de hacer nada más, y en la interfaz eso es no llegar a la pantalla de inicio. Repetir la nueva contraseña evita quedarse fuera por una errata, que sin recuperación por correo (D-22) obligaría a pedir a un responsable que la restablezca.
- **Alternativas descartadas:**
  - Dejar la pantalla de inicio con el aviso y un enlace al cambio: la persona podría ignorarlo y, cuando llegue S-02, cada pantalla tendría que manejar el `403 PASSWORD_CHANGE_REQUIRED`.
  - React Router: siguen sin hacer falta direcciones propias (D-64); llegará con S-02.
  - No pedir la nueva contraseña dos veces: más rápido, pero una errata deja a la persona fuera.
- **Riesgos:** las pantallas de S-02 en adelante solo se alcanzan desde `home`, así que no verán un `403 PASSWORD_CHANGE_REQUIRED` salvo que la contraseña pase a temporal con la sesión abierta (restablecimiento en S-05, que además cierra las sesiones). Si llega a pasar, el cliente lo trataría como `unavailable`; `add-password-reset` revisará ese caso.

### Puntos de test

| Comportamiento (spec) | Punto de test | Cómo se observa |
|---|---|---|
| Política de la nueva contraseña | Dominio: `checkNewPassword` | 11 caracteres da `TOO_SHORT`; 12 da `null`; `solominusculas` da `null`; igual a la actual da `SAME_AS_CURRENT` |
| Límite de intentos (común) | Dominio: `FailureLimiter` con reloj fijo; los tests de `LoginThrottle` sin cambios | Umbral, ventana desde el primer fallo, bloqueo con los segundos que quedan, fin del bloqueo, `recordSuccess`, limpieza de entradas vencidas |
| Cambio de la propia contraseña, política y límite | Aplicación: `createChangePassword` con repositorios en memoria, `FailureLimiter` con reloj fijo y el hasher real barato | `ok` guarda un hash nuevo que verifica la nueva y no la antigua, pone `mustChangePassword` a `false` y conserva solo la sesión actual; `invalid-current-password` no cambia nada y suma un fallo; `invalid-new-password` no consulta el límite ni el hasher; con 5 fallos responde `throttled` aunque la actual sea correcta; 4 fallos y un acierto ponen a cero; a los 15 minutos vuelve a funcionar |
| Cambio, política, cierre de sesiones y límite por HTTP | Endpoint: supertest sobre `createApp` con los servicios reales y repositorios en memoria (`test/api/support.ts`) | Los escenarios de los cuatro requisitos: `204` y entrar después con la nueva y no con la antigua; `GET /me` con `mustChangePassword` `false`; `403 INVALID_CURRENT_PASSWORD`; `400` con `TOO_SHORT`, `SAME_AS_CURRENT` y dos `REQUIRED`; `401` sin sesión; la sesión del móvil da `401` y la del ordenador `200`; la sesión de otra persona sigue; `429` con `Retry-After` ≤ 900; el login y `GET /me` siguen respondiendo `200` con el cambio bloqueado |
| Contraseña temporal obligatoria | Endpoint: `requireSession` montado en una ruta de prueba sobre una app de Express mínima, con `authenticate` real y repositorios en memoria; y `createApp` para las tres rutas permitidas | Ruta de prueba: `403 PASSWORD_CHANGE_REQUIRED` con contraseña temporal sin llegar al handler, `200` sin ella o tras cambiarla, `401` sin sesión. `createApp`: `GET /me`, `PUT /me/password` y `DELETE /session` con contraseña temporal no responden `403` |
| Persistencia del cambio | Integración: `PrismaAccountRepository.changePassword` en su esquema (D-63) | Actualiza el hash y `mustChangePassword`; borra las demás sesiones de la cuenta, conserva la indicada y no toca las de otras cuentas |
| Pantallas de cambio, acceso, inicio y estados de `App` | Componentes con Testing Library, user-event y `fetch` simulado | Los escenarios de las cuatro pantallas de la spec, incluidos los cuatro mensajes de validación sin llamada a la API, `403`, `429` con 10 minutos, `401` hacia el acceso, «Cancelar» sin llamada, el aviso tras el cambio y el paso directo a la pantalla obligatoria al entrar o volver con contraseña temporal |
| Cliente de la API | `app/api/client.ts` con `fetch` simulado | `changePassword` devuelve cada resultado según `204`, `400` (con su `reason`), `401`, `403`, `429` (con `Retry-After`) y fallo de red |
| Pantallas en móvil y escritorio | `[MANUAL]` | A 360 px y en escritorio, sin desplazamiento horizontal. Lo hace la persona, o el agente con el MCP de Playwright si la persona lo autoriza |

**Permisos (regla 6.6 y G-04).** `PUT /api/v1/me/password` exige sesión (escenario sin sesión, `401`) y está permitida con contraseña temporal por diseño (escenario de las tres permitidas). No depende del rol ni de la autoría: cada persona solo puede cambiar la suya, porque la ruta no recibe ningún identificador. El `403 PASSWORD_CHANGE_REQUIRED` de G-04 se prueba aquí con la ruta de prueba y, desde S-02, en cada endpoint nuevo.

**Determinismo.** El limitador usa el reloj inyectado. Ningún test unitario, de servicio ni de endpoint lee el reloj real ni sale a la red.

### Esquema de datos y dependencias

- **Prisma:** sin cambios en `prisma/schema.prisma` y sin migración nueva.
- **Dependencias:** ninguna nueva, ni en el backend ni en el frontend.
- **Comandos de producto:** ninguno nuevo.

## Risks / Trade-offs

- [La regla de la contraseña temporal no bloquea ninguna ruta real todavía] → Se prueba con una ruta de prueba y la bloquea por defecto (D-65); G-04 obliga a probar el `403` en cada endpoint nuevo.
- [Dos cambios simultáneos desde dos sesiones de la misma persona pueden validarse ambos contra la contraseña antigua] → Gana el último en escribir; cada uno borra la sesión del otro, así que la persona puede quedar fuera de las dos y vuelve a entrar con la última contraseña. Es un caso de una sola persona contra sí misma, sin pérdida de datos.
- [Quien robe una cookie puede bloquear el cambio de contraseña de su dueña durante 15 minutos] → La dueña sigue pudiendo entrar y, desde S-05, un responsable puede restablecer la contraseña y cerrar todas las sesiones (RK-11).
- [El límite del cambio vive en memoria y se pierde al reiniciar] → Igual que el del inicio de sesión, aceptado para el MVP de un solo proceso (D-59, D-68).
- [`AccountRepository.changePassword` escribe en la tabla de sesiones] → Es una sola operación de negocio que D-30 define así; queda documentado en el puerto (D-67).
- [Extraer `FailureLimiter` toca código ya validado] → Los tests de `LoginThrottle` no cambian y deben seguir en verde (D-68).

## Migration Plan

Sin migración de datos ni de esquema. Tras desplegar, las personas que aún tengan contraseña temporal verán la pantalla de cambio obligatorio la próxima vez que abran la aplicación, aunque ya tuvieran una sesión abierta. La vuelta atrás es revertir la PR.

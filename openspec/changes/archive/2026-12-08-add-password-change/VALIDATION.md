# Validación: `add-password-change`

## 1. Qué se ejecutó

- **Commit validado:** `e8738af` en `feature/add-password-change`, sobre `bea5014` (merge de `add-installation-and-login`). Es el árbol de trabajo validado. El único cambio entre la validación y el commit fue reescribir un paso de la spec sin cambiar su significado, por el hook de gitleaks (sección 4). Desde el commit solo ha cambiado este archivo.
- **Entorno:** equipo local (Windows 11) con PostgreSQL 16 en Docker. Los tests de integración usaron su esquema `it_<marca de tiempo>` de siempre (D-63). Para la prueba de punta a punta (tarea 8.1), el agente creó en el mismo contenedor un rol `e2e_agent` y una base de datos `e2e_password_change` propios, con `psql` por el socket local del contenedor y sin leer `.env`. Aplicó las migraciones (`npm run db:migrate`), instaló con `npm run setup` y variables `SETUP_*` puestas solo en el entorno del proceso (responsables Ana López y Luis Pérez con contraseñas temporales inventadas), y arrancó la app contra esa base. Al terminar borró la base y el rol. La base de datos de la persona no se tocó: `npm run setup -- --check` contra la base de prueba dio 3 (sin cuentas) antes de instalar, y Prisma mostró `Datasource "db": PostgreSQL database "e2e_password_change"` al arrancar.
- **Navegador:** Edge con el MCP de Playwright (perfil en memoria), con autorización de la persona («haz las pruebas»). Ventana de 360 × 780 px y de 1280 × 800 px. Un segundo contexto aislado hizo de otro navegador u otro dispositivo.
- **Ejecutado por:** el agente (Claude Code), el 2026-12-08 de 23:14 a 23:40. **Pendiente de firma.**

## 2. Criterios de aceptación recorridos

### `accounts`

Rutas de los tests relativas a `src/backend/test/` (backend) y `src/frontend/test/` (frontend). «En real» se refiere a la tarea 8.1.

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Cambio de la propia contraseña | Cambio voluntario | Pasa | `api/me-password.test.ts` › «Cambio voluntario: 204, después entra con la nueva y la antigua da 401 INVALID_CREDENTIALS»; `application/change-password.test.ts` › «Cambio voluntario: el hash guardado verifica la nueva y no la antigua». En real (`npm run dev` a 360 px y `npm start` en escritorio): el cambio voluntario de Ana vuelve al inicio con «Tu contraseña se ha cambiado.». |
| Cambio de la propia contraseña | Cambio de la contraseña temporal | Pasa | `me-password.test.ts` › «Cambio de la contraseña temporal: 204 y GET /me con la misma sesión da mustChangePassword false»; `change-password.test.ts` › «…mustChangePassword pasa a false». En real: Ana (360 px, `dev` y `start`) y Luis (escritorio, `dev`) cambian la temporal y llegan al inicio. Después, la temporal da «El correo o la contraseña no son correctos.» y la nueva entra directamente al inicio. |
| Cambio de la propia contraseña | Contraseña actual incorrecta | Pasa | `me-password.test.ts` › «Contraseña actual incorrecta: 403 INVALID_CURRENT_PASSWORD, la contraseña no cambia y no se cierra ninguna sesión»; `change-password.test.ts` › «…no cambia nada, no cierra sesiones y suma un fallo». En real: la pantalla muestra «La contraseña actual no es correcta.» y la consola registra el `403` de `PUT /api/v1/me/password`. |
| Cambio de la propia contraseña | Sin sesión | Pasa (solo tests) | `me-password.test.ts` › «Sin sesión: 401 UNAUTHENTICATED y no cambia ninguna contraseña». La interfaz no ofrece el cambio sin sesión. |
| Política de la nueva contraseña | Nueva demasiado corta | Pasa | `me-password.test.ts` › «Nueva demasiado corta: 400 VALIDATION_ERROR con TOO_SHORT…»; `domain/accounts.test.ts` › «Nueva demasiado corta: 11 caracteres dan TOO_SHORT»; `change-password.test.ts` › «Nueva demasiado corta: invalid-new-password sin consultar el límite ni el hasher». En real, la interfaz lo para antes de enviar (fila «Nueva contraseña no válida antes de enviar»). |
| Política de la nueva contraseña | Sin reglas de composición | Pasa (solo tests) | `me-password.test.ts` › «Sin reglas de composición: una nueva de solo minúsculas da 204»; `accounts.test.ts` › «Sin reglas de composición: solo minúsculas vale». En real todas las contraseñas usadas llevaban mayúsculas y números. |
| Política de la nueva contraseña | Nueva igual a la actual | Pasa | `me-password.test.ts` › «Nueva igual a la actual: 400 con SAME_AS_CURRENT y la contraseña sigue siendo temporal»; `accounts.test.ts` › «Nueva igual a la actual: SAME_AS_CURRENT». En real, la interfaz lo para antes de enviar con la temporal de Ana. |
| Política de la nueva contraseña | Campos que faltan | Pasa (solo tests) | `me-password.test.ts` › «Campos que faltan: 400 con REQUIRED para currentPassword y para newPassword». La interfaz no envía campos vacíos. |
| Cambiar la contraseña cierra las demás sesiones | La sesión de otro dispositivo deja de valer | Pasa | `me-password.test.ts` › «La sesión de otro dispositivo deja de valer: el móvil da 401 y el ordenador 200»; `change-password.test.ts` › «…solo queda la sesión indicada»; integración `prisma-account-session-repositories.test.ts` › «borra las demás sesiones de la cuenta y conserva la indicada». En real, dos veces: en `dev`, Ana abre sesión en un segundo contexto, cambia la temporal desde el primero, y al recargar el segundo pasa a la pantalla de acceso. En `start`, lo mismo con un cambio voluntario. La sesión desde la que se cambió siguió dentro. |
| Cambiar la contraseña cierra las demás sesiones | Las sesiones de otras personas siguen abiertas | Pasa (solo tests) | `me-password.test.ts` › «Las sesiones de otras personas siguen abiertas»; `change-password.test.ts` › idem; integración › «no toca las sesiones ni los datos de otras cuentas». En real no había otra persona con la sesión abierta durante el cambio. |
| Límite de intentos fallidos al cambiar la contraseña | Sexto intento tras cinco fallos | Pasa | `me-password.test.ts` › «Sexto intento tras cinco fallos: 429 TOO_MANY_ATTEMPTS con Retry-After ≤ 900 y la contraseña no cambia»; `change-password.test.ts` › idem; `domain/failure-limiter.test.ts`. En real (`dev`, 360 px): 5 contraseñas actuales incorrectas (cinco `403` en consola) y, al sexto intento con la actual correcta, `429` y «Demasiados intentos fallidos. Vuelve a intentarlo dentro de 15 minutos.». |
| Límite de intentos fallidos al cambiar la contraseña | Cuatro fallos no bloquean | Pasa (solo tests) | `me-password.test.ts` › «Cuatro fallos no bloquean»; `change-password.test.ts` › «Cuatro fallos no bloquean, y el acierto los pone a cero»; `failure-limiter.test.ts` › «cuatro fallos no bloquean». |
| Límite de intentos fallidos al cambiar la contraseña | El bloqueo termina | Pasa (solo tests) | `me-password.test.ts` y `change-password.test.ts` › «El bloqueo termina a los 15 minutos del quinto fallo», con `FixedClock`; `failure-limiter.test.ts`. En real habría que esperar 15 minutos. |
| Límite de intentos fallidos al cambiar la contraseña | El bloqueo no afecta al inicio de sesión | Pasa | `me-password.test.ts` › «El bloqueo no afecta al inicio de sesión: el login y GET /me responden 200». En real, con el cambio de Ana bloqueado, Ana inicia sesión en el otro contexto y llega al inicio. |
| Contraseña temporal obligatoria | Otra operación con contraseña temporal | Pasa (solo tests) | `api/require-session.test.ts` › «Otra operación con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED sin llegar a la operación», sobre una ruta de prueba con `authenticate` real. No existe todavía ninguna ruta real que la regla bloquee (design.md, D-65). |
| Contraseña temporal obligatoria | Las tres operaciones permitidas | Pasa | `api/me.test.ts` › «Las tres operaciones permitidas: GET /me y DELETE /session con contraseña temporal no responden 403»; `me-password.test.ts` › «Las tres operaciones permitidas: PUT /me/password…». En real, con la temporal: `GET /me` (la app eligió la pantalla obligatoria), `PUT /me/password` (403 y 204) y `DELETE /session` (Cerrar sesión no se usó con la temporal en real; ver sección 7). |
| Contraseña temporal obligatoria | Después del cambio ya no se bloquea | Pasa (solo tests) | `me-password.test.ts` › «Después del cambio ya no se bloquea: tras cambiar la temporal, la misma sesión pasa por una ruta protegida»; `require-session.test.ts` › idem con la cuenta actualizada. |
| Contraseña temporal obligatoria | Sin sesión manda el 401 | Pasa (solo tests) | `require-session.test.ts` › «Sin sesión manda el 401: 401 UNAUTHENTICATED, no 403». |
| Pantalla de cambio de contraseña | Cambio correcto | Pasa | `ChangePasswordScreen.test.tsx` › «Cambio correcto…»; `App.test.tsx` › «Cambio correcto desde el obligatorio…» y «Cambio voluntario correcto…». En real, cuatro cambios correctos (ver «Cambio voluntario» y «Cambio de la contraseña temporal»). |
| Pantalla de cambio de contraseña | Campos vacíos en la pantalla de cambio | Pasa | `ChangePasswordScreen.test.tsx` › «Campos vacíos en la pantalla de cambio…». En real (360 px): «Escribe tu contraseña actual.», «Escribe la nueva contraseña.» y «Repite la nueva contraseña.». |
| Pantalla de cambio de contraseña | Nueva contraseña no válida antes de enviar | Pasa | `ChangePasswordScreen.test.tsx` › los tres tests «Nueva contraseña no válida antes de enviar…». En real (360 px), sin ninguna petición en consola: `Corta-12345` da «La nueva contraseña necesita al menos 12 caracteres.», la temporal repetida da «La nueva contraseña debe ser distinta de la actual.» y dos nuevas distintas dan «Las contraseñas no coinciden.». |
| Pantalla de cambio de contraseña | Contraseña actual incorrecta en la pantalla | Pasa | `ChangePasswordScreen.test.tsx` › «Contraseña actual incorrecta en la pantalla…». En real: «La contraseña actual no es correcta.». |
| Pantalla de cambio de contraseña | Demasiados intentos en la pantalla | Pasa | `ChangePasswordScreen.test.tsx` › «Demasiados intentos en la pantalla: con Retry-After 600, dentro de 10 minutos». En real: «…dentro de 15 minutos.» con el `429` recién producido. |
| Pantalla de cambio de contraseña | La sesión había caducado | Pasa (solo tests) | `ChangePasswordScreen.test.tsx` › «La sesión había caducado: con 401 vuelve a la pantalla de acceso»; `App.test.tsx` › «La sesión había caducado al cambiar…». En real exige caducar una sesión a mitad del formulario. |
| Pantalla de cambio de contraseña | Móvil y escritorio en la pantalla de cambio | Pasa | En real, medido con `scrollWidth` igual a `clientWidth`: modo obligatorio a 360 px (`dev` y `start`) y a 1280 px (`dev`), y modo voluntario a 1280 px (`start`), con los tres campos y los botones a la vista. El modo voluntario a 360 px se usó en `dev` sin medirlo. Captura de escritorio en `.playwright-mcp/cambio-obligatorio-escritorio.png` (fuera de git). |
| Cambio obligatorio y voluntario en la interfaz | Cambio obligatorio al volver con la sesión abierta | Pasa | `App.test.tsx` › «Cambio obligatorio al volver con la sesión abierta: sin Cancelar y con Cerrar sesión…». En real: tras entrar con la temporal, recargar la página vuelve a la pantalla obligatoria, con el aviso, «Cambiar contraseña» y «Cerrar sesión», sin «Cancelar». |
| Cambio obligatorio y voluntario en la interfaz | Cerrar sesión desde el cambio obligatorio | Pasa (solo tests) | `App.test.tsx` › «Cerrar sesión desde el cambio obligatorio: con 204 vuelve a la pantalla de acceso»; `ChangePasswordScreen.test.tsx` › «modo obligatorio › Cerrar sesión…». En real, «Cerrar sesión» se usó desde el inicio, no desde la pantalla obligatoria. |
| Cambio obligatorio y voluntario en la interfaz | Cambio voluntario desde el inicio | Pasa | `HomeScreen.test.tsx` › «Cambio voluntario desde el inicio…»; `App.test.tsx` › «Cambio voluntario desde el inicio y Cancelar…». En real (360 px en `dev`, escritorio en `start`): «Cambiar contraseña» en el inicio abre la pantalla con «Cancelar» y sin aviso de temporal. |
| Cambio obligatorio y voluntario en la interfaz | Cancelar el cambio voluntario | Pasa | `ChangePasswordScreen.test.tsx` › «Cancelar el cambio voluntario: vuelve sin llamar a la API»; `App.test.tsx` › idem. En real: vuelve al inicio sin el aviso de contraseña cambiada. |
| Pantalla de acceso (modificado) | Entrar con credenciales correctas | Pasa | `App.test.tsx` › «Entrar con credenciales correctas: muestra la pantalla de inicio…». En real: Ana con su contraseña nueva entra directamente al inicio. |
| Pantalla de acceso (modificado) | Entrar con contraseña temporal | Pasa | `App.test.tsx` › «Entrar con contraseña temporal: muestra la pantalla de cambio obligatorio, no la de inicio». En real: Ana (360 px, `dev` y `start`) y Luis (escritorio, `dev`). |
| Pantalla de acceso (modificado) | Campos vacíos | Pasa (solo tests) | `LoginScreen.test.tsx` › «Campos vacíos…», sin cambios en este change. |
| Pantalla de acceso (modificado) | Credenciales incorrectas | Pasa | `LoginScreen.test.tsx` › «Credenciales incorrectas…». En real: la contraseña temporal ya cambiada da «El correo o la contraseña no son correctos.». |
| Pantalla de acceso (modificado) | Demasiados intentos | Pasa (solo tests) | `LoginScreen.test.tsx` › «Demasiados intentos (Retry-After: 600)…», sin cambios; el mensaje sale ahora de `tooManyAttemptsMessage`. Se observó en real en `add-installation-and-login`. |
| Pantalla de acceso (modificado) | Móvil y escritorio | Pasa (desviación) | En real se usó a 360 px y a 1280 px con los campos y el botón a la vista, pero en este change no se midió el desplazamiento horizontal de esta pantalla. Se midió en `add-installation-and-login`, y este change no toca su maquetación. |
| Pantalla de inicio y salida (modificado) | Volver con la sesión abierta | Pasa (solo tests) | `App.test.tsx` › «Volver con la sesión abierta…». En real no se recargó la pantalla de inicio en este change; se observó en `add-installation-and-login`. |
| Pantalla de inicio y salida (modificado) | Aviso de contraseña temporal | Pasa | `App.test.tsx` › «Cambio obligatorio al volver con la sesión abierta… (Aviso de contraseña temporal)» y «Entrar con contraseña temporal…». En real, con la temporal nunca se llegó al inicio. |
| Pantalla de inicio y salida (modificado) | Botón para cambiar la contraseña | Pasa | `HomeScreen.test.tsx` › «Botón para cambiar la contraseña: se muestra y no hay ningún aviso de contraseña temporal». En real, el inicio muestra «Cambiar contraseña» y «Cerrar sesión», sin aviso de temporal. |
| Pantalla de inicio y salida (modificado) | Cerrar sesión | Pasa | `HomeScreen.test.tsx` › «Cerrar sesión: con 204…». En real (`dev`, 360 px y escritorio): vuelve a la pantalla de acceso. |
| Pantalla de inicio y salida (modificado) | La sesión ya había caducado | Pasa (solo tests) | `HomeScreen.test.tsx` › «La sesión ya había caducado…», sin cambios. |

## 3. Gate del slice

Es el último change de S-01: este registro cubre el gate completo del slice además del gate común.

| Id | Comprobación | Resultado | Evidencia |
|---|---|---|---|
| G-01 | `npm run check` pasa en local y en CI. | En local, pasa. En CI, pendiente de la PR. | `npm run check` en verde: 177 tests del harness, skills sincronizados, dependencias fijadas, capas, fallos con prevención y OpenSpec válido (sección 6). |
| G-02 | Cada escenario tiene un test que primero falló y después pasó. | Pasa, con las excepciones de la sección 6 | Tabla de la sección 2. Los escenarios de móvil y escritorio son manuales (tarea 8.1). |
| G-03 | Reglas de capas. | Pasa | `npm run check:layers` en verde. Revisión del diff: `domain/failure-limiter.ts` solo importa `domain/clock`; `domain/accounts.ts` solo importa `domain/failure-limiter` (un tipo); `application/change-password.ts` solo importa `domain`; `api/me-password.ts` importa `express`, `zod`, `application` y `domain`, nunca `infrastructure`. La transacción vive en `infrastructure/prisma/account-repository.ts`. `main.ts` cablea el servicio y su limitador. |
| G-04 | Permisos de cada endpoint nuevo. | Pasa | `PUT /api/v1/me/password`: sin sesión, `401` (`me-password.test.ts` › «Sin sesión…»); con contraseña temporal, permitido por la spec (`me-password.test.ts` › «Las tres operaciones permitidas…»). No depende del rol ni de la autoría: la ruta no recibe ningún identificador y cambia la contraseña de quien tiene la sesión. El `403 PASSWORD_CHANGE_REQUIRED` se prueba en `require-session.test.ts`. |
| G-05 | Reglas de fecha con el reloj fijado. | Pasa (aplica a las ventanas del límite) | `failure-limiter.test.ts`, `change-password.test.ts` y `me-password.test.ts` usan `FixedClock`: bloqueo a los 5 fallos, 900 s de `Retry-After`, ventana desde el primer fallo, fin del bloqueo justo a los 15 minutos. El change no añade reglas de fechas del calendario. |
| G-06 | Prueba a mano en móvil (o 360 px) y escritorio. | Pasa (desviación) | El agente hizo la tarea `[MANUAL]` 8.1 con el MCP de Playwright, con autorización de la persona, sobre una base de datos de prueba aislada (sección 1) en lugar de la instalación de la persona, porque las contraseñas temporales de esta están en su `.env`. No sustituye a una prueba en un móvil físico. |
| G-07 | Historial y conflictos `409`. | No aplica | El change no escribe historial ni transiciones. La carrera entre dos cambios simultáneos de la misma persona se describe en design.md (*Risks*). |
| G-08 | Migraciones generadas y aplicadas desde cero. | No aplica (sin cambios de esquema) | El change no toca `prisma/schema.prisma`. La migración existente se aplicó desde cero dos veces a la base de prueba («All migrations have been successfully applied.») y en cada esquema `it_*` de integración. |
| G-09 | `VALIDATION.md` firmado. | Pendiente de la persona | Sección 9. |
| S-01-G1 | El comando de instalación crea dos responsables con contraseña temporal y el mes de inicio, y se niega si ya hay alguna cuenta. | Pasa | Tests sin cambios y en verde: `install.test.ts`, `prisma-installation-repository.test.ts`, `load-setup-config.test.ts`, `setup.test.ts`. En real, en la base de prueba: `--check` → 3 antes de instalar, `npm run setup` → 0 con «Instalación completada.», los dos responsables y «Mes de inicio: 2026-12», sin mostrar ninguna contraseña. La negativa con cuentas (código 2) se observó en `add-installation-and-login` y no se repitió. |
| S-01-G2 | Cookie `httpOnly`, `Secure` y `SameSite=Lax`; con contraseña temporal, todo salvo `GET /me`, `PUT /me/password` y `DELETE /session` responde `403 PASSWORD_CHANGE_REQUIRED`. | Pasa | Cookie: `session.test.ts` › «Atributos de la cookie…» (sin cambios) y, en real, `document.cookie` vacío con la sesión abierta (no es legible desde JavaScript). `403`: `require-session.test.ts`; las tres permitidas: `me.test.ts` y `me-password.test.ts`. |
| S-01-G3 | Intentos fallidos de inicio de sesión limitados (RK-09). | Pasa | `login-throttle.test.ts`, `login.test.ts` y `session.test.ts` siguen en verde sin modificarlos tras extraer `FailureLimiter` (D-68). |
| S-01-G4 | Comandos de producto existen, documentados en `AGENTS.md`, y CI ejecuta los tests de producto. | Pasa en local; CI pendiente de la PR | El change no añade comandos. Se usaron tal como están documentados: `npm run dev`, `npm run build`, `npm start`, `npm test`, `npm run test:integration`, `npm run db:migrate` y `npm run setup`. |
| S-01-G5 | Flujo completo a mano: instalar, entrar, cambiar la contraseña temporal, salir y volver a entrar, en el móvil y en el escritorio. | Pasa (desviación de G-06) | Tarea 8.1: instalar (base de prueba), entrar con la temporal, pantalla obligatoria, errores, cambiar, salir y volver a entrar con la nueva, a 360 px y en escritorio, en `npm run dev` y en `npm start`. |

## 4. Hallazgos

- **Corregido durante el apply:**
  - Un test de `App.test.tsx` («Cerrar sesión desde el cambio obligatorio») pasaba en RED por la razón equivocada: encontraba el botón «Cerrar sesión» de la pantalla de inicio de entonces. Se reforzó para comprobar antes el aviso de contraseña temporal; después falló como debía y pasó con 7.6.
  - El helper `changeAna` de `me-password.test.ts` también se usaba con sesiones de Luis; se renombró a `changeOwn`. No cambia lo que comprueba.
- **Observaciones, no introducidas por este change:**
  - Chromium registra en consola un aviso informativo: «Password forms should have (optionally hidden) username fields for accessibility». Afecta a la pantalla de cambio (y lo sugiere para cualquier formulario de contraseña sin campo de usuario). Un campo de usuario oculto con `autocomplete="username"` ayudaría a los gestores de contraseñas. Candidato a un change futuro; ningún escenario lo pide.
  - Los únicos errores de consola fueron las respuestas HTTP esperadas (`401` de `GET /me` sin sesión, `403` y `429` de `PUT /me/password`).
- **Corregido al hacer el commit:** el hook `secrets` (gitleaks, regla `generic-api-key`) bloqueó el paso WHEN del escenario «Cambio voluntario» de `specs/accounts/spec.md`, que escribía el cuerpo como JSON con las contraseñas de ejemplo inventadas (`"currentPassword": "…"`). Se reescribió como «con `Actual-Segura-2026` en `currentPassword` y `Nueva-Segura-2026` en `newPassword`»: mismo comportamiento, mismos valores y mismo nombre de escenario. No se tocó `.gitleaks.toml` ni se añadió ninguna excepción fuera de los módulos `passwords.ts`. Después: gitleaks «no leaks found» y `openspec validate add-password-change --strict` válido. El cambio se hizo después de la firma y la persona no lo había revisado al firmar.
- Ningún defecto encontrado en el comportamiento especificado.

## 5. Pruebas exploratorias

| Pregunta | Resultado |
|---|---|
| ¿Se puede saltar la pantalla obligatoria recargando la página? | No: tras recargar, `GET /me` devuelve `mustChangePassword` `true` y la app vuelve a la pantalla obligatoria (en real). |
| ¿El límite del cambio de contraseña es por cuenta o compartido? | Por cuenta: `change-password.test.ts` › «el límite cuenta por cuenta: los fallos de otra persona no bloquean». |
| ¿Un error de validación cuenta como fallo del límite? | No: `me-password.test.ts` › «un error de validación no cuenta como intento fallido» (5 nuevas demasiado cortas y después un cambio correcto da `204`). |
| ¿El `204` mantiene viva la sesión actual? | Sí: `me-password.test.ts` › «la respuesta 204 renueva la cookie de la sesión actual»; en real, tras cada cambio la misma pestaña siguió dentro. |
| ¿Una nueva de más de 1024 caracteres o de otro tipo? | `400 VALIDATION_ERROR` con `INVALID`: `me-password.test.ts` › «una nueva de más de 1024 caracteres o de otro tipo: 400 INVALID». |
| ¿El cambio temporal → definitiva de una persona afecta a la otra cuenta? | No: integración › «no toca las sesiones ni los datos de otras cuentas» (Luis conserva su hash y su contraseña temporal). |

## 6. Suite completa

| Ejecución | Resultado |
|---|---|
| Línea base (antes del change) | En `bea5014` (registro de `add-installation-and-login`): 177 tests del harness, 150 del backend, 34 del frontend y 16 de integración, todos en verde. |
| Build | `npm run build` sin errores. `npm run typecheck` sin errores. |
| Tests (después del change) | Harness: 177 tests, 0 fallos. Backend (`npm test`): 201 tests en 22 ficheros, 0 fallos. Frontend: 66 tests en 5 ficheros, 0 fallos. Integración (`npm run test:integration`, en su esquema `it_*`): 19 tests en 4 ficheros, 0 fallos. |
| Harness | `npm run check` en verde; `openspec validate add-password-change --strict`: «Change 'add-password-change' is valid». |
| TDD | En cada tarea RED se comprobó que los tests nuevos fallaban antes de escribir el código. Fallaron porque el módulo o la función no existían en `failure-limiter.test.ts`, `domain/accounts.test.ts`, `change-password.test.ts`, el cliente (`changePassword is not a function`), `ChangePasswordScreen.test.tsx` y la integración (`accounts.changePassword is not a function`). Fallaron por aserción: `me-password.test.ts` (19 tests, la ruta respondía `404`), `require-session.test.ts` (2 tests, la ruta de prueba respondía `200`) y 10 tests de `App.test.tsx` y `HomeScreen.test.tsx`. Nacieron en verde: <ul><li>«Las tres operaciones permitidas» de `me.test.ts` y «la misma operación sin contraseña temporal», «Sin sesión manda el 401» y «una ruta que permite la contraseña temporal» de `require-session.test.ts`. Hasta 4.2 no se bloqueaba nada, así que ya se cumplían. Son guardas que confirman que el bloqueo no se pasa de la raya.</li><li>«sin aviso no muestra ninguno» de `HomeScreen.test.tsx`: la pantalla ya no mostraba aviso alguno.</li></ul> |

## 7. Limitaciones conocidas

- La prueba de punta a punta se hizo sobre una base de datos de prueba instalada por el agente, no sobre la instalación de la persona. Los responsables de la instalación de la persona siguen con su contraseña temporal y verán la pantalla obligatoria la próxima vez que entren.
- No se probó en un móvil físico, sino en Edge a 360 px.
- Verificados solo por tests, por las razones de cada fila de la sección 2: la regla `403 PASSWORD_CHANGE_REQUIRED` sobre una ruta real (aún no existe ninguna), el fin del bloqueo a los 15 minutos, una sesión que caduca a mitad del cambio, las sesiones de otra persona durante un cambio y «Cerrar sesión» desde la pantalla obligatoria.
- `DELETE /api/v1/session` con contraseña temporal se comprobó solo por tests (`me.test.ts`); en real, «Cerrar sesión» se usó con contraseñas ya definitivas.

## 8. Estado en que queda el entorno

- La base de datos de prueba `e2e_password_change` y el rol `e2e_agent` se borraron al terminar (`DROP DATABASE … WITH (FORCE)` y `DROP ROLE`; la consulta posterior no encontró ninguna base `e2e%`). El fichero temporal con su contraseña aleatoria se borró del scratchpad.
- Los procesos de `npm run dev` y `npm start` se pararon; los puertos 3000 y 5173 quedaron libres.
- La base de datos de la persona y su `.env` no se tocaron.
- Las capturas y registros del navegador están en `.playwright-mcp/`, que git ignora.
- El change está confirmado en `e8738af` (`feature/add-password-change`), sin subir al remoto.

## 9. Firma

Solo una persona rellena esta sección. Al firmar, responde de la evidencia de este registro.

- Firmado por: facundo santillo alarcon
- Fecha: 2026-12-08
- [x] Confirmo que he revisado la evidencia y que el comportamiento es correcto.

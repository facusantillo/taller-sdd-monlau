# Tasks

Las rutas de los grupos 2 a 6 son relativas a `src/backend/`, y sus tests van en `src/backend/test/`. Las del grupo 7 son relativas a `src/frontend/`, y sus tests van en `src/frontend/test/`.

## 1. Contrato

- [x] 1.1 Actualizar `docs/initiatives/expense-tracker-mvp/02-solution.md` con lo aprobado por la persona en la propuesta, antes de escribir código (regla 6.7):
  - Sección 4.1, fila de `PUT /api/v1/me/password`: «Qué hace» añade que cierra las demás sesiones de la persona y responde `204`; los errores pasan a ser `400 VALIDATION_ERROR` (al menos 12 caracteres y distinta de la actual), `403 INVALID_CURRENT_PASSWORD` y `429 TOO_MANY_ATTEMPTS` (con la cabecera `Retry-After`).
  - RK-09: la mitigación añade el límite del cambio de contraseña (5 contraseñas actuales incorrectas por cuenta en 15 minutos bloquean el cambio 15 minutos, D-68 de `add-password-change`).
  - Campo *Fecha*: anotar la actualización en `add-password-change`.

  Verificar: el diff solo toca esas líneas y `npm run check` pasa.

## 2. Limitador de fallos común (domain)

- [x] 2.1 RED: tests de dominio de `FailureLimiter` con un reloj fijo que se puede avanzar y unos límites de 5 fallos, 15 minutos de ventana y 15 de bloqueo: 4 fallos no bloquean; el quinto bloquea con los segundos que quedan; la ventana cuenta desde el primer fallo; el bloqueo termina a los 15 minutos; mientras dura, los fallos no lo alargan; `recordSuccess` pone a cero la clave; dos claves no se afectan; las entradas vencidas desaparecen (`size`). Verificar: `npm test -w src/backend` falla en los tests nuevos.
- [x] 2.2 GREEN: escribir `domain/failure-limiter.ts` (D-68), mover a él `ThrottleLimits` y `ThrottleCheck` (reexportados desde `login-throttle.ts`) y hacer que `LoginThrottle` componga dos `FailureLimiter` sin cambiar su interfaz pública. Verificar: los tests de 2.1 pasan y los de `test/domain/login-throttle.test.ts`, `test/application/login.test.ts` y `test/api/session.test.ts` siguen pasando sin modificarlos (`git diff` no los toca).

## 3. Cambio de contraseña (domain y application)

- [x] 3.1 RED: tests de dominio de `checkNewPassword`: `Corta-12345` (11 caracteres) da `TOO_SHORT`; 12 caracteres dan `null`; `solominusculas` da `null`; una nueva igual a la actual da `SAME_AS_CURRENT`. Verificar: los tests fallan.
- [x] 3.2 GREEN: escribir `checkNewPassword` en `domain/accounts.ts`, usando `PASSWORD_MIN_LENGTH` (D-66). Verificar: los tests de 3.1 pasan y `npm run check:layers` pasa.
- [x] 3.3 RED: tests de aplicación de `createChangePassword` con repositorios en memoria, un `FailureLimiter` con reloj fijo y el hasher real barato. Cubren «Cambio voluntario» (el hash guardado verifica la nueva y no la antigua), «Cambio de la contraseña temporal» (`mustChangePassword` pasa a `false`), «Contraseña actual incorrecta» (no cambia nada, no borra sesiones y suma un fallo), «Nueva demasiado corta» y «Nueva igual a la actual» (`invalid-new-password` sin consultar el limitador ni el hasher), «La sesión de otro dispositivo deja de valer» y «Las sesiones de otras personas siguen abiertas» (solo queda la sesión indicada de esa cuenta), «Sexto intento tras cinco fallos» (`throttled` aunque la actual sea correcta), «Cuatro fallos no bloquean» y «El bloqueo termina». Verificar: los tests fallan.
- [x] 3.4 GREEN: añadir `changePassword` al puerto `AccountRepository` con su comentario sobre las sesiones (D-67), implementarlo en `InMemoryAccountRepository` de `test/support/in-memory-repositories.ts` y escribir `application/change-password.ts` con el orden de D-66 (política, límite, verificación, guardado). Verificar: los tests de 3.3 pasan y `npm run check:layers` pasa. El único error de `npm run typecheck -w src/backend` es que `PrismaAccountRepository` aún no implementa `changePassword`, que se resuelve en 6.2.

## 4. Contraseña temporal obligatoria (api)

- [x] 4.1 RED: tests de endpoint en `test/api/require-session.test.ts` con una app de Express mínima que monta `requireSession` (con `authenticate` real y repositorios en memoria) en una ruta de prueba. Cubren «Otra operación con contraseña temporal» (`403 PASSWORD_CHANGE_REQUIRED` con el formato de error común y sin llegar al handler), la misma ruta sin contraseña temporal (`200`), «Sin sesión manda el 401» y que con `allowTemporaryPassword` la ruta responde `200`. Añadir a `test/api/me.test.ts` y `test/api/session.test.ts` que `GET /me` y `DELETE /session` con contraseña temporal no responden `403` («Las tres operaciones permitidas»). Verificar: los tests nuevos fallan.
- [x] 4.2 GREEN: añadir la opción `allowTemporaryPassword` a `api/require-session.ts` y el código `PASSWORD_CHANGE_REQUIRED` a `api/errors.ts`; en `createApp`, crear `requireSession` y `requireSessionAllowingTemporaryPassword` y pasar la segunda a `sessionRouter` y `meRouter` (D-65), con el comentario de cuándo usar cada una. Verificar: los tests de 4.1 y todos los de `src/backend` pasan.

## 5. Endpoint `PUT /api/v1/me/password`

- [x] 5.1 RED: tests de endpoint con supertest sobre `createApp`, los servicios reales y repositorios en memoria (`test/api/support.ts`). Cubren «Cambio voluntario» (`204`, después entra con la nueva y la antigua da `401 INVALID_CREDENTIALS`), «Cambio de la contraseña temporal» (`GET /me` con la misma sesión da `mustChangePassword` `false`), «Contraseña actual incorrecta» (`403 INVALID_CURRENT_PASSWORD`), «Sin sesión» (`401`), «Nueva demasiado corta» (detalle `{ field: "newPassword", code: "TOO_SHORT" }`), «Sin reglas de composición» (`204`), «Nueva igual a la actual» (`SAME_AS_CURRENT`), «Campos que faltan» (dos `REQUIRED`), «La sesión de otro dispositivo deja de valer», «Las sesiones de otras personas siguen abiertas», «Sexto intento tras cinco fallos» (`429` con `Retry-After` ≤ 900), «El bloqueo no afecta al inicio de sesión» y que la respuesta `204` renueva la cookie de la sesión actual. Verificar: los tests fallan.
- [x] 5.2 GREEN: escribir `api/me-password.ts` con el esquema de Zod y los mensajes de D-66, el código `INVALID_CURRENT_PASSWORD` en `api/errors.ts` y los códigos `TOO_SHORT` y `SAME_AS_CURRENT` en `FieldError` de `api/validation.ts`; montar la ruta en `createApp` con `requireSessionAllowingTemporaryPassword` y recibir el servicio `changePassword` en `AppDependencies`. Adaptar los tests existentes de `createApp` a la nueva dependencia sin cambiar lo que comprueban. Verificar: los tests de 5.1 y todos los de `src/backend` pasan.

## 6. Persistencia y cableado

- [x] 6.1 [MANUAL] RED: tests de integración de `PrismaAccountRepository.changePassword` en su esquema (D-63): actualiza `passwordHash` y pone `mustChangePassword` a `false`; borra las demás sesiones de la cuenta y conserva la de `keepTokenHash`; no toca las sesiones de otras cuentas. Verificar: con la base de datos levantada, `npm run test:integration` falla en los tests nuevos.
- [x] 6.2 [MANUAL] GREEN: implementar `changePassword` en `infrastructure/prisma/account-repository.ts` con `prisma.$transaction` (D-67) y cablear en `main.ts` el servicio `createChangePassword` con su propio `FailureLimiter` (`PASSWORD_CHANGE_LIMITS`) y el `SystemClock`. Verificar: `npm run test:integration` pasa, `npm test -w src/backend` y `npm run typecheck -w src/backend` siguen en verde y el test de proceso de arranque sigue pasando.
- [x] 6.3 REFACTOR: revisar `api/`, `application/` y `domain/` (nombres, duplicación entre `login` y `change-password`, mensajes en español idénticos a la spec, que ninguna respuesta incluya `passwordHash` y que el comentario de `requireSession` explique cuándo permitir la contraseña temporal) sin cambiar el comportamiento. Verificar: `npm test -w src/backend`, `npm run typecheck` y `npm run check:layers` siguen en verde.

## 7. Interfaz: cambio de contraseña

- [x] 7.1 RED: tests de `app/api/client.ts` con `fetch` simulado: `changePassword` devuelve `ok` con `204`, `invalid-new-password` con su `reason` (`TOO_SHORT`, `SAME_AS_CURRENT` u otro) con `400`, `unauthenticated` con `401`, `invalid-current-password` con `403`, `throttled` con los segundos de `Retry-After` con `429`, y `unavailable` con `5xx` o si `fetch` rechaza. Verificar: `npm test -w src/frontend` falla en los tests nuevos.
- [x] 7.2 GREEN: añadir `changePassword` y su tipo de resultado a `app/api/client.ts` (D-69). Verificar: los tests de 7.1 pasan.
- [x] 7.3 RED: tests de `ChangePasswordScreen` con Testing Library y user-event. Cubren «Cambio correcto» (avisa a quien la usa y envía `{ currentPassword, newPassword }`), «Campos vacíos en la pantalla de cambio» y «Nueva contraseña no válida antes de enviar» (los mensajes exactos y ninguna llamada), «Contraseña actual incorrecta en la pantalla», «Demasiados intentos en la pantalla» (`Retry-After: 600`), «La sesión había caducado» (`401`), el modo `required` (aviso, «Cerrar sesión» y sin «Cancelar»), el modo `voluntary` («Cancelar» sin llamada a la API) y el botón desactivado mientras envía. Verificar: los tests fallan.
- [x] 7.4 GREEN: escribir `app/ChangePasswordScreen.tsx` con `react-hook-form` y `zodResolver`, los atributos `autoComplete` de D-69 y sus estilos pensados primero para el móvil en `app/styles.css`. Verificar: los tests de 7.3 pasan y `npm run typecheck -w src/frontend` no da errores.
- [x] 7.5 RED: tests de `App`, `HomeScreen` y `LoginScreen`. Cubren «Entrar con contraseña temporal» (lleva a la pantalla obligatoria), «Entrar con credenciales correctas» (lleva al inicio), «Cambio obligatorio al volver con la sesión abierta», «Cerrar sesión desde el cambio obligatorio», «Cambio voluntario desde el inicio», «Cancelar el cambio voluntario», el aviso «Tu contraseña se ha cambiado.» en el inicio tras un `204`, «Aviso de contraseña temporal» y «Botón para cambiar la contraseña» (el inicio ya no muestra el aviso). Sustituir el test actual del aviso en `HomeScreen`, que cambia con el requisito modificado. Verificar: los tests nuevos fallan.
- [x] 7.6 GREEN: añadir a `app/App.tsx` los estados de D-69 (cambio obligatorio y voluntario) y a `app/HomeScreen.tsx` el botón «Cambiar contraseña» y el aviso tras el cambio, quitando el aviso de contraseña temporal. Verificar: los tests de 7.5 y todos los de `src/frontend` pasan, y `npm run typecheck -w src/frontend` no da errores.
- [x] 7.7 REFACTOR: sacar `tooManyAttemptsMessage(seconds)` a `app/messages.ts` y el botón «Cerrar sesión» a un componente `LogoutButton` que usan `HomeScreen` y `ChangePasswordScreen` (D-69); revisar los textos (idénticos a la spec) y el CSS (sin anchos fijos), sin cambiar el comportamiento. Verificar: `npm test -w src/frontend` y `npm run build -w src/frontend` siguen en verde.

## 8. Comprobación de punta a punta y validación del slice

- [x] 8.1 [MANUAL] Flujo completo de S-01 (S-01-G5) con la aplicación arrancada, en `npm run dev` y en `npm run build` con `npm start`, en Edge a 360 px y en escritorio, sobre una instalación hecha por la persona (el agente nunca lee ni escribe `.env`):
  - Entrar con un responsable con contraseña temporal y ver la pantalla de cambio obligatorio, sin forma de llegar al inicio.
  - Probar los errores de la pantalla (vacíos, 11 caracteres, igual a la actual, no coinciden y actual incorrecta).
  - Cambiar la contraseña, ver el inicio con «Tu contraseña se ha cambiado.», salir y volver a entrar con la nueva; la temporal ya no entra.
  - Con dos sesiones abiertas (dos navegadores), cambiar la contraseña desde una y ver que la otra vuelve a la pantalla de acceso al recargar.
  - Cambio voluntario desde el inicio, con «Cancelar» y con un cambio correcto.
  - Sin desplazamiento horizontal en ninguna pantalla.

  Lo hace la persona, o el agente con el MCP de Playwright si la persona lo autoriza. Verificar: lo comprobado en cada dispositivo queda anotado para `VALIDATION.md` (S-01-G5, G-06).

  Estado (2026-12-08): hecho por el agente con el MCP de Playwright, autorizado por la persona, con una desviación anotada en `VALIDATION.md`: la instalación no es la de la persona, sino una base de datos de prueba aislada (`e2e_password_change`) que el agente instaló con sus propias variables de entorno y borró al terminar, porque las contraseñas temporales de la persona están en su `.env`.
- [x] 8.2 Ejecutar la suite completa: `npm run check`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:integration` y `openspec validate add-password-change --strict`. Verificar: todo en verde, con las salidas anotadas para `VALIDATION.md`.
- [x] 8.3 Redactar `openspec/changes/add-password-change/VALIDATION.md` a partir de `docs/templates/VALIDATION.md`, rellenando las secciones 1 a 8 solo con lo que de verdad se ha ejecutado: cada escenario de la spec con su test, el gate del slice S-01 completo (S-01-G1, S-01-G3 y S-01-G4 con los tests que siguen en verde y la ejecución de CI; S-01-G2 con la cookie y el `403 PASSWORD_CHANGE_REQUIRED`; S-01-G5 con 8.1) y G-01 a G-08 según apliquen. La sección 9 (firma) queda vacía.
- [x] [MANUAL] Validación registrada en VALIDATION.md y firmada por la persona responsable

## Workflow follow-up

- Cuando la persona apruebe la propuesta, sustituir el cuerpo de la sub-issue #21 por el resumen de `proposal.md` (problema, alcance, fuera de alcance y endpoints) con el MCP de GitHub.
- La PR dice `Closes #21` y `Closes #8`, porque es el último change abierto de S-01; su `VALIDATION.md` cubre el gate del slice.
- Al archivar, sincronizar las specs en `openspec/specs/` y actualizar la fila de S-01 en la tabla de progreso de `03-slices.md` (estado «Hecho» y fecha de archivado de `add-password-change`).

# Tasks

Las rutas de los grupos 2 a 6 son relativas a `src/backend/`, y sus tests van en `src/backend/test/`. Las del grupo 7 son relativas a `src/frontend/`, y sus tests van en `src/frontend/test/`.

## 1. Contrato

- [x] 1.1 Actualizar `docs/initiatives/expense-tracker-mvp/02-solution.md` con lo aprobado por la persona en la propuesta, antes de escribir código (regla 6.7):
  - Sección 4.1, fila de `POST /api/v1/expenses`: «Qué hace» precisa la respuesta `201` `{ id, date, amountCents, category, concept, period, status, author: { id, name }, createdAt }` y que el concepto se guarda sin espacios al principio ni al final; los errores añaden a los cinco códigos de detalle que ya lista `REQUIRED` (falta o vacío, también un concepto solo con espacios) e `INVALID` (forma o tipo incorrectos, fecha inexistente, importe no entero o mayor que 2.147.483.647).
  - Campo *Fecha*: anotar la actualización en `add-expense-registration`.

  Verificar: el diff solo toca esas líneas y `npm run check` pasa.

## 2. Días del calendario (domain)

- [x] 2.1 RED: tests de dominio de `domain/calendar.ts` (D-70): `isLocalDate` con `2026-02-28`, `2028-02-29` (válidos), `2026-02-29`, `2026-02-30`, `2026-13-01`, `05/12/2026` y `2026-12-05T10:00:00Z` (no válidos); `localDateOf` con `Europe/Madrid` a ambos lados de la medianoche en invierno (`2026-12-31T22:59:59Z` y `2026-12-31T23:00:00Z`) y en verano (`2026-07-31T21:59:59Z` y `2026-07-31T22:00:00Z`); `addDays` cruzando mes, año y un 29 de febrero, con días negativos (`2026-12-09` menos 90 es `2026-09-10`); `monthOfDate`; `nextMonth` de `2026-12` y de `2026-01`. Verificar: `npm test -w src/backend` falla en los tests nuevos.
- [x] 2.2 GREEN: añadir `LocalDate`, `isLocalDate`, `localDateOf`, `addDays`, `monthOfDate` y `nextMonth` a `domain/calendar.ts`, con `Date.UTC` por dentro y sin leer el reloj. Verificar: los tests de 2.1 y los existentes de `calendar` pasan, y `npm run check:layers` pasa.

## 3. Reglas del gasto y del periodo (domain)

- [x] 3.1 RED: tests de dominio de `checkExpenseData` con `today` `2026-12-09` (D-71): fecha de hoy aceptada, mañana `DATE_IN_FUTURE`, `2026-09-10` aceptada, `2026-09-09` `DATE_TOO_OLD`, `2026-02-30` `INVALID`; importe `0` y `-500` `AMOUNT_NOT_POSITIVE`, `12.5` y `2147483648` `INVALID`, `2147483647` aceptado; las cinco categorías aceptadas y `FUEL` `UNKNOWN_CATEGORY`; concepto `""` y `"   "` `REQUIRED`, 201 caracteres `CONCEPT_LENGTH`, 200 aceptado y 200 rodeado de espacios aceptado y devuelto recortado; las cuatro violaciones a la vez en el orden `date`, `amountCents`, `category`, `concept`. Verificar: los tests fallan.
- [x] 3.2 GREEN: escribir `domain/expenses.ts` con `CATEGORIES`, `AMOUNT_CENTS_MAX`, `CONCEPT_MAX_LENGTH`, `MAX_DATE_AGE_DAYS`, los tipos `ExpenseViolation`, `ExpenseData`, `NewExpense` y `Expense`, el puerto `ExpenseRepository` con el comentario de la transacción (D-73) y `checkExpenseData`. Verificar: los tests de 3.1 pasan y `npm run check:layers` pasa.
- [x] 3.3 RED: tests de dominio de `assignPeriod` e `isOpen` (D-72) que cubren los escenarios de `specs/periods/spec.md` (fecha anterior al inicio, en el inicio, posterior, último día del mes anterior al inicio; la fecha nunca cambia) y, con `closedMonths` `{2026-12, 2027-01}` e inicio `2026-11`, que una fecha de diciembre va a `2027-02`. Verificar: los tests fallan.
- [x] 3.4 GREEN: escribir `domain/periods.ts` con `PeriodState`, el puerto `PeriodRepository` (comentando que `closedMonths` está vacío hasta S-07), `isOpen` y `assignPeriod`. Verificar: los tests de 3.3 pasan y `npm run check:layers` pasa.

## 4. Apuntar un gasto (application)

- [x] 4.1 RED: tests de aplicación de `createRegisterExpense` con repositorios en memoria, `FixedClock` y la zona `Europe/Madrid`. Cubren «Un miembro apunta un gasto» (el gasto guardado tiene la autora, el periodo, `PENDING` y `createdAt` igual a `clock.now()`), «La creación queda en el historial» (un único evento `CREATED` con la autora y el mismo instante), «Concepto sin espacios sobrantes», un gasto no válido que devuelve `invalid` con sus violaciones y no guarda nada, «Fecha anterior al mes de inicio» y los dos escenarios de la frontera de UTC con Madrid («Primer día del año en Madrid y último en UTC» y «Último día del mes en Madrid y primero del siguiente en otra zona»). Verificar: los tests fallan.
- [x] 4.2 GREEN: añadir a `test/support/in-memory-repositories.ts` los gastos y eventos de `InMemoryStore`, `InMemoryExpenseRepository` (con el nombre del autor tomado de las cuentas) e `InMemoryPeriodRepository` (lee `store.installation`), y escribir `application/register-expense.ts` con el flujo de D-74. Verificar: los tests de 4.1 pasan y `npm run check:layers` pasa.

## 5. Endpoint `POST /api/v1/expenses`

- [x] 5.1 RED: tests de endpoint en `test/api/expenses.test.ts` con supertest sobre `createApp`, el servicio real, repositorios en memoria y `FixedClock` (`test/api/support.ts` y `test/api/auth-support.ts`). Cubren todos los escenarios de API de `specs/expenses/spec.md` («Apuntar un gasto propio», «Validación de los datos del gasto», «Fecha del gasto contada desde hoy en la zona de la instalación» y «Permisos para apuntar un gasto», incluidos `401` y `403 PASSWORD_CHANGE_REQUIRED` sin crear nada) y los de `specs/periods/spec.md`, comprobando la forma completa de la respuesta `201` y que cada detalle de `400` lleva `field`, `code` y un `message` en español. Verificar: los tests fallan.
- [x] 5.2 GREEN: escribir `api/expenses.ts` (`expensesRouter`, esquema de Zod de solo tipos, mensajes de D-71 y `toExpenseResponse`), ampliar `FieldError.code` con los códigos de `ExpenseViolation`, recibir `registerExpense` en `AppDependencies` y montar el router en `createApp` con `requireSession` (D-65). Añadir `unreachableRegisterExpense` a `testApp` y adaptar los tests existentes de `createApp` a la nueva dependencia sin cambiar lo que comprueban. Verificar: los tests de 5.1 y todos los de `src/backend` pasan.

## 6. Persistencia y cableado

- [x] 6.1 [MANUAL] RED: tests de integración en `test/integration/prisma-expense-repositories.test.ts`, en su esquema (D-63): `PrismaExpenseRepository.create` guarda el gasto `PENDING` y un único evento `CREATED` con la autora y el mismo instante que `createdAt`, y devuelve el autor con su nombre; los días `2026-11-30`, `2026-12-01` y `2027-01-01` se leen de vuelta iguales como texto; `PrismaPeriodRepository.state()` devuelve el `startMonth` de la instalación y ningún mes cerrado. Verificar: con la base de datos levantada, `npm run test:integration` falla en los tests nuevos.
- [x] 6.2 [MANUAL] GREEN: añadir a `prisma/schema.prisma` los modelos y enums de D-73 y las relaciones inversas en `User`; generar la migración con `npm run db:migrate:dev -- --name add_expenses` (paso irreversible sobre la base de datos local de desarrollo: la crea y la aplica; nunca se edita a mano) y ejecutar `npm run db:generate`; escribir `infrastructure/prisma/expense-repository.ts` y `infrastructure/prisma/period-repository.ts` con la conversión del día solo en UTC; cablear en `main.ts` `createRegisterExpense` con `config.timezone` y el `SystemClock`. Verificar: `npm run test:integration` pasa, `npm test -w src/backend` y `npm run typecheck -w src/backend` siguen en verde y el test de proceso de arranque sigue pasando.
- [x] 6.3 REFACTOR: revisar `api/`, `application/`, `domain/` e `infrastructure/` (nombres, mensajes en español idénticos a D-71, comentario de los dos pasos de validación en `api/expenses.ts`, que el dominio no importe nada de Express ni de Prisma) sin cambiar el comportamiento. Verificar: `npm test -w src/backend`, `npm run typecheck` y `npm run check:layers` siguen en verde.

## 7. Interfaz: formulario de alta

- [x] 7.1 RED: tests de `app/money.ts` y `app/dates.ts` (D-75): `parseEuros` con cada formato aceptado y rechazado de «Importe en euros en el formulario» y su `reason` (`FORMAT`, `TOO_MANY_DECIMALS`, `NOT_POSITIVE`, `TOO_LARGE`), `0,10`, `19,99`, `1234,56`, `21474836,47` y `21474836,48`; `formatEuros` de `1250`, `10` y `123456`; `monthLabel` de `2026-01` y `2026-12`; `todayInBrowser` con el reloj fijado con `vi.setSystemTime`. Verificar: `npm test -w src/frontend` falla en los tests nuevos.
- [x] 7.2 GREEN: escribir `app/money.ts` (sin `parseFloat`), `app/dates.ts` y `app/categories.ts` (códigos y etiquetas en el orden de la spec). Verificar: los tests de 7.1 pasan.
- [x] 7.3 RED: tests de `app/api/client.ts` con `fetch` simulado: `registerExpense` devuelve `ok` con el gasto con `201`, `invalid` con los códigos por campo con `400`, `unauthenticated` con `401`, y `unavailable` con `403`, `5xx` o si `fetch` rechaza. Verificar: los tests nuevos fallan.
- [x] 7.4 GREEN: añadir `registerExpense`, el tipo `Expense` y su tipo de resultado a `app/api/client.ts`. Verificar: los tests de 7.3 pasan.
- [x] 7.5 RED: tests de `ExpenseFormScreen` con Testing Library, user-event, `fetch` simulado y el reloj del navegador fijado. Cubren «Abrir el formulario» (fecha propuesta y cinco etiquetas), «Apuntar en un solo paso» (cuerpo enviado y botón desactivado mientras envía), «Cancelar», «Campos vacíos en el formulario», «Concepto demasiado largo en el formulario», los cuatro mensajes del importe sin llamada a la API, «Fecha rechazada por la API» (los tres mensajes, sin perder lo escrito), «La sesión había caducado» y «Servicio no disponible al guardar». Verificar: los tests fallan.
- [x] 7.6 GREEN: escribir `app/ExpenseFormScreen.tsx` con `react-hook-form`, `zodResolver`, los campos de D-75 (`type="date"` con `max`, importe con `inputMode="decimal"`, `select` y concepto sin `maxLength`) y sus estilos pensados primero para el móvil en `app/styles.css`. Verificar: los tests de 7.5 pasan y `npm run typecheck -w src/frontend` no da errores.
- [x] 7.7 RED: tests de `App` y `HomeScreen`: el inicio muestra «Apuntar gasto»; pulsarlo abre el formulario; «Cancelar» vuelve al inicio; un `201` vuelve al inicio con «Aviso del gasto apuntado» y con «Periodo distinto del mes de la fecha»; un `401` lleva a la pantalla de acceso. Los tests actuales de `HomeScreen` y `App` siguen sin cambios. Verificar: los tests nuevos fallan.
- [x] 7.8 GREEN: añadir a `app/App.tsx` el estado del formulario de D-75 con la construcción del aviso, y a `app/HomeScreen.tsx` el botón «Apuntar gasto». Verificar: los tests de 7.7 y todos los de `src/frontend` pasan, y `npm run typecheck -w src/frontend` no da errores.
- [x] 7.9 REFACTOR: revisar los textos (idénticos a la spec), que toda conversión entre euros y céntimos pase por `money.ts` y el CSS (sin anchos fijos), sin cambiar el comportamiento. Verificar: `npm test -w src/frontend` y `npm run build -w src/frontend` siguen en verde.

## 8. Comprobación de punta a punta y validación

- [x] 8.1 [MANUAL] Prueba de punta a punta con la aplicación arrancada sobre una base desechable de `npm run e2e:db` (cuentas con contraseñas aleatorias; nunca la instalación ni las credenciales de la persona), en Edge a 360 px y en escritorio, en este orden:
  1. Paso irreversible: `npm run e2e:db -- up`, que crea la base, aplica desde cero todas las migraciones, incluida `add_expenses`, e instala. Anotar la salida de las migraciones (G-08).
  2. `npm run e2e:db -- run dev`; entrar con un responsable de la base desechable y cambiar su contraseña temporal.
  3. En el inicio, pulsar «Apuntar gasto»: la fecha propuesta es la de hoy y el importe saca el teclado decimal en el móvil emulado.
  4. Probar los errores del formulario (vacíos, `12,505`, `1.234,50`, `0`, concepto de 201 caracteres) y una fecha de hace 91 días rechazada por la API.
  5. Apuntar un gasto con fecha de este mes y otro con fecha del mes anterior al inicio: ver los dos avisos, el segundo con «(su fecha es de …)».
  6. Medir con la sesión iniciada el tiempo de apuntar un gasto desde el inicio en el móvil emulado (S-02-G3, D-24).
  7. Comprobar que no hay desplazamiento horizontal en el formulario ni en el inicio.
  8. `npm run e2e:db -- down`.

  Lo hace la persona, o el agente con el MCP de Playwright si la persona lo autoriza. Verificar: lo comprobado en cada dispositivo y el tiempo medido quedan anotados para `VALIDATION.md` (G-06, G-08, S-02-G3).

  Estado (2026-12-09): hecho por el agente con el MCP de Playwright, con la autorización permanente de la persona para las tareas `[MANUAL]` de comprobación. Desviaciones, anotadas para `VALIDATION.md`: el teclado decimal solo se comprueba por el atributo `inputMode="decimal"` (Edge de escritorio a 360 px no muestra teclado); el tiempo (4,8 s) lo midió el agente escribiendo de forma automatizada, no una persona; el concepto largo de prueba tenía 202 caracteres, no 201.
- [x] 8.2 Ejecutar la suite completa: `npm run check`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:integration` y `openspec validate add-expense-registration --strict`; después, preparar el cambio con `git add -A` y ejecutar `npx --no-install lefthook run pre-commit`, para que gitleaks y los demás hooks lo vean antes de validar nada. Verificar: todo en verde, con las salidas anotadas para `VALIDATION.md`.
- [x] 8.3 Ejecutar `/openspec-verify-change` sobre el estado final del change. Corregir sus problemas críticos antes de seguir (la firma pendiente es esperada) y llevar a la persona cada aviso o sugerencia que quede abierto para que decida. Verificar: el resultado y las decisiones de la persona quedan anotados para `VALIDATION.md`.
- [x] 8.4 Redactar `openspec/changes/add-expense-registration/VALIDATION.md` a partir de `docs/templates/VALIDATION.md`, rellenando las secciones 1 a 9 solo con lo que de verdad se ha ejecutado: cada escenario de las specs con su test, G-01 a G-08 según apliquen (G-05 con los tests de bordes de fecha, G-07 con el gasto y su evento en una transacción, G-08 con la migración `add_expenses`), S-02-G1 con los tests de dominio de la asignación, S-02-G3 con el tiempo medido en 8.1, el resultado de 8.3 y las decisiones de la persona. La sección 10 (firma) queda vacía. Verificar: el fichero existe y `npm run check` pasa.
- [x] [MANUAL] Validación registrada en VALIDATION.md y firmada por la persona responsable

## Workflow follow-up

- Cuando la persona apruebe la propuesta, sustituir el cuerpo de la sub-issue #22 por el resumen de `proposal.md` (problema, alcance, fuera de alcance y endpoints) con el MCP de GitHub.
- La PR dice `Closes #22`. No cierra #9: `add-my-expenses-list` (#23) es el último change de S-02 y su `VALIDATION.md` cubrirá el gate del slice (S-02-G2, y S-02-G1 y S-02-G3 citando este change).
- Al archivar, sincronizar las specs en `openspec/specs/` (capacidades nuevas `expenses` y `periods`) y actualizar la fila de S-02 en la tabla de progreso de `03-slices.md` (fecha de archivado de `add-expense-registration`; el slice sigue pendiente).

# Validación: `add-expense-registration`

## 1. Qué se ejecutó

- **Commit validado:** `9bda977` en `feat/add-expense-registration`, sobre `427efb4` (harness-v1.2.0). Lo validado fue su árbol de trabajo, preparado entero con `git add -A` antes de los hooks (sección 6). Entre la validación y el commit solo cambiaron `tasks.md` y este archivo, y desde el commit solo ha cambiado este archivo (esta línea y la de Git de la sección 9).
- **Entorno:** equipo local (Windows 11) con PostgreSQL 16 en Docker.
  - **Tests de integración:** usaron su esquema `it_<marca de tiempo>` de siempre (D-63).
  - **Migración:** `npm run db:migrate:dev -- --name add_expenses` creó la migración y la aplicó a la base local de desarrollo de la persona (`expense_tracker`). Es el paso irreversible previsto en la tarea 6.2: solo crea tablas y tipos nuevos, vacíos.
  - **Prueba de punta a punta (tarea 8.1):** se hizo sobre la base desechable `e2e_20261209095748` de `npm run e2e:db`, con los responsables de prueba que crea el script y sus contraseñas temporales inventadas. No se leyó `.env` ni se usaron la instalación ni las credenciales de la persona. La base se borró al terminar.
- **Navegador:** Edge con el MCP de Playwright (perfil en memoria, idioma `en-US`), a 360 × 740 px y a 1280 × 800 px, con la aplicación en `npm run e2e:db -- run dev`. Lo hizo el agente con la autorización permanente de la persona para las tareas `[MANUAL]` de comprobación.
- **Ejecutado por:** el agente (Claude Code), el 2026-12-09 de 10:46 a 11:15. **Pendiente de firma.**

## 2. Criterios de aceptación recorridos

Rutas de los tests relativas a `src/backend/test/` (backend) y `src/frontend/test/` (frontend). «En real» se refiere a la tarea 8.1.

### `expenses`

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Apuntar un gasto propio | Un miembro apunta un gasto | Pasa | `api/expenses.test.ts` › «Un miembro apunta un gasto: 201 con el gasto completo, Pendiente y con ella como autora». `application/register-expense.test.ts` › «Un miembro apunta un gasto…». En real, un responsable apuntó tres gastos; en la base desechable quedaron `PENDING`, con su autor y el periodo `2026-12`. Desde la interfaz no hay miembros todavía: solo existen los dos responsables de la instalación. |
| Apuntar un gasto propio | Un responsable apunta un gasto | Pasa | `api/expenses.test.ts` › «Un responsable apunta un gasto: 201 con él como autor». En real: el gasto de «Responsable Prueba Uno», con la autora como `actorId` de su evento. |
| Apuntar un gasto propio | Autor, periodo y estado los pone el sistema | Pasa (solo tests) | `api/expenses.test.ts` › «Autor, periodo y estado los pone el sistema». La interfaz nunca envía esos campos. |
| Apuntar un gasto propio | Concepto sin espacios sobrantes | Pasa | `api/expenses.test.ts` y `application/register-expense.test.ts` › «Concepto sin espacios sobrantes». En real: `"  Taxi al aeropuerto  "` quedó guardado como `[Taxi al aeropuerto]`. |
| Apuntar un gasto propio | La creación queda en el historial | Pasa | `api/expenses.test.ts` y `application/register-expense.test.ts` › «La creación queda en el historial…». Integración: `prisma-expense-repositories.test.ts` › «create guarda un único evento CREATED con la autora y el mismo instante que createdAt». En real, por SQL: cada gasto tiene un evento `CREATED`, con `actor_is_author = t` y `same_instant = t`. |
| Validación de los datos del gasto | Importe de cero o negativo | Pasa | `api/expenses.test.ts` › «Importe de cero o negativo (0 / -500)…». `domain/expenses.test.ts` › «rechaza 0 / -500 con AMOUNT_NOT_POSITIVE». En real, la interfaz lo para antes de enviar (`0`). |
| Validación de los datos del gasto | Importe que no es un entero de céntimos o es demasiado alto | Pasa (solo tests) | `api/expenses.test.ts` › «Importe que no es un entero… (12.5 / "1250" / 2147483648): INVALID». `domain/expenses.test.ts` › «rechaza … con INVALID». La interfaz siempre envía enteros. |
| Validación de los datos del gasto | Importe máximo aceptado | Pasa (solo tests) | `api/expenses.test.ts` › «Importe máximo aceptado». `domain/expenses.test.ts` › «acepta el máximo, 2147483647». |
| Validación de los datos del gasto | Categoría fuera de la lista | Pasa (solo tests) | `api/expenses.test.ts` › «Categoría fuera de la lista». `domain/expenses.test.ts` › «rechaza "FUEL" / "meals_allowance" / "Dietas" con UNKNOWN_CATEGORY». La interfaz solo ofrece las cinco. |
| Validación de los datos del gasto | Las cinco categorías se aceptan | Pasa | `api/expenses.test.ts` › «Las cinco categorías se aceptan: …» (cinco casos). En real: Dietas, Desplazamientos y Material de oficina guardados. |
| Validación de los datos del gasto | Concepto vacío o solo con espacios | Pasa (solo tests) | `api/expenses.test.ts` › «Concepto vacío o solo con espacios ("" / "   "): REQUIRED». La interfaz lo para antes de enviar. |
| Validación de los datos del gasto | Concepto demasiado largo | Pasa (solo tests) | `api/expenses.test.ts` › «Concepto demasiado largo». La interfaz lo para antes de enviar. |
| Validación de los datos del gasto | Concepto de 200 caracteres | Pasa (solo tests) | `api/expenses.test.ts` › «Concepto de 200 caracteres, también rodeado de espacios». |
| Validación de los datos del gasto | Fecha con otra forma o que no existe | Pasa (solo tests) | `api/expenses.test.ts` › «Fecha con otra forma o que no existe (…): INVALID» (tres casos). `domain/calendar-dates.test.ts` › `isLocalDate`. |
| Validación de los datos del gasto | Campos que faltan | Pasa (solo tests) | `api/expenses.test.ts` › «Campos que faltan: un REQUIRED para cada uno». |
| Validación de los datos del gasto | Varios datos no válidos a la vez | Pasa (solo tests) | `api/expenses.test.ts` › «Varios datos no válidos a la vez: un detalle por cada campo». `domain/expenses.test.ts` › «devuelve las cuatro violaciones a la vez…». |
| Fecha del gasto contada desde hoy en la zona de la instalación | Fecha de hoy | Pasa | `api/expenses.test.ts` › «Fecha de hoy». `domain/expenses.test.ts` › «acepta la fecha de hoy». En real, el formulario propuso `2026-12-09` y se guardaron gastos con fecha de ese mes. |
| Fecha del gasto contada desde hoy en la zona de la instalación | Fecha de mañana | Pasa (solo tests) | `api/expenses.test.ts` › «Fecha de mañana». En real, el campo de fecha tiene `max="2026-12-09"`. |
| Fecha del gasto contada desde hoy en la zona de la instalación | Exactamente 90 días | Pasa (solo tests) | `api/expenses.test.ts` › «Exactamente 90 días». `domain/calendar-dates.test.ts` › «2026-12-09 menos 90 días es 2026-09-10». |
| Fecha del gasto contada desde hoy en la zona de la instalación | 91 días | Pasa | `api/expenses.test.ts` › «91 días». En real: con la fecha `2026-09-09`, la API respondió `400` (registrado en la consola) y la pantalla mostró «La fecha no puede tener más de 90 días.». |
| Fecha del gasto contada desde hoy en la zona de la instalación | Primer día del año en Madrid y último en UTC | Pasa (solo tests) | `api/expenses.test.ts` y `application/register-expense.test.ts` › «Primer día del año en Madrid y último en UTC…», con `FixedClock`. `domain/calendar-dates.test.ts` › `localDateOf` en invierno y en verano. En real habría que esperar a esa hora. |
| Fecha del gasto contada desde hoy en la zona de la instalación | Último día del mes en Madrid y primero del siguiente en otra zona | Pasa (solo tests) | `api/expenses.test.ts` y `application/register-expense.test.ts` › «Último día del mes en Madrid y primero del siguiente en otra zona…», con `FixedClock`. |
| Permisos para apuntar un gasto | Sin sesión | Pasa (solo tests) | `api/expenses.test.ts` › «Sin sesión: 401 UNAUTHENTICATED y no se crea ningún gasto». |
| Permisos para apuntar un gasto | Con contraseña temporal | Pasa (solo tests) | `api/expenses.test.ts` › «Con contraseña temporal: 403 PASSWORD_CHANGE_REQUIRED y no se crea ningún gasto». En real, con la contraseña temporal la interfaz lleva al cambio obligatorio y no deja llegar al formulario. |
| Formulario para apuntar un gasto | Abrir el formulario | Pasa | `ExpenseFormScreen.test.tsx` › «Abrir el formulario: la fecha de hoy del navegador, el resto vacío y las cinco categorías». `HomeScreen.test.tsx` › «Formulario para apuntar un gasto: el inicio ofrece «Apuntar gasto» y pulsarlo lo abre». En real (360 px y escritorio): fecha `2026-12-09`, importe y concepto vacíos, «Elige una categoría» y las cinco etiquetas en orden. |
| Formulario para apuntar un gasto | Apuntar en un solo paso | Pasa | `ExpenseFormScreen.test.tsx` › «Apuntar en un solo paso: envía el gasto en céntimos y desactiva el botón hasta la respuesta». En real, tres gastos en un solo paso, uno de ellos enviado con Intro desde el concepto. |
| Formulario para apuntar un gasto | Cancelar | Pasa (solo tests) | `ExpenseFormScreen.test.tsx` › «Cancelar: vuelve sin llamar a la API». `App-expenses.test.tsx` › «Abrir el formulario desde el inicio y Cancelar…». En real no se pulsó. |
| Formulario para apuntar un gasto | Campos vacíos en el formulario | Pasa | `ExpenseFormScreen.test.tsx` › «Campos vacíos en el formulario…». En real (360 px), sin ninguna petición: «Indica la fecha del gasto.», «Indica el importe.», «Elige una categoría.» y «Escribe el concepto.». |
| Formulario para apuntar un gasto | Concepto demasiado largo en el formulario | Pasa (desviación) | `ExpenseFormScreen.test.tsx` › «Concepto demasiado largo en el formulario» (201 caracteres). En real se probó con 202 caracteres en lugar de 201: «El concepto admite como máximo 200 caracteres.», sin enviar. |
| Importe en euros en el formulario | Formatos aceptados | Pasa | `money.test.ts` › «acepta "12" / "12,5" / "12,50" / "12.5" / "12.50" …», con `parseEuros`, la única conversión que usa el formulario. `ExpenseFormScreen.test.tsx` envía `1250` para `12,50`. En real: `12,50` → `1250`, `23.9` → `2390` y `4,80` → `480` en la base desechable. |
| Importe en euros en el formulario | Céntimos exactos | Pasa (solo tests) | `money.test.ts` › «acepta "0,10" / "19,99" / "1234,56" …». |
| Importe en euros en el formulario | Más de dos decimales | Pasa | `ExpenseFormScreen.test.tsx` › «Importe "12,505"…». `money.test.ts`. En real: «El importe admite como máximo dos decimales.». |
| Importe en euros en el formulario | Formato no válido | Pasa | `ExpenseFormScreen.test.tsx` › «Importe "1.234,50" / "-12" / "12 €" / "doce"…». En real, con `1.234,50`: «Escribe el importe en euros, sin puntos de miles; por ejemplo, 12,50.». |
| Importe en euros en el formulario | Importe de cero | Pasa | `ExpenseFormScreen.test.tsx` › «Importe "0" / "0,00"…». En real, con `0`: «El importe tiene que ser mayor que cero.». |
| Importe en euros en el formulario | Importe demasiado alto | Pasa (solo tests) | `ExpenseFormScreen.test.tsx` › «Importe "21474836,48": El importe es demasiado alto.…». |
| Respuesta de la API en el formulario | Aviso del gasto apuntado | Pasa | `App-expenses.test.tsx` › «Aviso del gasto apuntado…». En real: «Gasto apuntado: 12,50 € en Dietas, periodo diciembre de 2026.» y «Gasto apuntado: 4,80 € en Material de oficina, periodo diciembre de 2026.». |
| Respuesta de la API en el formulario | Periodo distinto del mes de la fecha | Pasa | `App-expenses.test.tsx` › «Periodo distinto del mes de la fecha: el aviso lo dice». En real, con la fecha `2026-11-20`: «Gasto apuntado: 23,90 € en Desplazamientos, periodo diciembre de 2026 (su fecha es de noviembre de 2026).». |
| Respuesta de la API en el formulario | Fecha rechazada por la API | Pasa | `ExpenseFormScreen.test.tsx` › «Fecha rechazada por la API (DATE_IN_FUTURE / DATE_TOO_OLD / INVALID)…». En real, `DATE_TOO_OLD`: el mensaje aparece junto a la fecha y los cuatro campos conservan lo escrito (`2026-09-09`, `8,40`, `MEALS_ALLOWANCE`, `Taxi al aeropuerto`). |
| Respuesta de la API en el formulario | La sesión había caducado | Pasa (solo tests) | `ExpenseFormScreen.test.tsx` › «La sesión había caducado: 401 lleva a la pantalla de acceso». `App-expenses.test.tsx` › «La sesión había caducado: un 401 lleva a la pantalla de acceso». |
| Respuesta de la API en el formulario | Servicio no disponible al guardar | Pasa (solo tests) | `ExpenseFormScreen.test.tsx` › «Servicio no disponible al guardar…» y «Servicio que no responde: el mismo mensaje». |

### `periods`

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Asignación del periodo contable al apuntar | Fecha anterior al mes de inicio | Pasa | `api/expenses.test.ts` › «Fecha anterior al mes de inicio». `domain/periods.test.ts` › «una fecha anterior al mes de inicio va al mes de inicio». En real, con mes de inicio `2026-12`: el gasto con fecha `2026-11-20` quedó con `period` `2026-12` y `date` `2026-11-20`. |
| Asignación del periodo contable al apuntar | Fecha en el mes de inicio | Pasa | `api/expenses.test.ts` › «Fecha en el mes de inicio». `domain/periods.test.ts`. En real, `2026-12-05` → `2026-12`. |
| Asignación del periodo contable al apuntar | Fecha posterior al mes de inicio | Pasa (solo tests) | `api/expenses.test.ts` › «Fecha posterior al mes de inicio». `domain/periods.test.ts` › «una fecha posterior al mes de inicio va a su propio mes». En real, el mes de inicio era el mes en curso. |
| Asignación del periodo contable al apuntar | Fecha del último día del mes anterior al inicio | Pasa (solo tests) | `api/expenses.test.ts` › «Fecha del último día del mes anterior al inicio». `domain/periods.test.ts`. |

## 3. Gate del slice

Este change no es el último de S-02. `add-my-expenses-list` (#23) cubre S-02-G2 y cita aquí S-02-G1 y S-02-G3.

| Id | Comprobación | Resultado | Evidencia |
|---|---|---|---|
| S-02-G1 | Un gasto con fecha anterior al mes de inicio queda en el mes de inicio; uno con fecha posterior, en su propio mes. | Pasa | `domain/periods.test.ts` (9 tests, entre ellos los que saltan meses cerrados) y la tabla `periods` de la sección 2. |
| S-02-G2 | Un miembro que pide el detalle de un gasto ajeno recibe `404`, y la lista con `scope=all` le responde `403`. | No aplica a este change | Lo cubre `add-my-expenses-list` (#23). |
| S-02-G3 | Apuntar un gasto desde el móvil con la sesión iniciada lleva menos de 30 segundos. | Pasa (desviación) | 4,8 s desde «Apuntar gasto» hasta el aviso, a 360 px, medidos por el agente escribiendo con Playwright carácter a carácter. No es una persona con un móvil real: la persona decidió aceptar esta medida (sección 7). |
| G-01 | `npm run check` pasa en local y en CI. | Pasa en local | Sección 6. La ejecución de CI llegará con la PR (sin push todavía). |
| G-02 | Cada escenario tiene un test que primero falló (RED) y después pasó (GREEN). | Pasa | Sección 2 (los 44 escenarios con su test) y la fila TDD de la sección 6. |
| G-03 | Reglas de capas. | Pasa | `npm run check:layers`: «Layer rules respected.». `domain/expenses.ts`, `domain/periods.ts` y `domain/calendar.ts` no importan nada de fuera de `domain`; `api/expenses.ts` llama a `registerExpense` y no usa Prisma. |
| G-04 | Permisos del endpoint nuevo. | Pasa | `401` y `403 PASSWORD_CHANGE_REQUIRED` en `api/expenses.test.ts`. Cualquier rol puede apuntar, así que no hay `403` por rol; la autoría no se elige: «Autor, periodo y estado los pone el sistema» comprueba que un `authorId` ajeno se ignora. |
| G-05 | Reglas de fecha con el reloj fijado, incluidos los bordes. | Pasa | `domain/calendar-dates.test.ts` (medianoche de Madrid en invierno y en verano, fin de mes y de año, 29 de febrero), `domain/expenses.test.ts` (hoy y mañana, 90 y 91 días) y los dos escenarios de la frontera de UTC con Madrid, en servicio y en endpoint. |
| G-06 | Flujos probados a mano en un móvil (o 360 px) y en escritorio. | Pasa (desviación) | Tarea 8.1, hecha por el agente con autorización. Sin desplazamiento horizontal en el formulario ni en el inicio (`scrollWidth` 360 = `clientWidth` 360). En escritorio el formulario se ve igual, centrado. El teclado decimal solo se comprueba por `inputMode="decimal"`. |
| G-07 | El estado guardado coincide con el último evento; cambios simultáneos con `409`. | Pasa | El gasto y su evento `CREATED` se escriben en una sola transacción (D-73). Integración: `prisma-expense-repositories.test.ts` › «si el autor no existe, no se guarda ni el gasto ni el evento». En real, por SQL: `PENDING` con un `CREATED`. No aplica el `409`: apuntar no es una transición sobre un gasto existente. |
| G-08 | Migración generada con `prisma migrate` y aplicada desde cero. | Pasa | `20261209095148_add_expenses`, generada con `npm run db:migrate:dev -- --name add_expenses`. `npm run e2e:db -- up` aplicó desde cero `20261208203521_add_accounts_sessions_installation` y `20261209095148_add_expenses`: «All migrations have been successfully applied.». |
| G-09 | `VALIDATION.md` firmado. | Pendiente | Sección 10, de la persona. |

## 4. Hallazgos

- **Corregido durante el apply:**
  - El test «Sin sesión» de `api/expenses.test.ts` fallaba por el propio test: el parámetro por defecto de su ayudante `post` convertía `undefined` en la cookie de Marta. Se cambió el ayudante para que `null` signifique «sin cookie». La comprobación no cambió.
  - Al generar `InMemoryExpenseRepository` con un script de shell, el mensaje de error de «autor inexistente» se perdió. Se restauró antes de seguir.
- **Corregido durante la validación:** nada.
- **Decisiones del apply que la spec no fija:**
  - **Esquema de forma de la API:** usa `.min(1)` en `date`, `category` y `concept`, para que `""` dé `REQUIRED` como piden la spec y D-71. D-71 decía «solo el tipo JSON»; la persona decidió dejarlo así y anotarlo aquí (sección 7). Lo cubre «Campos que faltan».
  - **Mensajes de la API:** los detalles de `400` no repiten el valor enviado, como en el resto de la API. Test: «los mensajes de los detalles están en español y no repiten el valor enviado». Para `category` con un tipo incorrecto, el mensaje es el mismo que para una categoría desconocida («La categoría no está en la lista.»).
  - **Textos de la interfaz que la spec no fija:** el título «Apuntar gasto»; las etiquetas «Fecha», «Importe en euros», «Categoría» y «Concepto»; la primera opción «Elige una categoría»; y el texto de ejemplo `12,50` en el importe.
  - **Códigos de la API en el formulario:** el formulario también traduce los códigos de importe, categoría y concepto que pueda devolver la API. Un `400` sin ningún detalle reconocible muestra «No se ha podido guardar el gasto. Inténtalo de nuevo.» (es una comprobación defensiva).
  - **Concepto:** el formulario envía el concepto ya recortado; la API lo recorta también.
  - **`formatEuros`:** muestra los importes sin separador de miles (`1234,56 €`), como se escriben. Test: `money.test.ts`.
  - **Campo de fecha:** tiene `display: block; min-width: 0` en el CSS, para que ningún navegador móvil lo haga más ancho que 360 px.
  - **Ayudantes de días:** `dates.ts` de la interfaz tiene su propio `monthOfDate` para el aviso.
  - **Test de integración añadido** a los que pedía la tarea 6.1: «si el autor no existe, no se guarda ni el gasto ni el evento» (atomicidad, G-07).
  - **Tests de `HomeScreen`:** la tarea 7.7 decía que los tests actuales no cambiarían. Como los tests también se compilan con `tsc`, la nueva prop obligatoria `onNewExpense` obliga a pasarla en su `setup`; no cambia ninguna comprobación. La persona lo aceptó (sección 7).
  - **Ficheros de test:** los tests nuevos de módulos que ya tenían tests van en ficheros aparte (`calendar-dates.test.ts`, `client-expenses.test.ts`, `App-expenses.test.tsx`). La persona decidió dejarlos así (sección 7).
- **Observaciones previas, no introducidas por este change:**
  - El campo de fecha se muestra con el formato del idioma del navegador, no con el de la página (`<html lang="es">`). El Edge de Playwright está en `en-US` y muestra `12/09/2026`; un navegador en español mostraría `09/12/2026`. El valor enviado es siempre `2026-12-09`. No requiere cambios.
- Ningún otro defecto encontrado.

## 5. Pruebas exploratorias

| Pregunta | Resultado |
|---|---|
| ¿Se puede enviar el formulario con Intro desde el último campo? | Sí. En real, el gasto de 4,80 € se envió con Intro desde el concepto y llegó el aviso. |
| ¿Qué errores registra la consola del navegador durante la prueba? | Solo los de las respuestas esperadas: el `401` de `GET /api/v1/me` antes de entrar y el `400` de la fecha de 91 días. |
| ¿Se guarda en la base de datos lo mismo que muestra el aviso? | Sí. Por SQL en la base desechable: fecha real, periodo, céntimos, categoría, concepto recortado, `PENDING` y un evento `CREATED` de la autora en el mismo instante que `createdAt`. |
| ¿Un día de fin de mes o de año cambia al guardarlo y leerlo? | No. Integración: `2026-11-30`, `2026-12-01`, `2026-12-31` y `2027-01-01` se leen iguales, también con `to_char` en SQL. |
| ¿La regla de asignación salta varios meses cerrados seguidos? | Sí, en dominio: `domain/periods.test.ts` › «salta los meses cerrados consecutivos hasta el primero abierto». Hoy no hay cierres en producción; llegan con S-07. |

## 6. Suite completa

| Ejecución | Resultado |
|---|---|
| Línea base (antes del change) | Backend 201 tests, frontend 66, integración 19, harness 198, todos en verde. Se deducen de los recuentos actuales menos los tests nuevos; el primer RED de integración mostró los 19 previos en verde. |
| Build | `npm run build` sin errores (frontend: `built in`, sin avisos nuevos). |
| Tests (después del change) | `npm test`: backend 313 tests en 27 ficheros, frontend 130 en 10, 0 fallos. `npm run test:integration`: 27 tests en 5 ficheros, 0 fallos. `npm run typecheck`: sin errores. |
| Harness | `npm run check` en verde: 198 tests del harness, «Layer rules respected.» y OpenSpec «Totals: 3 passed, 0 failed». `openspec validate add-expense-registration --strict`: «Change 'add-expense-registration' is valid». |
| Hooks de commit | `git add -A` y `npx --no-install lefthook run pre-commit` en verde antes de validar: `secrets` (gitleaks), `layers` y `specs` pasan; `pinned-deps`, `failures`, `skills-sync` y `harness-tests` se saltan porque no hay ficheros suyos preparados. |
| TDD | Cada test de RED falló antes de su GREEN, por alguno de estos motivos: <ul><li>Módulo inexistente: `calendar-dates` (27 tests sin las funciones), `expenses` y `periods` de dominio, `register-expense`, `money`/`dates`, `ExpenseFormScreen` y el test de integración.</li><li>Aserción en rojo: los 39 tests de endpoint con `404`, porque la ruta no existía; los 5 del cliente; y los 5 nuevos de `App` y `HomeScreen`, sin el botón.</li></ul> Ningún test nuevo nació en verde. |

## 7. Verify

- **Ejecutado:** 2026-12-09, sobre el árbol de trabajo validado.
- **Resultado:** 0 críticos (las tareas 8.3, 8.4 y la firma pendientes son las esperadas), 2 avisos y 2 sugerencias.

| Hallazgo | Tipo | Qué se hizo |
|---|---|---|
| S-02-G3 solo tiene una medida automatizada (4,8 s con Playwright) y el teclado decimal solo se comprueba por el atributo | Aviso | Se acepta así: decisión de la persona («Aceptar la medida del agente»). |
| La tarea 7.7 decía que los tests de `HomeScreen` no cambiarían, y su `setup` pasa la nueva prop `onNewExpense` | Aviso | Se acepta y se anota en la sección 4: decisión de la persona. |
| D-71 dice «solo el tipo JSON» y el esquema usa `.min(1)` en tres campos | Sugerencia | Se anota en la sección 4 sin tocar `design.md`: decisión de la persona. |
| Los tests nuevos de módulos con tests van en ficheros aparte | Sugerencia | Se dejan así: decisión de la persona. |

## 8. Limitaciones conocidas

- **S-02-G3:** el tiempo lo midió el agente con escritura automatizada; no hay medida de una persona con un móvil real. La persona lo aceptó.
- **Teclado decimal:** no se ha visto en un móvil real; solo se comprueba el atributo `inputMode="decimal"`.
- **Escenarios solo con tests:** los marcados «Pasa (solo tests)» en la sección 2. Son sobre todo respuestas de la API que la interfaz no deja provocar, y los bordes horarios, que exigen fijar el reloj.
- **Entorno de la prueba real:** solo se usó `npm run dev`; el build de producción (`npm start`) no se arrancó en la prueba real. `npm run build` sí pasó.
- **Miembros:** la prueba real solo usó responsables: hasta S-05 no hay forma de crear miembros. Los miembros están cubiertos por los tests de endpoint.
- **CI:** no se ha ejecutado todavía: llegará con la PR.

## 9. Estado en que queda el entorno

- **Base desechable:** `e2e_20261209095748` y su rol borrados con `npm run e2e:db -- down`. La consulta a `pg_database` no devuelve ninguna base `e2e%`, y `.e2e/` ya no existe.
- **Procesos:** la aplicación de la prueba está parada y los puertos 3000 y 5173, libres. Al parar `npm`, Vite y `main.ts` seguían vivos; se comprobó que eran los de la prueba y se cerraron.
- **Base local de desarrollo de la persona (`expense_tracker`):** tiene aplicada la migración `20261209095148_add_expenses`, con las tablas `expenses` y `expense_events` vacías. `npm run dev` no tendrá nada pendiente de migrar.
- **Git:** todo el change está en el commit `9bda977` de `feat/add-expense-registration`, sin push. Los hooks de pre-commit volvieron a pasar al hacerlo (gitleaks: «no leaks found»).
- **Capturas:** `.playwright-mcp/expense-form-360.png` y `.playwright-mcp/expense-form-desktop.png`, en una carpeta que git ignora.

## 10. Firma

Solo una persona rellena esta sección. Al firmar, responde de la evidencia de este registro.

- Firmado por: facundo santillo alarcon
- Fecha: 2026-12-09
- [x] Confirmo que he revisado la evidencia y que el comportamiento es correcto.

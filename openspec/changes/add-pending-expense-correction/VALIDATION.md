# Validación: `add-pending-expense-correction`

## 1. Qué se ejecutó

- **Commit validado:** `9ba0a13` en `feat/add-pending-expense-correction`, sobre `ed99e1c` (`harness-v1.3.0`, #40). Lo validado fue su árbol de trabajo, preparado entero con `git add -A` antes de los hooks (sección 6), y el commit se hizo con los hooks en verde. El commit siguiente solo añade este archivo y la marca de la tarea 10.4 en `tasks.md`; después solo cambian la sección 10 (la firma) y la marca de la última tarea, que hace la persona. Antes del commit, después de los primeros hooks, cambiaron `tasks.md` y, por las tres sugerencias del verify que decidió la persona, una línea de `proposal.md`, una de `design.md` y un test de `src/frontend/test/App-correction.test.tsx`. Tras esos cambios se volvieron a ejecutar los tests de frontend, `npm run check`, `openspec validate --strict` y, con el commit, los hooks (sección 6).
- **Entorno:** equipo local (Windows 11) con PostgreSQL 16 en Docker.
  - **Tests de integración:** usaron su esquema `it_<marca de tiempo>` de siempre (D-63). Este change no tiene migraciones ni cambia el esquema.
  - **Prueba de punta a punta (tarea 10.1):** sobre la base desechable `e2e_20261209123645` de `npm run e2e:db`, con los dos responsables de prueba que crea el script y su contraseña temporal inventada, cambiada en la prueba por otra inventada. No se leyó `.env` ni se usaron la instalación ni las credenciales de la persona. La base se borró al terminar.
- **Navegador:** Edge con el MCP de Playwright (perfil en memoria), a 360 × 780 px y a 1280 × 800 px, con la aplicación en `npm run e2e:db -- run dev` y la zona horaria del equipo en Madrid. Lo hizo el agente con la autorización permanente de la persona para las tareas `[MANUAL]` de comprobación.
- **Ejecutado por:** el agente (Claude Code), el 2026-12-09 de 13:20 a 13:47. **Pendiente de firma.**

## 2. Criterios de aceptación recorridos

Los tests se citan como `fichero › nombre`. Las rutas de backend son relativas a `src/backend/test/` y las de frontend a `src/frontend/test/`. «En real» es lo observado en la tarea 10.1.

### `expenses`: editar (API)

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Editar un gasto Pendiente propio | Marta corrige el importe y el concepto | Pasa | `api/expenses-update.test.ts › Marta corrige el importe y el concepto: 200 con la forma completa, y el detalle lo muestra`; `application/update-expense.test.ts › Marta corrige el importe y el concepto: mismo id, autora y createdAt, Pendiente y updatedAt del reloj`; integración `prisma-expense-repositories.test.ts › update cambia los datos, el periodo y updatedAt, y conserva createdAt, autor, estado y eventos`. En real: el importe de «Taxi» pasa de 18,40 € a 21,90 € y el detalle lo muestra. |
| Editar un gasto Pendiente propio | La edición no se anota en el historial | Pasa | `api/expenses-update.test.ts › La edición no se anota en el historial` (dos ediciones); `application/update-expense.test.ts › La edición no se anota en el historial: sigue un único evento CREATED`. En real: tras tres ediciones, un único evento «Apuntado». |
| Editar un gasto Pendiente propio | Autor, periodo y estado los sigue poniendo el sistema | Pasa (solo tests) | `api/expenses-update.test.ts › Autor, periodo y estado los sigue poniendo el sistema`. La interfaz nunca envía esos campos. |
| Editar un gasto Pendiente propio | Concepto sin espacios sobrantes al editar | Pasa (solo tests) | `api/expenses-update.test.ts › Concepto sin espacios sobrantes al editar`; también en aplicación. La interfaz ya recorta el concepto antes de enviarlo. |
| Editar un gasto Pendiente propio | Un responsable edita su propio gasto | Pasa | `api/expenses-update.test.ts › Un responsable edita su propio gasto`; también en aplicación. En real: todas las ediciones las hizo un responsable sobre sus gastos. |
| Editar un gasto Pendiente propio | Dos ediciones seguidas, queda la última | Pasa (solo tests) | `api/expenses-update.test.ts › Dos ediciones seguidas, queda la última`. No se abrieron dos pestañas en real. |
| Validación de los datos al editar | Importe de cero al editar | Pasa (solo tests) | `api/expenses-update.test.ts › Importe de cero al editar: 400 y el gasto como estaba`; `application/update-expense.test.ts › Importe de cero: el gasto queda como estaba`. El formulario ya lo impide antes de llamar a la API. |
| Validación de los datos al editar | Falta un campo al editar | Pasa (solo tests) | `api/expenses-update.test.ts › Falta un campo al editar: REQUIRED para cada uno, y el gasto no cambia`. |
| Validación de los datos al editar | La antigüedad se cuenta desde el día de la edición | Pasa | `api/expenses-update.test.ts › La antigüedad se cuenta desde el día de la edición` y en aplicación (gasto apuntado el 2026-12-01 con fecha `2026-09-05`, editado el 2026-12-09). En real: con la fecha `2026-09-09` (91 días) el formulario muestra «La fecha no puede tener más de 90 días.» y el gasto no cambia. |
| Validación de los datos al editar | Exactamente 90 días el día de la edición | Pasa (solo tests) | `api/expenses-update.test.ts › Exactamente 90 días el día de la edición: 200`; también en aplicación con `FixedClock`. |
| Validación de los datos al editar | Fecha posterior al día de la edición | Pasa (solo tests) | `api/expenses-update.test.ts › Fecha posterior al día de la edición`; también en aplicación. El selector de fecha del formulario no deja pasar de hoy. |
| Validación de los datos al editar | Varios datos no válidos a la vez al editar | Pasa (solo tests) | `api/expenses-update.test.ts › Varios datos no válidos a la vez al editar` (los cuatro detalles en orden). |
| Permisos y estado para editar un gasto | Sin sesión al editar | Pasa (solo tests) | `api/expenses-update.test.ts › Sin sesión al editar: 401 y el gasto no cambia`. |
| Permisos y estado para editar un gasto | Con contraseña temporal al editar | Pasa (solo tests) | `api/expenses-update.test.ts › Con contraseña temporal al editar: 403 PASSWORD_CHANGE_REQUIRED y el gasto no cambia`. |
| Permisos y estado para editar un gasto | Un miembro edita un gasto ajeno | Pasa (solo tests) | `api/expenses-update.test.ts › Un miembro edita un gasto ajeno: 404 con el mismo cuerpo que uno inexistente (S-03-G2)`; `domain/expense-correction.test.ts › otro miembro no encuentra el gasto`. No hay miembros hasta S-05. |
| Permisos y estado para editar un gasto | Un responsable edita un gasto ajeno | Pasa (solo tests) | `api/expenses-update.test.ts › Un responsable edita un gasto ajeno: 403 NOT_AUTHOR y el gasto no cambia (S-03-G2)`, con el mensaje «Solo quien apuntó el gasto puede editarlo.»; `domain/expense-correction.test.ts › otro responsable lo ve pero no es el autor`. La interfaz no lleva a un responsable al gasto de otra persona hasta #26. |
| Permisos y estado para editar un gasto | Editar un gasto que no está Pendiente | Pasa (solo tests) | `api/expenses-update.test.ts › Editar un gasto que no está Pendiente: 409 INVALID_STATE y ninguno cambia (S-03-G2)`, con Aprobado y Rechazado sembrados con su evento. No hay decisiones hasta S-04. |
| Permisos y estado para editar un gasto | Editar un gasto que no existe o con id mal formado | Pasa (solo tests) | `api/expenses-update.test.ts › Editar un gasto que no existe o con id mal formado (…): 404` con un UUID nuevo y con `abc`. |
| Orden de los errores al editar | Gasto Aprobado con una fecha de mañana | Pasa (solo tests) | `api/expenses-update.test.ts › Gasto Aprobado con una fecha de mañana: 409 INVALID_STATE`; también en aplicación. |
| Orden de los errores al editar | Gasto Rechazado con un cuerpo vacío | Pasa (solo tests) | `api/expenses-update.test.ts › Gasto Rechazado con un cuerpo vacío: 400 REQUIRED para los cuatro campos`. |
| Orden de los errores al editar | Un responsable con datos que incumplen las reglas sobre un gasto ajeno | Pasa (solo tests) | `api/expenses-update.test.ts › Un responsable con datos que incumplen las reglas sobre un gasto ajeno: 403 NOT_AUTHOR`; también en aplicación. |
| Orden de los errores al editar | Un miembro con un cuerpo mal formado sobre un gasto ajeno | Pasa (solo tests) | `api/expenses-update.test.ts › Un miembro con un cuerpo mal formado sobre un gasto ajeno: 400 INVALID`. |

### `expenses`: borrar (API)

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Borrar un gasto Pendiente propio | Marta borra un gasto Pendiente | Pasa | `api/expenses-delete.test.ts › Marta borra un gasto Pendiente: 204 sin cuerpo, y no aparece en ninguna lista ni detalle (S-03-G3)` (lista del periodo con y sin `PENDING`, todos los Pendientes, y el detalle para la autora y para un responsable); `application/delete-expense.test.ts`; integración `delete de un Pendiente lo borra con sus eventos y deja los demás gastos`. En real: tras borrar «Parking», la lista de diciembre con «Pendientes» y con «Todos» solo tiene «Taxi». |
| Borrar un gasto Pendiente propio | Un responsable borra su propio gasto | Pasa | `api/expenses-delete.test.ts › Un responsable borra su propio gasto`. En real: el borrado lo hizo un responsable sobre su gasto. |
| Borrar un gasto Pendiente propio | Borrar dos veces el mismo gasto | Pasa (solo tests) | `api/expenses-delete.test.ts › Borrar dos veces el mismo gasto: la segunda, 404`; integración `dos delete simultáneos: uno done y otro gone`. |
| Permisos y estado para borrar un gasto | Sin sesión al borrar | Pasa (solo tests) | `api/expenses-delete.test.ts › Sin sesión al borrar: 401 y el gasto sigue existiendo`. |
| Permisos y estado para borrar un gasto | Con contraseña temporal al borrar | Pasa (solo tests) | `api/expenses-delete.test.ts › Con contraseña temporal al borrar: 403 PASSWORD_CHANGE_REQUIRED y el gasto sigue existiendo`. |
| Permisos y estado para borrar un gasto | Un miembro borra un gasto ajeno | Pasa (solo tests) | `api/expenses-delete.test.ts › Un miembro borra un gasto ajeno: 404 con el mismo cuerpo que uno inexistente (S-03-G2)`. No hay miembros hasta S-05. |
| Permisos y estado para borrar un gasto | Un responsable borra un gasto ajeno | Pasa (solo tests) | `api/expenses-delete.test.ts › Un responsable borra un gasto ajeno: 403 NOT_AUTHOR y el gasto sigue existiendo (S-03-G2)`, con «Solo quien apuntó el gasto puede borrarlo.». |
| Permisos y estado para borrar un gasto | Borrar un gasto que no está Pendiente | Pasa (solo tests) | `api/expenses-delete.test.ts › Borrar un gasto que no está Pendiente: 409 INVALID_STATE y los dos siguen con su historial (S-03-G2)`; integración `update y delete sobre un gasto Aprobado dan not-pending sin cambiar nada`. |
| Permisos y estado para borrar un gasto | Borrar un gasto que no existe o con id mal formado | Pasa (solo tests) | `api/expenses-delete.test.ts › Borrar un gasto que no existe o con id mal formado (…): 404`. |

### `expenses`: interfaz

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Editar y borrar desde el detalle | Gasto Pendiente propio | Pasa | `ExpenseDetailScreen-actions.test.tsx › Gasto Pendiente propio: «Editar» y «Borrar» además de «Volver a la lista»`. En real: el detalle de «Taxi» y el de «Parking» los muestran, a 360 px y a 1280 px. |
| Editar y borrar desde el detalle | Gasto Aprobado o Rechazado | Pasa (solo tests) | `ExpenseDetailScreen-actions.test.tsx › Gasto Aprobado: ni «Editar» ni «Borrar»` y `… Rechazado …`. No hay decisiones hasta S-04. |
| Editar y borrar desde el detalle | Gasto Pendiente de otra persona | Pasa (solo tests) | `ExpenseDetailScreen-actions.test.tsx › Gasto Pendiente de otra persona: ni «Editar» ni «Borrar»`. La interfaz no lleva al gasto de otra persona hasta #26. |
| Formulario para editar un gasto | Abrir el formulario de edición | Pasa | `ExpenseFormScreen-edit.test.tsx › Abrir el formulario de edición: los datos del gasto, el título y el botón`. En real: «Editar gasto» con `2026-12-03`, «18,40», «Desplazamientos», «Taxi» y «Guardar cambios». |
| Formulario para editar un gasto | Guardar los cambios en un solo paso | Pasa | `ExpenseFormScreen-edit.test.tsx › Guardar los cambios en un solo paso: el cuerpo exacto y el botón desactivado hasta la respuesta`; `client-expenses-correction.test.ts › 200: ok con el gasto…`. En real: importe a «21,90» y «Guardar cambios». |
| Formulario para editar un gasto | Cancelar la edición | Pasa | `ExpenseFormScreen-edit.test.tsx › Cancelar la edición: avisa sin llamar a la API`; `App-correction.test.tsx › «Cancelar» en el formulario de edición vuelve al detalle sin llamar a PUT`. En real: tras cambiar el concepto, «Cancelar» vuelve al detalle con «Taxi». |
| Formulario para editar un gasto | Datos no válidos en el formulario de edición | Pasa (solo tests) | `ExpenseFormScreen-edit.test.tsx › Datos no válidos en el formulario de edición…`. Los mensajes son los del alta, observados a mano en `add-expense-registration`. |
| Respuesta de la API al editar en la interfaz | Cambios guardados en el mismo periodo | Pasa | `App-correction.test.tsx › Cambios guardados en el mismo periodo: vuelve al detalle pedido de nuevo, con el aviso` y `› Tras guardar, «Volver a la lista» conserva el mes y el filtro de origen`. En real: detalle con «Cambios guardados.», y «Volver a la lista» a diciembre con «Todos». |
| Respuesta de la API al editar en la interfaz | Cambios guardados con otro periodo | Pasa (solo tests) | `App-correction.test.tsx › Cambios guardados con otro periodo: el aviso nombra el periodo nuevo`, con el ejemplo de la spec (de `2026-12` a `2026-11`). En real el mes de inicio es `2026-12` y no hay otro mes abierto anterior: una fecha de noviembre se queda en diciembre (escenario de `periods`). |
| Respuesta de la API al editar en la interfaz | Fecha rechazada por la API al editar | Pasa | `ExpenseFormScreen-edit.test.tsx › Fecha rechazada por la API al editar…`. En real: «La fecha no puede tener más de 90 días.» junto a la fecha, con lo escrito. |
| Respuesta de la API al editar en la interfaz | El gasto ya no está Pendiente al guardar | Pasa (solo tests) | `ExpenseFormScreen-edit.test.tsx › El gasto ya no está Pendiente al guardar: avisa con invalid-state`; `App-correction.test.tsx › El gasto ya no está Pendiente al guardar: vuelve al detalle pedido de nuevo con el aviso de estado`. No se puede provocar sin decisiones (S-04). |
| Respuesta de la API al editar en la interfaz | El gasto ya no existe al guardar | Pasa (solo tests) | `ExpenseFormScreen-edit.test.tsx › El gasto ya no existe al guardar…`; `App-correction.test.tsx › El gasto ya no existe al guardar: el detalle no disponible`. |
| Respuesta de la API al editar en la interfaz | La sesión había caducado al guardar | Pasa (solo tests) | `ExpenseFormScreen-edit.test.tsx › La sesión había caducado al guardar…`; `App-correction.test.tsx › La sesión había caducado al guardar: la pantalla de acceso`. |
| Respuesta de la API al editar en la interfaz | Servicio no disponible al guardar los cambios | Pasa (solo tests) | `ExpenseFormScreen-edit.test.tsx › Servicio no disponible al guardar los cambios (500)`, `(503)` y `Sin respuesta al guardar los cambios…`. |
| Borrar un gasto desde el detalle | Pedir confirmación | Pasa | `ExpenseDetailScreen-actions.test.tsx › Pedir confirmación: el texto y los dos botones, sin llamar a la API`. En real: «¿Borrar este gasto? No se puede deshacer.» con «Sí, borrar» y «No, conservarlo», a 360 px (captura `correction-confirm-360.png`) y a 1280 px. |
| Borrar un gasto desde el detalle | Conservar el gasto | Pasa | `ExpenseDetailScreen-actions.test.tsx › Conservar el gasto: deja de mostrar la confirmación y no llama a DELETE`. En real: «No, conservarlo» vuelve a «Editar», «Borrar» y «Volver a la lista». |
| Borrar un gasto desde el detalle | Confirmar el borrado | Pasa (desviación) | `ExpenseDetailScreen-actions.test.tsx › Confirmar el borrado: un único DELETE, «Sí, borrar» desactivado hasta la respuesta…`; `App-correction.test.tsx › Confirmar el borrado: «Mis gastos» con el mismo mes y filtro, la lista pedida de nuevo y el aviso` (noviembre y «Pendientes»). En real se hizo con diciembre y «Pendientes»: «Gasto borrado: 6,00 € en Otros.», el mismo estado de `App` conserva mes y filtro. |
| Errores al borrar en la interfaz | El gasto ya no está Pendiente al borrar | Pasa (solo tests) | `ExpenseDetailScreen-actions.test.tsx › El gasto ya no está Pendiente al borrar: pide de nuevo el detalle y muestra el aviso`. No se puede provocar sin decisiones (S-04). |
| Errores al borrar en la interfaz | El gasto ya no existe al borrar | Pasa (solo tests) | `ExpenseDetailScreen-actions.test.tsx › El gasto ya no existe al borrar: no disponible y «Volver a la lista»`. |
| Errores al borrar en la interfaz | La sesión había caducado al borrar | Pasa (solo tests) | `ExpenseDetailScreen-actions.test.tsx › La sesión había caducado al borrar…`; `App-correction.test.tsx › La sesión había caducado al borrar: la pantalla de acceso`. |
| Errores al borrar en la interfaz | Servicio no disponible al borrar | Pasa (solo tests) | `ExpenseDetailScreen-actions.test.tsx › Servicio no disponible al borrar (5xx)` y `(sin respuesta)`. |

### `periods`

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Recalcular el periodo contable al editar | La fecha pasa a un mes abierto anterior | Pasa (solo tests) | `api/expenses-update.test.ts › La fecha pasa a un mes abierto anterior` y en aplicación (mes de inicio `2026-11`). La base de prueba tiene el mes de inicio `2026-12`. |
| Recalcular el periodo contable al editar | La fecha pasa a un mes anterior al de inicio | Pasa | `api/expenses-update.test.ts › La fecha pasa a un mes anterior al de inicio` y en aplicación. En real: «Taxi» con fecha `2026-11-25` sigue en el periodo diciembre de 2026. |
| Recalcular el periodo contable al editar | La fecha vuelve a su mes | Pasa (solo tests) | `api/expenses-update.test.ts › La fecha vuelve a su mes` y en aplicación. |
| Recalcular el periodo contable al editar | Sin cambiar la fecha, el periodo no cambia | Pasa | `api/expenses-update.test.ts › Sin cambiar la fecha, el periodo no cambia` y en aplicación. En real: al cambiar solo el importe, el periodo siguió en diciembre de 2026. |

## 3. Gate del slice

Este es el único change de S-03, así que cubre su gate entero.

| Id | Comprobación | Resultado | Evidencia |
|---|---|---|---|
| S-03-G1 | Al editar, el periodo se recalcula y las validaciones de fecha se cuentan desde el día de la edición. | Pasa | Tests de servicio de aplicación, con el dominio real (`checkExpenseData`, `assignPeriod`) y `FixedClock`: `application/update-expense.test.ts › La antigüedad se cuenta desde el día de la edición`, `› Exactamente 90 días el día de la edición`, `› Fecha posterior al día de la edición` y los cuatro de `› Recalcular el periodo contable al editar`. El gate pedía tests de dominio: las reglas son las de dominio ya probadas en `add-expense-registration` (`domain/expenses.test.ts`, `domain/periods.test.ts`) y lo nuevo es que el servicio las aplica con el día de la edición, que es lo que prueban estos tests. En real: el `400 DATE_TOO_OLD` y el periodo que se queda en diciembre. |
| S-03-G2 | Editar o borrar un gasto ajeno responde `403 NOT_AUTHOR` a un responsable y `404` a un miembro (D-37), y uno que no está Pendiente, `409 INVALID_STATE`. | Pasa (solo tests) | `api/expenses-update.test.ts` y `api/expenses-delete.test.ts`: los tests marcados con «(S-03-G2)». No se puede observar a mano: no hay miembros hasta S-05, ni decisiones hasta S-04, y la interfaz solo ofrece las acciones al autor (previsto en la tarea 10.1). |
| S-03-G3 | Un gasto borrado no aparece en ninguna lista ni detalle. | Pasa | `api/expenses-delete.test.ts › Marta borra un gasto Pendiente: 204 sin cuerpo, y no aparece en ninguna lista ni detalle (S-03-G3)`. En real: «Parking» desaparece de la lista con «Pendientes» y con «Todos». |
| G-01 | `npm run check` pasa en local y en CI. | Pasa en local | Sección 6. CI llegará con la PR (sin push todavía). |
| G-02 | Cada escenario tiene un test que primero falló (RED) y después pasó (GREEN). | Pasa (con excepciones explicadas) | Sección 2 y fila TDD de la sección 6. |
| G-03 | Reglas de capas. | Pasa | `npm run check:layers`: «Layer rules respected.». `domain/expenses.ts` solo importa de `domain` (`accounts.js`, `calendar.js`); `api/expenses.ts` llama a `updateExpense` y `deleteExpense` y no usa Prisma. |
| G-04 | Permisos de los endpoints nuevos. | Pasa (solo tests) | Las dos rutas: `401`, `403 PASSWORD_CHANGE_REQUIRED`, miembro ajeno `404`, responsable ajeno `403 NOT_AUTHOR` y responsable sobre su propio gasto `200` o `204` (sección 2). |
| G-05 | Reglas de fecha con el reloj fijado, incluidos los bordes. | Pasa | `application/update-expense.test.ts` con `FixedClock` (`2026-12-09T10:00:00Z`, `Europe/Madrid`): 90 y 95 días, hoy frente a mañana. Los bordes de mes en Madrid ya están cubiertos para `checkExpenseData` desde `add-expense-registration`; el servicio de edición usa la misma `localDateOf`. |
| G-06 | Flujos probados a mano en un móvil (o 360 px) y en escritorio. | Pasa | Tarea 10.1: formulario de edición, detalle con los botones, confirmación y lista a 360 px y a 1280 px, con `scrollWidth` igual a `clientWidth`. |
| G-07 | El estado guardado coincide con el último evento; cambios simultáneos con `409`. | Pasa | La edición no añade eventos ni cambia el estado (`application/update-expense.test.ts › La edición no se anota en el historial…`). Carreras: `application/update-expense.test.ts › Si el gasto se aprueba entre la lectura y la escritura: invalid-state, sin escribir` (comprueba que el último evento sigue siendo `APPROVED`) y `› Si el gasto se borra…`; los mismos dos en `application/delete-expense.test.ts`; integración `dos delete simultáneos…` y `un update y un delete simultáneos nunca dejan el gasto ni sus eventos en la tabla`. |
| G-08 | Migración generada con `prisma migrate` y aplicada desde cero. | No aplica | Sin cambios de esquema. `npm run e2e:db -- up` aplicó desde cero solo las dos migraciones existentes. |
| G-09 | `VALIDATION.md` firmado. | Pendiente | Sección 10, de la persona. |

## 4. Hallazgos

- **Corregido durante el apply:**
  - En `ExpenseDetailScreen`, el primer intento dejaba el gasto corregible en un booleano y TypeScript no estrechaba `load` en el JSX. Se guarda el gasto en `correctable` (o `null`). Lo vio el agente al escribirlo, antes del primer typecheck.
  - El plan pedía en la tarea 8.2 un typecheck limpio del frontend antes de que `App` pasara las props nuevas del detalle (eso es la 9.2). Quedó un único error en `App.tsx` entre 8.2 y 9.2, anotado en `tasks.md` y cerrado en la 9.2. Es un fallo de orden del plan, sin efecto en el comportamiento.
- **Corregido durante la validación:** las tres sugerencias del verify, decididas por la persona (sección 7).
- **Decisiones del apply que la spec no fija:**
  - Mensajes de `403 NOT_AUTHOR` e `409 INVALID_STATE` de la API: los de D-85 («Solo quien apuntó el gasto puede editarlo.», «… borrarlo.», «Solo se puede editar un gasto Pendiente.», «Solo se puede borrar un gasto Pendiente.»). Cubiertos por los tests de endpoint.
  - En el detalle, un aviso recibido (`message`) o de error de borrado no se muestra si el gasto ya no está disponible: solo queda «Este gasto no existe o ya no está disponible.». Cubierto por `ExpenseDetailScreen-actions.test.tsx › El gasto ya no existe al borrar…` y `App-correction.test.tsx › El gasto ya no existe al guardar…`.
  - Con `409` al editar, `App` vuelve al detalle con el aviso de tono alerta; con `404`, sin aviso, y el detalle muestra que no está disponible (D-88).
  - «Sí, borrar» y «No, conservarlo» se desactivan los dos mientras se espera la respuesta, y un segundo clic no envía otro `DELETE` (comprobación defensiva). Cubierto por `› Confirmar el borrado…`.
  - Estilos nuevos: `.confirm`, `.confirm__question`, `.button--danger` (rojo para «Sí, borrar») y `.detail__alert`, sin anchos fijos.
  - Las rutas `PUT` y `DELETE` van detrás de `POST` en `api/expenses.ts`, en el orden de su comentario (refactor de la 5.3).
  - `main.ts` comparte una única `PrismaPeriodRepository` entre el alta y la edición.
- **Observaciones previas, no introducidas por este change:** como en FAIL-0011, al parar `npm run e2e:db -- run dev` con `TaskStop`, `vite` (PID 14364) y `tsx` (PID 16388) siguieron escuchando en los puertos 5173 y 3000. El agente comprobó por la hora de arranque (13:37:03) que eran los suyos y los paró con su árbol (`taskkill /T /F`). La prevención de FAIL-0011 funcionó; el síntoma sigue presente, candidato a que `e2e:db` termine su árbol de procesos.

## 5. Pruebas exploratorias

| Pregunta | Resultado |
|---|---|
| ¿Qué pasa si el gasto se aprueba o se borra justo entre la lectura y la escritura? | La escritura no cambia nada y responde `409` o `404` (tests de servicio con un repositorio que simula la carrera, y de integración con PostgreSQL). |
| ¿Un `update` y un `delete` simultáneos pueden dejar un gasto editado después de borrado? | No: en PostgreSQL el gasto y sus eventos acaban siempre borrados (`un update y un delete simultáneos…`). |
| ¿El importe se convierte bien de ida y vuelta al formulario? | `parseEuros(eurosText(x))` devuelve `x` para 1250, 10, 1999, 123456, 100 y el máximo (`money.test.ts`). En real: «18,40» al abrir y 21,90 € al guardar. |
| ¿Editar cambia la hora de «Apuntado por…»? | No: `createdAt` se conserva (tests de servicio e integración). En real: «el 09/12/2026 a las 13:38» antes y después de editar. |
| ¿Hay errores en la consola del navegador? | Solo el `401` esperado de `GET /api/v1/me` antes de iniciar sesión y el `400` esperado de la fecha de 91 días. |

## 6. Suite completa

| Ejecución | Resultado |
|---|---|
| Línea base (antes del change) | No se ejecutó de nuevo en este change: se toma del `VALIDATION.md` archivado de `add-my-expenses-list` (backend 358, frontend 192, integración 34) y coincide con los recuentos actuales menos los tests nuevos (73, 61 y 8). |
| Build | `npm run build` sin errores (frontend: `built in`, sin avisos nuevos). |
| Tests (después del change) | `npm test`: backend 431 tests en 37 ficheros y frontend 253 en 20, 0 fallos. `npm run test:integration`: 42 tests en 5 ficheros, 0 fallos. `npm run typecheck`: sin errores. |
| Harness | `npm run check` en verde: 202 tests del harness, «Dependencies pinned.», «Layer rules respected.», «Failures with prevention: 13.» y OpenSpec «Totals: 5 passed, 0 failed»; OpenSpec lee toda la configuración. `openspec validate add-pending-expense-correction --strict`: «Change 'add-pending-expense-correction' is valid». Repetidos en verde tras las decisiones del verify. |
| Hooks de commit | `git add -A` y `npx --no-install lefthook run pre-commit` en verde antes de validar: `secrets` (gitleaks: «no leaks found»), `layers` y `specs` pasan; `pinned-deps`, `failures`, `skills-sync`, `harness-tests` y `openspec-config` se saltan porque no hay ficheros suyos preparados. Se repitieron, también en verde, al hacer el commit `9ba0a13`. |
| TDD | Cada test de RED falló antes de su GREEN: <ul><li>Módulo o función inexistente: `checkCorrection` (7), `update-expense` y `delete-expense`, `eurosText`, `updateExpense` y `deleteExpense` del cliente, y en integración `expenses.update` y `expenses.delete` «is not a function» (8).</li><li>Aserción en rojo: 24 de 27 de `PUT` y 7 de 10 de `DELETE` (ruta inexistente); 10 de 11 del formulario de edición; 12 de 15 del detalle con acciones; los 9 de `App`.</li></ul> Nacieron en verde: en `PUT`, los dos `404` de un UUID inexistente y de `abc` (sin la ruta, la API ya respondía `404 NOT_FOUND` y esos tests no comprueban el mensaje) y «La edición no se anota en el historial» (sin la ruta nada cambiaba el historial); en `DELETE`, los mismos dos `404` y «Borrar dos veces el mismo gasto» (la segunda petición ya daba `404`); «Cancelar la edición» (`onCancel` ya existía en el formulario); y los 3 del detalle sin botones (Aprobado, Rechazado y de otra persona: antes del change el detalle nunca mostraba botones). Con el código nuevo siguen comprobando el comportamiento. |

## 7. Verify

- **Ejecutado:** 2026-12-09, sobre el árbol de trabajo validado (después, commit `9ba0a13`).
- **Resultado:** 0 críticos de implementación (las tareas 10.3, 10.4 y la firma eran las únicas abiertas, como se espera), 0 avisos y 3 sugerencias. Los 61 escenarios tienen su test y se siguen D-82 a D-88.

| Hallazgo | Tipo | Qué se hizo |
|---|---|---|
| El apartado *Impact* de `proposal.md` no citaba `src/backend/api/errors.ts`, que gana `NOT_AUTHOR` e `INVALID_STATE`. | Sugerencia | Corregido por decisión de la persona: añadido a la lista de código cambiado. |
| El test de «Cambios guardados con otro periodo» usaba el ejemplo contrario al de la spec (de noviembre a diciembre). | Sugerencia | Corregido por decisión de la persona: `App-correction.test.tsx` usa ahora el ejemplo de la spec (de `2026-12` a `2026-11`, «… noviembre de 2026.»); 253 tests de frontend en verde. |
| D-88 ponía el tipo `Message` en `App`, pero se define en `ExpenseDetailScreen.tsx`. | Sugerencia | Corregido por decisión de la persona: anotado en D-88 de `design.md`; el código no cambia. |

## 8. Limitaciones conocidas

- Los permisos de las dos rutas (`401`, `403 PASSWORD_CHANGE_REQUIRED`, `403 NOT_AUTHOR`, `404` de miembro ajeno) y el `409 INVALID_STATE` solo se han comprobado con tests: no hay miembros hasta S-05 ni decisiones hasta S-04, y la interfaz solo ofrece «Editar» y «Borrar» al autor. S-03-G2 queda, por eso, como «solo tests».
- Los estados de error de la interfaz al editar y al borrar (`409`, `404`, `401`, `5xx`, sin respuesta) solo se han comprobado con `fetch` simulado.
- Dos ediciones simultáneas del autor: gana la última sin aviso (decidido por la persona). Si un responsable aprueba lo que ha visto o una versión editada después se decide en `add-expense-decisions` (#25); `updatedAt` queda escrito en cada edición.
- `409 PERIOD_CLOSED` al editar y el rechazo en un periodo cerrado llegan con el cierre (#30, S-07).
- Recargar la página en el formulario de edición vuelve al inicio (sin router, D-81).

## 9. Estado en que queda el entorno

- La base `e2e_20261209123645` y su rol se borraron con `npm run e2e:db -- down`.
- Los procesos de desarrollo de la prueba están parados y los puertos 3000 y 5173, libres.
- Las capturas de la prueba quedan en `.playwright-mcp/`, ignorado por git.
- Git: el change está en el commit `9ba0a13` de `feat/add-pending-expense-correction`, y este archivo con la marca de la tarea 10.4 en el commit siguiente, sin push. Queda pendiente la firma (sección 10).
- La sub-issue #24 tiene ya el resumen de la propuesta. Al archivar, falta actualizar la fila de S-03 en `03-slices.md` (slice cerrado).

## 10. Firma

Solo una persona rellena esta sección. Al firmar, responde de la evidencia de este registro.

- Firmado por: <!-- nombre de la persona responsable del change -->
- Fecha: <!-- AAAA-MM-DD -->
- [ ] Confirmo que he revisado la evidencia y que el comportamiento es correcto.

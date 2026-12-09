# Slices: Gastos menores de equipo (MVP)

| Campo | Valor |
|---|---|
| Estado | Aprobado |
| Fecha | 2026-12-08 (actualizado 2026-12-08: sub-issues de los changes; archivados `add-installation-and-login` y `add-password-change`; 2026-12-09: archivados `add-expense-registration` y `add-my-expenses-list`, S-02 cerrado; gate S-03-G2 precisado y archivado `add-pending-expense-correction`, S-03 cerrado; archivados `add-expense-decisions` y `add-pending-review-list`, S-04 cerrado) |
| Solución | [02-solution.md](02-solution.md) |

## 1. Progreso

| Slice | Issue | Changes | Estado | Archivado |
|---|---|---|---|---|
| S-01 | #8 | `add-project-bootstrap` (#19), `add-installation-and-login` (#20), `add-password-change` (#21) | Cerrado | `add-project-bootstrap`: 2026-12-08; `add-installation-and-login`: 2026-12-08; `add-password-change`: 2026-12-08 |
| S-02 | #9 | `add-expense-registration` (#22), `add-my-expenses-list` (#23) | Cerrado | `add-expense-registration`: 2026-12-09; `add-my-expenses-list`: 2026-12-09 |
| S-03 | #10 | `add-pending-expense-correction` (#24) | Cerrado | `add-pending-expense-correction`: 2026-12-09 |
| S-04 | #11 | `add-expense-decisions` (#25), `add-pending-review-list` (#26) | Cerrado | `add-expense-decisions`: 2026-12-09; `add-pending-review-list`: 2026-12-09 |
| S-05 | #12 | `add-account-management` (#27), `add-password-reset` (#28) | Pendiente | — |
| S-06 | #13 | `add-decision-reversal` (#29) | Pendiente | — |
| S-07 | #14 | `add-period-close` (#30) | Pendiente | — |
| S-08 | #15 | `add-period-export` (#31) | Pendiente | — |
| S-09 | #16 | `add-period-totals` (#32) | Pendiente | — |

## 2. Mapa de slices

```mermaid
flowchart LR
    S01["S-01<br/>Instalar y entrar"]
    S02["S-02<br/>Apuntar un gasto<br/>y ver los míos"]
    S03["S-03<br/>Corregir o borrar<br/>un Pendiente"]
    S04["S-04<br/>Aprobar y rechazar"]
    S05["S-05<br/>Gestionar cuentas"]
    S06["S-06<br/>Revertir una decisión"]
    S07["S-07<br/>Cerrar el mes"]
    S08["S-08<br/>Exportar a contabilidad"]
    S09["S-09<br/>Totales del periodo"]

    S01 --> S02
    S01 --> S05
    S02 --> S03
    S02 --> S04
    S04 --> S06
    S04 --> S09
    S03 --> S07
    S06 --> S07
    S07 --> S08
```

## 3. Orden y motivo

1. **S-01 va primero porque desbloquea todo y prueba lo más arriesgado de la base.** Es el *walking skeleton*: arranca el proyecto (backend, frontend, base de datos, CI y comandos de producto) con el flujo más fino de punta a punta, que es instalar, entrar, cambiar la contraseña temporal y salir. Prueba pronto la sesión en el servidor (D-30), la instalación sin secretos (D-38) y la contraseña temporal (D-27). Sin estas tres cosas no se puede usar ningún otro slice.
2. **S-02 entrega el valor central y la regla de dominio más delicada.** Apuntar un gasto es lo que más veces se hace, y aquí se mide el objetivo de 30 segundos (D-24). También introduce las reglas de fecha con zona horaria (D-29) y la asignación de periodo desde el mes de inicio (D-11, D-28).
3. **S-03 completa el registro.** Quien se equivoca al apuntar un gasto puede corregirlo o borrarlo; sin esto, el primer error obliga a pedir ayuda.
4. **S-04 cierra la mitad del ciclo y prueba el rastro.** Con las decisiones llegan la regla de no autoaprobación (D-20), el historial de eventos (D-33) y el control de cambios simultáneos (D-36). Al terminar, los dos responsables instalados ya pueden apuntar y decidir.
5. **S-05 permite un piloto con el equipo real.** Hasta aquí solo existen los dos responsables de la instalación; con la gestión de cuentas entran los miembros. Solo depende de S-01, así que puede avanzar en paralelo a S-02, S-03 y S-04 si hay más de una persona trabajando.
6. **S-06 corrige errores de decisión antes de que exista el cierre.** Es pequeño y depende de S-04. Va antes que S-07 para que el cierre aplique el bloqueo de periodo cerrado a todas las transiciones de una vez.
7. **S-07 es el riesgo de negocio más alto: el cierre ordenado.** Aplica D-15, D-26 y D-35, completa la regla de asignación con los meses cerrados (gastos tardíos) y bloquea las transiciones de los periodos cerrados. Necesita que existan todas las transiciones (S-03, S-04 y S-06).
8. **S-08 entrega el fichero para contabilidad.** Solo tiene sentido sobre meses cerrados. Aquí se mide el objetivo de 15 minutos para cerrar y exportar (D-24).
9. **S-09 responde las preguntas sencillas.** Solo depende de S-04 y no bloquea nada, así que puede adelantarse si el piloto lo pide. Va al final porque su riesgo es bajo: son sumas sobre datos que ya existen.

## 4. Slices

RF-24 (todas las pantallas en el móvil y en el escritorio) se reparte entre todos los slices: cada uno entrega sus pantallas ya adaptadas y lo comprueba con el gate común G-06. S-01 y S-02 lo citan explícitamente porque fijan la base de la interfaz y el formulario más usado.

### S-01: Instalar y entrar (#8)

| Campo | Valor |
|---|---|
| Valor | Quien instala crea los dos primeros responsables. Cada responsable entra con su contraseña temporal, la cambia por una propia y puede salir, desde el ordenador o desde el móvil. |
| Requisitos | RF-23; RF-18 (inicio y cierre de sesión; la parte de cuentas desactivadas se prueba en S-05); RF-19; RF-24 (pantallas de acceso y cambio de contraseña). |
| Decisiones | D-22, D-27, D-28 (fijar el mes de inicio), D-29 (zona horaria configurada), D-30, D-37, D-38, D-39, D-40 |
| Depende de | Ninguno |
| Changes previstos | `add-project-bootstrap` (#19), `add-installation-and-login` (#20), `add-password-change` (#21) |

**Gate del slice** (además del gate común de `02-solution.md`):

| Id | Comprobación | Evidencia |
|---|---|---|
| S-01-G1 | El comando de instalación crea dos responsables con contraseña temporal y el mes de inicio, y se niega a ejecutarse si ya hay alguna cuenta. | Tests del comando nombrados en `VALIDATION.md`. |
| S-01-G2 | La cookie de sesión sale con `httpOnly`, `Secure` y `SameSite=Lax`; con contraseña temporal, todo salvo `GET /me`, `PUT /me/password` y `DELETE /session` responde `403 PASSWORD_CHANGE_REQUIRED`. | Tests de endpoint nombrados en `VALIDATION.md`. |
| S-01-G3 | Los intentos fallidos de inicio de sesión están limitados (RK-09), según defina el `design.md` del change de acceso. | Test de endpoint nombrado en `VALIDATION.md`. |
| S-01-G4 | Los comandos de producto (arrancar, testear, migrar, instalar) existen, están documentados en `AGENTS.md` y CI ejecuta los tests de producto. | Diff de `AGENTS.md` y de `.github/workflows/ci.yml`, y la ejecución de CI en verde. |
| S-01-G5 | Flujo completo a mano: instalar, entrar, cambiar la contraseña temporal, salir y volver a entrar, en el móvil y en el escritorio. | Tarea `[MANUAL]` en `VALIDATION.md`. |

### S-02: Apuntar un gasto y ver los míos (#9)

| Campo | Valor |
|---|---|
| Valor | Cualquier persona apunta un gasto en segundos y ve la lista de sus gastos de un periodo, con su estado, y el detalle de cada uno. |
| Requisitos | RF-01; RF-02; RF-03 (asignación con el mes de inicio; los meses cerrados por cierre llegan en S-07); RF-09 (quién lo apuntó y cuándo); RF-10; RF-12 (gasto ajeno como `404` para un miembro); RF-24 (formulario de alta en un paso con la fecha de hoy y lista propia). |
| Decisiones | D-06, D-07, D-08, D-09, D-11, D-12, D-21, D-28, D-29, D-32, D-33 (evento `CREATED`), D-37, D-41 |
| Depende de | S-01 |
| Changes previstos | `add-expense-registration` (#22), `add-my-expenses-list` (#23) |

**Gate del slice:**

| Id | Comprobación | Evidencia |
|---|---|---|
| S-02-G1 | Un gasto con fecha anterior al mes de inicio queda en el mes de inicio; uno con fecha posterior, en su propio mes. | Tests de dominio nombrados en `VALIDATION.md`. |
| S-02-G2 | Un miembro que pide el detalle de un gasto ajeno recibe `404`, y la lista con `scope=all` le responde `403`. | Tests de endpoint nombrados en `VALIDATION.md`. |
| S-02-G3 | Apuntar un gasto desde el móvil, con la sesión ya iniciada, lleva menos de 30 segundos (D-24, RK-07). | Tarea `[MANUAL]` en `VALIDATION.md` con el tiempo medido. |

### S-03: Corregir o borrar un gasto Pendiente (#10)

| Campo | Valor |
|---|---|
| Valor | Quien se equivoca al apuntar un gasto lo corrige o lo retira mientras nadie ha decidido sobre él. |
| Requisitos | RF-04; RF-05 (el rechazo por periodo cerrado llega en S-07). |
| Decisiones | D-11, D-13, D-34, D-36 |
| Depende de | S-02 |
| Changes previstos | `add-pending-expense-correction` (#24) |

**Gate del slice:**

| Id | Comprobación | Evidencia |
|---|---|---|
| S-03-G1 | Al editar, el periodo se recalcula y las validaciones de fecha se cuentan desde el día de la edición. | Tests de dominio nombrados en `VALIDATION.md`. |
| S-03-G2 | Editar o borrar un gasto ajeno responde `403 NOT_AUTHOR` a un responsable y `404` a un miembro (D-37), y uno que no está Pendiente, `409 INVALID_STATE`. | Tests de endpoint nombrados en `VALIDATION.md`. |
| S-03-G3 | Un gasto borrado no aparece en ninguna lista ni detalle. | Test de endpoint nombrado en `VALIDATION.md`. |

### S-04: Aprobar y rechazar gastos (#11)

| Campo | Valor |
|---|---|
| Valor | Un responsable ve cuántos gastos esperan su decisión, los revisa y los aprueba o rechaza con motivo, y queda constancia de quién decidió y cuándo. |
| Requisitos | RF-06; RF-07; RF-09 (decisiones en el historial); RF-11; RF-12 (operaciones de responsable con rol de miembro como `403`). |
| Decisiones | D-05, D-12, D-16, D-19, D-20, D-33, D-36, D-37, D-41 |
| Depende de | S-02 |
| Changes previstos | `add-expense-decisions` (#25), `add-pending-review-list` (#26) |

**Gate del slice:**

| Id | Comprobación | Evidencia |
|---|---|---|
| S-04-G1 | Un responsable que intenta aprobar o rechazar su propio gasto recibe `403 OWN_EXPENSE`, y el contador de pendientes no incluye sus propios gastos. | Tests de endpoint nombrados en `VALIDATION.md`. |
| S-04-G2 | Dos decisiones simultáneas sobre el mismo gasto: una gana y la otra recibe `409`, y el estado coincide con el último evento. | Test de servicio de aplicación nombrado en `VALIDATION.md`. |
| S-04-G3 | Un responsable decide un gasto desde el móvil, con motivo en el caso de rechazar, y quien lo apuntó ve el nuevo estado y el motivo. | Tarea `[MANUAL]` en `VALIDATION.md`. |

### S-05: Gestionar las cuentas del equipo (#12)

| Campo | Valor |
|---|---|
| Valor | Un responsable da de alta a los miembros del equipo, cambia nombres y roles, desactiva a quien se va y restablece contraseñas olvidadas. |
| Requisitos | RF-18 (las cuentas desactivadas no entran); RF-20; RF-21; RF-22. |
| Decisiones | D-19, D-20, D-22, D-23, D-27, D-30, D-40 |
| Depende de | S-01 |
| Changes previstos | `add-account-management` (#27), `add-password-reset` (#28) |

**Gate del slice:**

| Id | Comprobación | Evidencia |
|---|---|---|
| S-05-G1 | Desactivar o pasar a miembro a un responsable cuando solo quedan dos activos responde `409 MIN_MANAGERS`. | Tests de dominio y de endpoint nombrados en `VALIDATION.md`. |
| S-05-G2 | Desactivar una cuenta o restablecer su contraseña invalida al momento todas sus sesiones abiertas. | Test de endpoint nombrado en `VALIDATION.md`. |
| S-05-G3 | Un correo repetido, aunque cambien las mayúsculas, responde `409 EMAIL_TAKEN`. | Test de endpoint nombrado en `VALIDATION.md`. |

### S-06: Revertir una decisión (#13)

| Campo | Valor |
|---|---|
| Valor | Un responsable que se ha equivocado al decidir devuelve el gasto a Pendiente con un motivo, sin borrar el rastro de lo que pasó. |
| Requisitos | RF-08 (el rechazo por periodo cerrado llega en S-07); RF-09 (reversiones en el historial). |
| Decisiones | D-14, D-16, D-20, D-33, D-36 |
| Depende de | S-04 |
| Changes previstos | `add-decision-reversal` (#29) |

**Gate del slice:**

| Id | Comprobación | Evidencia |
|---|---|---|
| S-06-G1 | Revertir un gasto propio responde `403 OWN_EXPENSE`; revertir uno Pendiente, `409 INVALID_STATE`; y revertir sin motivo, `400`. | Tests de endpoint nombrados en `VALIDATION.md`. |
| S-06-G2 | Tras aprobar, revertir y rechazar, el historial muestra los tres eventos en orden con su autor y motivo. | Test de servicio de aplicación nombrado en `VALIDATION.md`. |

### S-07: Cerrar el mes (#14)

| Campo | Valor |
|---|---|
| Valor | Un responsable ve qué meses puede cerrar y qué los bloquea, cierra el mes y se garantiza que nada de ese mes cambia después. Los gastos tardíos van al primer mes abierto. |
| Requisitos | RF-13; RF-14; RF-03 (asignación al primer mes abierto cuando el mes de la fecha está cerrado); RF-04, RF-05, RF-06, RF-07 y RF-08 (rechazo con `409 PERIOD_CLOSED`). |
| Decisiones | D-10, D-11, D-15, D-26, D-29, D-35, D-36 |
| Depende de | S-03, S-06 |
| Changes previstos | `add-period-close` (#30) |

**Gate del slice:**

| Id | Comprobación | Evidencia |
|---|---|---|
| S-07-G1 | El cierre responde `409 PERIOD_NOT_CLOSABLE` con cada motivo (`NOT_OLDEST_OPEN`, `NOT_ENDED`, `HAS_PENDING`, `ALREADY_CLOSED`), con el reloj fijado en los bordes de mes en `Europe/Madrid`. | Tests de dominio nombrados en `VALIDATION.md`. |
| S-07-G2 | Tras cerrar un mes, editar, borrar, aprobar, rechazar o revertir uno de sus gastos responde `409 PERIOD_CLOSED`, y un gasto nuevo con fecha en ese mes va al primer mes abierto. | Tests de endpoint nombrados en `VALIDATION.md`. |
| S-07-G3 | Cerrar el mismo mes dos veces seguidas (doble clic) cierra solo ese mes. | Test de servicio de aplicación nombrado en `VALIDATION.md`. |

### S-08: Exportar a contabilidad (#15)

| Campo | Valor |
|---|---|
| Valor | Un responsable descarga el CSV de un mes cerrado y lo entrega a contabilidad sin copiar ni pegar nada. |
| Requisitos | RF-15 |
| Decisiones | D-17, D-31, D-32 |
| Depende de | S-07 |
| Changes previstos | `add-period-export` (#31) |

**Gate del slice:**

| Id | Comprobación | Evidencia |
|---|---|---|
| S-08-G1 | El CSV coincide byte a byte con un fichero de referencia: BOM, `;`, CRLF, coma decimal, comillas y neutralización de fórmulas (RK-08), con un gasto tardío cuyo periodo difiere de su fecha. | Test de exportación con fichero de referencia nombrado en `VALIDATION.md`. |
| S-08-G2 | Exportar un mes abierto responde `409 PERIOD_OPEN`, y los gastos rechazados no aparecen. | Tests de endpoint nombrados en `VALIDATION.md`. |
| S-08-G3 | El CSV se abre con doble clic en un Excel en español con acentos, importes y columnas correctos. | Tarea `[MANUAL]` en `VALIDATION.md`. |
| S-08-G4 | Cerrar y exportar un mes con datos de un equipo de 30 personas lleva menos de 15 minutos (D-24, RK-07). | Tarea `[MANUAL]` en `VALIDATION.md` con el tiempo medido. |

### S-09: Totales del periodo (#16)

| Campo | Valor |
|---|---|
| Valor | Un responsable sabe al instante cuánto se ha gastado en un mes por categoría y por persona; cada miembro ve el total de sus propios gastos. |
| Requisitos | RF-16; RF-17 |
| Decisiones | D-18, D-21, D-32 |
| Depende de | S-04 |
| Changes previstos | `add-period-totals` (#32) |

**Gate del slice:**

| Id | Comprobación | Evidencia |
|---|---|---|
| S-09-G1 | Los totales por categoría y por persona suman el total general, separan aprobado de pendiente y no incluyen rechazados. | Tests de servicio de aplicación nombrados en `VALIDATION.md`. |
| S-09-G2 | Un miembro que pide los totales del equipo recibe `403` y solo ve los suyos en `GET /me/totals`. | Tests de endpoint nombrados en `VALIDATION.md`. |

## 5. Fuera de este backlog

| Idea | Motivo |
|---|---|
| Adjuntar justificantes. | No-objetivo del PRD (D-02). |
| Multimoneda, varios equipos, app nativa o uso sin conexión. | No-objetivos del PRD (D-08, D-03, D-25). |
| Avisos por correo y recuperación de contraseña por correo. | No-objetivos del PRD (D-05, D-22). |
| Gestión de categorías y topes de importe por categoría. | No-objetivos del PRD (D-07, D-09). |
| Reabrir un mes cerrado. | No-objetivo del PRD (D-15); revisar si RK-04 aparece en uso real. |
| Paginación de listas. | Innecesaria para el volumen previsto (D-41); un change posterior si el volumen crece. |
| ADR de la sesión (D-30) y de la zona horaria (D-29). | No son slices: son documentos en `docs/decisions/`, pendientes de la decisión de la persona. |

# Solución: Gastos menores de equipo (MVP)

| Campo | Valor |
|---|---|
| Estado | Aprobado |
| Fecha | 2026-12-08 (actualizado 2026-12-08: `GET /api/v1/health`, errores comunes, capacidad `platform` y rutas de capas, en `add-project-bootstrap`; errores de `POST /api/v1/session` y límites de RK-09, en `add-installation-and-login`; `PUT /api/v1/me/password` y RK-09, en `add-password-change`; respuesta y detalles de error de `POST /api/v1/expenses`, en `add-expense-registration`; 2026-12-09: respuesta, orden y errores de `GET /api/v1/expenses` y forma del detalle de `GET /api/v1/expenses/{id}`, en `add-my-expenses-list`; cuerpo, respuesta y errores de `PUT` y `DELETE /api/v1/expenses/{id}`, en `add-pending-expense-correction`; `updatedAt` en el detalle de `GET /api/v1/expenses/{id}` y cuerpo, respuesta y errores de `POST /api/v1/expenses/{id}/approve` y `/reject`, en `add-expense-decisions`; `authorId` y errores de `GET /api/v1/expenses` y la ruta `GET /api/v1/expenses/pending-count`, en `add-pending-review-list`) |
| PRD | [01-prd.md](01-prd.md) |

## 1. Resumen de la solución

Se construye una única aplicación web para un solo equipo. Tiene una interfaz React adaptable que se usa igual desde el navegador del ordenador y desde el del móvil. Detrás hay una API REST en Express bajo `/api/v1`, organizada en las capas de `openspec/config.yaml`, y una base de datos PostgreSQL. La API es la única que hace cumplir las reglas del PRD: permisos por rol, que nadie decida sobre sus propios gastos, la asignación del periodo contable, el cierre ordenado de meses y la exportación de meses cerrados. La interfaz solo las refleja. Cada gasto guarda su historial de decisiones como una lista de eventos que solo crece. La sesión es una cookie del servidor, así que desactivar una cuenta la expulsa al momento. El fichero para contabilidad es un CSV preparado para abrirse en un Excel en español.

```mermaid
flowchart LR
    subgraph Navegador["Navegador (ordenador o móvil)"]
        UI["Interfaz React adaptable"]
    end
    subgraph Servidor["Servidor (mismo origen)"]
        API["src/backend/api<br/>handlers /api/v1, validación Zod,<br/>sesión y permisos"]
        APP["src/backend/application<br/>casos de uso"]
        DOM["src/backend/domain<br/>reglas: periodo, estados,<br/>autoaprobación, cierre"]
        INF["src/backend/infrastructure<br/>Prisma, reloj, hash de contraseñas"]
    end
    DB[("PostgreSQL 16")]

    UI -- "HTTPS + cookie de sesión" --> API
    API --> APP
    APP --> DOM
    APP -- "puertos definidos en domain" --> INF
    INF --> DB
```

## 2. Requisitos funcionales

| Id | Requisito funcional | Origen (R / D) | Área |
|---|---|---|---|
| RF-01 | Cualquier persona con sesión activa puede apuntar un gasto propio con fecha (día del calendario), importe en euros, una de las cinco categorías y concepto (de 1 a 200 caracteres). El sistema guarda a la persona como autora, crea el gasto en estado Pendiente y devuelve el gasto con su periodo asignado. | R-01, D-06, D-07, D-08, D-12, D-32 | API / UI / Datos |
| RF-02 | Al apuntar o editar un gasto, el sistema rechaza con error de validación, indicando el campo, una fecha posterior a hoy, una fecha con más de 90 días de antigüedad, un importe de cero o negativo, una categoría que no está en la lista y un concepto vacío o demasiado largo. «Hoy» se calcula en la zona horaria de la instalación. | R-02, D-09, D-11, D-29 | API / UI |
| RF-03 | El sistema asigna el periodo contable al apuntar y al editar: el mes de la fecha si está abierto y, si no, el primer mes abierto. Los meses anteriores al mes de inicio de la instalación cuentan como cerrados. | R-03, D-10, D-11, D-28, D-35 | API / Datos |
| RF-04 | Quien apuntó un gasto Pendiente puede editar su fecha, importe, categoría y concepto. El periodo se recalcula y se vuelven a aplicar las validaciones de RF-02. Si el gasto no está Pendiente, la edición se rechaza con conflicto. | R-04, D-11, D-13 | API / UI |
| RF-05 | Quien apuntó un gasto Pendiente puede borrarlo, y el gasto desaparece. Si no está Pendiente, el borrado se rechaza con conflicto. | R-04, D-13, D-34 | API / UI |
| RF-06 | Un responsable puede aprobar un gasto Pendiente de otra persona. El gasto pasa a Aprobado y se registra un evento con el responsable y la fecha y hora. Intentarlo sobre un gasto propio se rechaza por permisos, y sobre un gasto que no está Pendiente, con conflicto. | R-05, D-12, D-20, D-33, D-36 | API / UI |
| RF-07 | Un responsable puede rechazar un gasto Pendiente de otra persona indicando un motivo (de 1 a 500 caracteres). El gasto pasa a Rechazado y se registra el evento con el motivo. Sin motivo, se rechaza con error de validación. Las mismas reglas de RF-06 para gastos propios y estados. | R-05, D-12, D-20, D-33, D-36 | API / UI |
| RF-08 | Un responsable puede revertir a Pendiente, indicando un motivo, un gasto Aprobado o Rechazado de otra persona cuyo periodo esté abierto. Se registra el evento. Si el gasto es propio, la reversión se rechaza por permisos; si el periodo está cerrado o el gasto está Pendiente, con conflicto. | R-06, D-14, D-20, D-33, D-36 | API / UI |
| RF-09 | El detalle de un gasto muestra quién lo apuntó y cuándo, y la lista cronológica de decisiones y reversiones con su autor, fecha y hora y motivo. | R-07, D-16, D-33 | API / UI |
| RF-10 | Cada persona ve la lista de sus propios gastos de un periodo, con su estado, y puede filtrarla por estado. | R-08, D-21, D-41 | API / UI |
| RF-11 | Un responsable ve la lista de todos los gastos de un periodo, filtrable por estado y por persona, y en todo momento cuántos gastos Pendientes de otras personas esperan su decisión. | R-08, D-05, D-41 | API / UI |
| RF-12 | Un miembro que pide un gasto ajeno recibe «no encontrado», igual que si no existiera. Un miembro que llama a una operación de responsable recibe un error de permisos. | R-08, D-21, D-37 | API |
| RF-13 | Un responsable ve los periodos desde el mes de inicio hasta el mes en curso, con su estado (abierto o cerrado), quién los cerró y cuándo, cuántos Pendientes tienen y si se pueden cerrar ya. | R-09, D-15, D-26, D-35 | API / UI |
| RF-14 | Un responsable puede cerrar un periodo indicando el mes. El cierre se rechaza con conflicto, indicando el motivo, si no es el mes abierto más antiguo, si todavía no ha terminado o si tiene gastos Pendientes. Al cerrarlo se registra quién y cuándo, y a partir de entonces ningún gasto de ese periodo admite edición, borrado, decisión ni reversión. | R-09, D-15, D-26, D-35, D-36 | API / UI |
| RF-15 | Un responsable puede descargar el CSV de un periodo cerrado con el formato de la sección 4.2. Si el periodo está abierto, la descarga se rechaza con conflicto. | R-10, D-17, D-31 | API / UI |
| RF-16 | Un responsable ve, para cualquier periodo, los totales por categoría y por persona, con lo aprobado y lo pendiente por separado, y el total general. Los rechazados no suman. | R-11, D-18 | API / UI |
| RF-17 | Cada persona ve, para cualquier periodo, el total de sus propios gastos, con lo aprobado y lo pendiente por separado. | R-11, D-18, D-21 | API / UI |
| RF-18 | Se inicia sesión con correo (sin distinguir mayúsculas) y contraseña, y se cierra a petición. Las credenciales incorrectas y las cuentas desactivadas reciben la misma respuesta. Toda operación sin sesión válida se rechaza como no autenticada. | R-12, D-22, D-23, D-30 | API / UI |
| RF-19 | Con una contraseña temporal, la persona solo puede consultar su perfil, cambiar su contraseña y cerrar sesión; cualquier otra operación se rechaza indicando que debe cambiarla. Cualquiera puede cambiar su contraseña indicando la actual. La nueva cumple la política de D-40. | R-15, D-27, D-40 | API / UI |
| RF-20 | Un responsable puede crear una cuenta con nombre, correo, rol y contraseña temporal. Un correo repetido se rechaza con conflicto. | R-13, D-22, D-27 | API / UI |
| RF-21 | Un responsable puede cambiar el nombre y el rol de una cuenta, desactivarla y volver a activarla, y restablecer su contraseña fijando una temporal. Desactivar una cuenta o restablecer su contraseña cierra todas sus sesiones. | R-13, D-23, D-27, D-30 | API / UI |
| RF-22 | Toda operación que dejaría menos de dos responsables activos (desactivar a un responsable o cambiarle el rol) se rechaza con conflicto. | R-13, D-20, D-23 | API |
| RF-23 | Un comando de instalación, que solo funciona si no hay ninguna cuenta, crea los dos primeros responsables con contraseña temporal a partir de variables de entorno y fija el mes de inicio (por defecto, el mes en curso). | R-13, D-22, D-28, D-38 | Datos / Operación |
| RF-24 | Todas las pantallas funcionan y se pueden usar en un móvil de 360 px de ancho y en escritorio, sin instalar nada. El formulario para apuntar un gasto propone la fecha de hoy y se envía en un solo paso. | R-14, D-24, D-25, D-39 | UI |

## 3. Modelo de datos

```mermaid
erDiagram
    USER ||--o{ EXPENSE : "apunta"
    USER ||--o{ EXPENSE_EVENT : "actúa en"
    USER ||--o{ SESSION : "tiene"
    USER ||--o{ PERIOD_CLOSURE : "cierra"
    EXPENSE ||--|{ EXPENSE_EVENT : "historial"

    USER {
        uuid id
        string name
        string email "único, sin distinguir mayúsculas"
        string passwordHash
        enum role "MEMBER | MANAGER"
        bool active
        bool mustChangePassword
        datetime createdAt
    }
    SESSION {
        string tokenHash
        uuid userId
        datetime createdAt
        datetime lastSeenAt
    }
    EXPENSE {
        uuid id
        uuid authorId
        date date "día del calendario, sin hora"
        int amountCents "mayor que 0"
        enum category
        string concept "1-200"
        string period "AAAA-MM"
        enum status "PENDING | APPROVED | REJECTED"
        datetime createdAt
        datetime updatedAt
    }
    EXPENSE_EVENT {
        uuid id
        uuid expenseId
        enum type "CREATED | APPROVED | REJECTED | REVERTED"
        uuid actorId
        datetime at
        string reason "obligatorio en REJECTED y REVERTED"
    }
    PERIOD_CLOSURE {
        string month "AAAA-MM, único"
        uuid closedById
        datetime closedAt
    }
    INSTALLATION {
        string startMonth "AAAA-MM"
    }
```

**Categorías.** Los códigos de la API están en inglés y las etiquetas en español:

| Código | Etiqueta |
|---|---|
| `MEALS_ALLOWANCE` | Dietas |
| `TRAVEL` | Desplazamientos |
| `OFFICE_SUPPLIES` | Material de oficina |
| `CLIENT_MEALS` | Comidas con clientes |
| `OTHER` | Otros |

**Reglas que hace cumplir el sistema.**

- **Periodo abierto o cerrado.** Un periodo está cerrado si es anterior a `startMonth` o si tiene un `PERIOD_CLOSURE`. El periodo de un gasto es el mes de su fecha si está abierto y, si no, el primer mes abierto posterior (D-11, D-28, D-35).
- **Cierre.** Solo se puede cerrar el mes abierto más antiguo, si ha terminado en la zona horaria de la instalación y no tiene gastos `PENDING` (D-15, D-26).
- **Estado e historial.** `EXPENSE.status` es siempre el resultado del último evento de su historial. Los eventos nunca se modifican ni se borran, salvo cuando se borra un gasto Pendiente entero (D-33, D-34).
- **Autoría y decisiones.** Ningún evento `APPROVED`, `REJECTED` o `REVERTED` tiene como `actorId` al autor del gasto (D-20).
- **Responsables activos.** Siempre hay al menos dos usuarios con `role = MANAGER` y `active = true` (D-20, D-23).
- **Datos que no se borran.** Las cuentas nunca se borran, y un gasto solo se borra si está Pendiente (D-23, D-34).

```mermaid
stateDiagram-v2
    [*] --> PENDING: POST /expenses
    PENDING --> PENDING: PUT /expenses/{id} (autor)
    PENDING --> [*]: DELETE /expenses/{id} (autor)
    PENDING --> APPROVED: POST /expenses/{id}/approve
    PENDING --> REJECTED: POST /expenses/{id}/reject
    APPROVED --> PENDING: POST /expenses/{id}/revert
    REJECTED --> PENDING: POST /expenses/{id}/revert
    note right of PENDING
        Ninguna transición se permite
        si el periodo está cerrado
    end note
```

## 4. Contratos

### 4.1 API `/api/v1`

Todo se intercambia en JSON, salvo la exportación. Los importes viajan como enteros en céntimos (`amountCents`), las fechas como `AAAA-MM-DD`, los periodos como `AAAA-MM` y los instantes en ISO 8601 con zona. Los errores tienen la forma `{ "error": { "code": "...", "message": "...", "details": [...] } }` (D-37).

Errores comunes a todas las rutas:
- `401 UNAUTHENTICATED` sin sesión válida.
- `403 PASSWORD_CHANGE_REQUIRED` con contraseña temporal, salvo en `GET /me`, `PUT /me/password` y `DELETE /session`.
- `403 FORBIDDEN` cuando el rol no basta.
- `400 VALIDATION_ERROR` con `details` por campo, también cuando el cuerpo no es JSON válido.
- `404 NOT_FOUND` en una ruta o un método que no existen bajo `/api/v1`.
- `500 INTERNAL_ERROR` ante un fallo no previsto, con un mensaje genérico y sin detalles internos.

**Plataforma**

| Método | Ruta | Qué hace | Errores relevantes | RF |
|---|---|---|---|---|
| GET | `/api/v1/health` | Comprobación de disponibilidad, sin sesión: `200 { "status": "ok" }` si el servicio y la base de datos responden. No devuelve datos del equipo ni detalles internos. | `503 DATABASE_UNAVAILABLE` | — (base de todos; `add-project-bootstrap`) |

**Sesión y perfil**

| Método | Ruta | Qué hace | Errores relevantes | RF |
|---|---|---|---|---|
| POST | `/api/v1/session` | Inicia sesión con `{ email, password }`; fija la cookie y devuelve el perfil. | `400 VALIDATION_ERROR`, `401 INVALID_CREDENTIALS` (también si la cuenta está desactivada), `429 TOO_MANY_ATTEMPTS` (con la cabecera `Retry-After`) | RF-18 |
| DELETE | `/api/v1/session` | Cierra la sesión actual. | | RF-18 |
| GET | `/api/v1/me` | Perfil: `id`, `name`, `email`, `role`, `mustChangePassword`. | | RF-18, RF-19 |
| PUT | `/api/v1/me/password` | Cambia la contraseña con `{ currentPassword, newPassword }`; desactiva `mustChangePassword`, cierra las demás sesiones de la persona y responde `204`. | `400 VALIDATION_ERROR` (al menos 12 caracteres y distinta de la actual), `403 INVALID_CURRENT_PASSWORD`, `429 TOO_MANY_ATTEMPTS` (con la cabecera `Retry-After`) | RF-19 |
| GET | `/api/v1/me/totals?period=AAAA-MM` | Totales propios del periodo: `approvedCents`, `pendingCents`. | | RF-17 |

**Gastos**

| Método | Ruta | Qué hace | Errores relevantes | RF |
|---|---|---|---|---|
| POST | `/api/v1/expenses` | Apunta un gasto `{ date, amountCents, category, concept }`; responde `201` con el gasto `{ id, date, amountCents, category, concept, period, status, author: { id, name }, createdAt }`. El concepto se guarda sin espacios al principio ni al final. | `400 VALIDATION_ERROR` (`REQUIRED` si falta o está vacío, también un concepto solo con espacios; `INVALID` si la forma o el tipo no son correctos, la fecha no existe o el importe no es entero o es mayor que 2.147.483.647; `DATE_IN_FUTURE`, `DATE_TOO_OLD`, `AMOUNT_NOT_POSITIVE`, `UNKNOWN_CATEGORY`, `CONCEPT_LENGTH`) | RF-01, RF-02, RF-03 |
| GET | `/api/v1/expenses?period=&status=&authorId=&scope=mine\|all` | Lista sin paginación: responde `200 { expenses: [...] }`, cada gasto con la forma de la respuesta de `POST /api/v1/expenses`, ordenados por fecha descendente y, a igual fecha, del último apuntado al primero. `scope=mine` (por defecto) devuelve los gastos propios; `scope=all` y `authorId` son solo para responsables; `authorId` sin `scope` equivale a `scope=all`, y un `authorId` que no es de ninguna cuenta da una lista vacía. `period` es obligatorio salvo con `status=PENDING`: sin `period`, con `status=PENDING`, devuelve todos los Pendientes. | `400 VALIDATION_ERROR` (`REQUIRED` en `period`; `INVALID` en `period`, `status`, `scope` o `authorId`, que debe ser un UUID y no se combina con `scope=mine`), `403 FORBIDDEN` (miembro con `scope=all` o con `authorId`) | RF-10, RF-11 |
| GET | `/api/v1/expenses/pending-count` | Cuántos gastos Pendientes de otras personas, de cualquier periodo, esperan decisión (solo responsables): responde `200 { count }`. | `403 FORBIDDEN` (miembro) | RF-11 |
| GET | `/api/v1/expenses/{id}` | Detalle con el historial de eventos: el gasto con la forma de la respuesta de `POST /api/v1/expenses`, `updatedAt` (instante de la última edición o decisión) y `history: [{ type, actor: { id, name }, at, reason }]` en orden cronológico, con `reason` `null` si no hay motivo. Lo ve quien lo apuntó y cualquier responsable. | `404 NOT_FOUND` (inexistente, `id` que no es un UUID, o ajeno para un miembro) | RF-09, RF-12 |
| PUT | `/api/v1/expenses/{id}` | Edita un gasto Pendiente propio con `{ date, amountCents, category, concept }`, los cuatro obligatorios y con las validaciones de `POST /api/v1/expenses`; recalcula el periodo. Responde `200` con el gasto en la forma de la respuesta de `POST /api/v1/expenses`, con el periodo recalculado y el mismo `createdAt`. | `400 VALIDATION_ERROR`, `403 NOT_AUTHOR` (responsable que no es el autor), `404 NOT_FOUND` (inexistente, `id` que no es un UUID, o ajeno para un miembro), `409 INVALID_STATE`, `409 PERIOD_CLOSED` | RF-04 |
| DELETE | `/api/v1/expenses/{id}` | Borra un gasto Pendiente propio; responde `204`. | `403 NOT_AUTHOR` (responsable que no es el autor), `404 NOT_FOUND` (inexistente, `id` que no es un UUID, o ajeno para un miembro), `409 INVALID_STATE` | RF-05 |
| POST | `/api/v1/expenses/{id}/approve` | Aprueba un gasto Pendiente de otra persona (solo responsables) con `{ updatedAt }`, el `updatedAt` del detalle revisado. Responde `200` con el detalle en la forma de `GET /api/v1/expenses/{id}`. | `400 VALIDATION_ERROR` (`updatedAt`: `REQUIRED`, `INVALID`), `403 FORBIDDEN` (miembro), `403 OWN_EXPENSE`, `404 NOT_FOUND` (inexistente o `id` que no es un UUID), `409 INVALID_STATE`, `409 EXPENSE_CHANGED` (el gasto cambió después de ese `updatedAt`), `409 PERIOD_CLOSED` | RF-06 |
| POST | `/api/v1/expenses/{id}/reject` | Rechaza un gasto Pendiente de otra persona (solo responsables) con `{ reason, updatedAt }`; el motivo se guarda sin espacios al principio ni al final. Responde `200` con el detalle en la forma de `GET /api/v1/expenses/{id}`. | `400 VALIDATION_ERROR` (`reason`: `REQUIRED`, `INVALID`, `REASON_LENGTH`; `updatedAt`: `REQUIRED`, `INVALID`), `403 FORBIDDEN` (miembro), `403 OWN_EXPENSE`, `404 NOT_FOUND` (inexistente o `id` que no es un UUID), `409 INVALID_STATE`, `409 EXPENSE_CHANGED` (el gasto cambió después de ese `updatedAt`), `409 PERIOD_CLOSED` | RF-07 |
| POST | `/api/v1/expenses/{id}/revert` | Revierte a Pendiente con `{ reason }` (solo responsables). | `400 VALIDATION_ERROR`, `403 OWN_EXPENSE`, `404`, `409 INVALID_STATE`, `409 PERIOD_CLOSED` | RF-08 |

**Periodos e informes (solo responsables)**

| Método | Ruta | Qué hace | Errores relevantes | RF |
|---|---|---|---|---|
| GET | `/api/v1/periods` | Periodos desde `startMonth` hasta el mes en curso: `month`, `status`, `closedBy`, `closedAt`, `pendingCount`, `closable`. | | RF-13 |
| POST | `/api/v1/periods/{month}/close` | Cierra el periodo indicado. | `409 PERIOD_NOT_CLOSABLE` con `reason`: `NOT_OLDEST_OPEN`, `NOT_ENDED`, `HAS_PENDING`, `ALREADY_CLOSED` | RF-14 |
| GET | `/api/v1/periods/{month}/export` | Descarga el CSV (`text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="gastos-AAAA-MM.csv"`). | `409 PERIOD_OPEN` | RF-15 |
| GET | `/api/v1/reports/totals?period=AAAA-MM` | `byCategory[]` y `byPerson[]` con `approvedCents` y `pendingCents`, y `total`. | | RF-16 |

**Cuentas (solo responsables)**

| Método | Ruta | Qué hace | Errores relevantes | RF |
|---|---|---|---|---|
| GET | `/api/v1/users` | Lista las cuentas (activas y desactivadas). | | RF-21 |
| POST | `/api/v1/users` | Crea una cuenta con `{ name, email, role, temporaryPassword }`. | `400 VALIDATION_ERROR`, `409 EMAIL_TAKEN` | RF-20 |
| PUT | `/api/v1/users/{id}` | Modifica `{ name, role, active }`; desactivar cierra sus sesiones. | `404`, `409 MIN_MANAGERS` | RF-21, RF-22 |
| POST | `/api/v1/users/{id}/reset-password` | Fija `{ temporaryPassword }`, activa `mustChangePassword` y cierra sus sesiones. | `400 VALIDATION_ERROR`, `404` | RF-21 |

### 4.2 Formato de la exportación

Es un fichero CSV en UTF-8 con BOM, con separador `;` y fin de línea CRLF, con una fila por gasto aprobado cuyo periodo es el mes exportado, ordenadas por fecha y después por persona (D-17, D-31).

```text
fecha;periodo;persona;categoria;concepto;importe;aprobado_por;aprobado_el
2026-11-28;2026-12;Ana López;Dietas;Comida en Zaragoza;12,50;Luis Pérez;2026-12-03 10:15
```

| Columna | Contenido |
|---|---|
| `fecha` | Fecha del gasto, `AAAA-MM-DD`. |
| `periodo` | Periodo contable, `AAAA-MM`. |
| `persona` | Nombre de quien apuntó el gasto. |
| `categoria` | Etiqueta en español de la categoría. |
| `concepto` | Texto del concepto. Si empieza por `=`, `+`, `-`, `@`, tabulador o retorno de carro, se le antepone `'` para que la hoja de cálculo no lo ejecute como fórmula. Los campos que contienen `;`, comillas o saltos de línea van entre comillas dobles, con las comillas internas duplicadas. |
| `importe` | Euros con coma decimal y dos decimales, sin separador de miles (`1234,50`). |
| `aprobado_por` | Nombre del responsable de la última aprobación. |
| `aprobado_el` | Fecha y hora de esa aprobación en la zona de la instalación, `AAAA-MM-DD HH:MM`. |

## 5. Decisiones de solución

D-26 y D-27 se añadieron al PRD al preparar este documento (huecos detectados y resueltos con la persona). Las decisiones de solución empiezan en D-28.

| Id | Decisión | Motivo | Alternativas descartadas | Riesgos |
|---|---|---|---|---|
| D-28 | Al instalar se fija un mes de inicio (por defecto, el mes en curso). Los meses anteriores cuentan como cerrados, así que un gasto con fecha anterior va al mes de inicio por la regla de D-11. | La regla de D-11 se aplica sin excepciones desde el primer día y nunca hay periodos casi vacíos que cerrar. | Abrir como periodos los meses anteriores a la instalación (habría que cerrarlos antes del primero real). Rechazar gastos anteriores a la instalación (se pierden). | Los gastos de antes de la instalación cuentan en el mes de inicio; RK-01 ya cubre la confusión entre fecha y periodo. |
| D-29 | Todas las reglas de fechas («hoy», fecha futura, 90 días, fin de mes) usan una zona horaria fija de la instalación, configurable por variable de entorno y con `Europe/Madrid` por defecto. La fecha de un gasto es un día del calendario, sin hora. | Un solo equipo implica un solo reloj; evita que un gasto apuntado de madrugada cambie de día o de mes. | UTC (desplaza días y meses en España). La zona del navegador (reglas distintas por persona y fáciles de esquivar). | Una zona mal configurada desplaza las reglas: mitigado con el valor por defecto y tests en los bordes de mes (G-05). |
| D-30 | La sesión es una cookie `httpOnly`, `Secure` y `SameSite=Lax` con un identificador aleatorio cuyo hash se guarda en la base de datos. Caduca tras 30 días sin uso. Desactivar la cuenta, restablecer la contraseña o cambiarla cierra las demás sesiones. La interfaz y la API se sirven desde el mismo origen. | Revocación inmediata (D-23, D-27) y sesión fuera del alcance del JavaScript de la página. Los 30 días evitan iniciar sesión cada vez desde el móvil (objetivo de 30 segundos, D-24). | JWT en cabecera (revocar exige lista de bloqueo y el token queda expuesto a XSS). JWT en cookie (mismo problema de revocación). Caducidad corta, de 8 horas (obliga a iniciar sesión casi cada vez en el móvil). | Un móvil compartido mantiene la sesión abierta (RK-11). El mismo origen obliga a que la API sirva la interfaz en producción. |
| D-31 | El CSV usa el formato de Excel en español: UTF-8 con BOM, `;`, coma decimal, fechas `AAAA-MM-DD` y periodo `AAAA-MM`. Los textos se neutralizan frente a la inyección de fórmulas. | Se abre con doble clic en un Excel en español sin romper acentos ni importes. | CSV estándar RFC 4180 con `,` y punto decimal (en un Excel en español sale todo en una columna). | Un programa contable que espere el formato estándar necesitará ajustar la importación (RK-01 del PRD, supuesto del CSV). |
| D-32 | Los importes se guardan y viajan como enteros en céntimos. La conversión a euros solo ocurre en la interfaz y en el CSV. | Las sumas son exactas y no hay errores de coma flotante en los totales. | Número decimal en la base de datos y en la API (exige un tipo decimal en todas las capas). Coma flotante (errores de redondeo). | Errores al convertir en la interfaz (RK-10). |
| D-33 | El rastro es una lista de eventos por gasto (`CREATED`, `APPROVED`, `REJECTED`, `REVERTED`) con autor, instante y motivo, a la que solo se añaden eventos. El estado actual también se guarda en el gasto para poder consultarlo y filtrar. | Con reversiones, un gasto puede tener varias decisiones; unos campos «aprobado por» en el gasto perderían las anteriores. | Campos de última decisión en el gasto (pierde el historial). Una tabla de auditoría genérica para todo el sistema (más de lo que pide D-16). | Que el estado guardado y el último evento no coincidan: se escriben en la misma transacción y se comprueba en los tests. |
| D-34 | Borrar un gasto Pendiente lo elimina por completo, con su evento de creación. | Sobre un gasto Pendiente nadie ha decidido nada que rastrear (D-16), y así no aparece en ninguna lista ni total. | Borrado lógico con una marca (los datos siguen ahí y hay que filtrarlos en todas las consultas). | No queda constancia de que existió un gasto borrado; aceptado por D-16. |
| D-35 | Los cierres se guardan como un registro por mes cerrado (quién y cuándo), y el mes de inicio, en los datos de la instalación. Un periodo está abierto si no es anterior al inicio y no tiene registro de cierre. | Deja constancia de quién cerró cada mes y cuándo, y deduce el estado de cada mes sin una tabla de todos los meses. | Un único campo «último mes cerrado» (pierde quién y cuándo). Una fila por cada mes creada de antemano (hay que mantenerla). | Ninguno relevante. |
| D-36 | Toda transición (editar, borrar, aprobar, rechazar, revertir, cerrar) comprueba el estado y el periodo actuales en la misma transacción en que escribe. Si otro cambio ha llegado antes, responde `409`. El cierre recibe el mes explícitamente. | Dos responsables pueden actuar a la vez sobre el mismo gasto, o pulsar «cerrar» dos veces; el mes explícito impide cerrar dos meses por un doble clic. | Que gane la última escritura (puede aprobar un gasto recién revertido o borrado). `POST /periods/close` sin mes (un doble clic cierra dos meses). | Algún `409` inesperado para el usuario: la interfaz recarga el gasto y explica el motivo. |
| D-37 | Hay un formato de error único `{ error: { code, message, details } }`, con códigos estables en inglés y mensajes en español. Un gasto ajeno se responde como `404` a un miembro, para no revelar que existe. | La interfaz puede reaccionar por código y los tests comprueban códigos, no textos. | Solo mensajes de texto (frágiles para la interfaz y los tests). `403` para gastos ajenos (revela que existen). | Ninguno relevante. |
| D-38 | La instalación es un comando de línea que solo funciona sin cuentas. Lee de variables de entorno los nombres, correos y contraseñas temporales de los dos primeros responsables y el mes de inicio opcional. | Ningún secreto en el repositorio, y nadie puede apropiarse de una instalación recién desplegada. | Una pantalla web de alta inicial (el primero que llega se queda con la instalación). Datos de arranque en un fichero del repositorio (secretos versionados). | Quien instala conoce las contraseñas temporales, pero D-27 obliga a cambiarlas en el primer acceso. |
| D-39 | Hay una única interfaz React pensada primero para el móvil, que se adapta al escritorio, sin una versión separada para cada dispositivo. | D-25 exige todas las funciones en los dos; una sola interfaz evita duplicar el trabajo. | Dos interfaces, una para móvil y otra para escritorio (el doble de trabajo). Diseño solo para escritorio, ajustado después (las tablas no caben en el móvil). | Las pantallas con tablas (totales, periodos) necesitan una presentación en tarjetas en el móvil. |
| D-40 | Contraseñas con un mínimo de 12 caracteres y sin reglas de composición. Se guardan solo como hash lento con sal; el algoritmo concreto y su dependencia se justifican en el `design.md` del change de acceso. | La longitud protege más que las reglas de composición, que llevan a contraseñas previsibles. | Reglas de composición (mayúscula, número, símbolo). Mínimo de 8 caracteres. | Los ataques de fuerza bruta contra el inicio de sesión (RK-09). |
| D-41 | Las listas se filtran por periodo (y por estado y persona) y no se paginan. | Un equipo de 30 personas genera como mucho unos cientos de gastos al mes; paginar añade complejidad sin beneficio. | Paginación por cursor o por páginas. | Si el volumen crece más de lo previsto, habrá que paginar en un change posterior. |

## 6. Reglas para cada change

Además de las reglas de `openspec/config.yaml`, todo change de esta iniciativa cumple lo siguiente:

1. **Un change por concern.** Cada change avanza un único slice de `03-slices.md` y no mezcla, por ejemplo, gastos con cuentas. Un slice grande puede repartirse en varios changes.
2. **Nombre en kebab-case con verbo**, por ejemplo `add-expense-registration`, `add-period-close`.
3. **Trazabilidad en la propuesta.** `proposal.md` cita el slice, su issue y los RF-XX que cubre. `design.md` cita las D-XX de este documento que aplica y añade las suyas.
4. **Capacidades de las specs.** Las specs se organizan en estas capacidades de `openspec/specs/`: `accounts` (acceso, contraseñas y cuentas), `expenses` (apuntar, editar, borrar y listar), `approvals` (decidir, revertir y rastro), `periods` (asignación y cierre), `exports` (CSV), `reports` (totales) y `platform` (lo transversal y ajeno al dominio: disponibilidad, formato de error común, configuración al arrancar e interfaz desde el mismo origen). Un change nuevo amplía la capacidad que le toca en lugar de crear otra.
5. **El reloj y la zona horaria se inyectan.** Ninguna regla de fecha lee el reloj del sistema directamente; los tests fijan «hoy» y la zona (D-29).
6. **Permisos en cada endpoint.** Todo endpoint nuevo declara quién puede llamarlo, y sus specs incluyen al menos un escenario sin sesión y otro con un rol o un autor no permitido.
7. **Contratos de la sección 4.** Un change que necesite cambiar una ruta, un código de error o el formato del CSV actualiza primero este documento, a través de la persona, y después el código.
8. **Al archivar**, las specs se sincronizan en `openspec/specs/` y el estado del slice se actualiza en `03-slices.md`.

## 7. Gate común de validación

| Id | Comprobación | Evidencia |
|---|---|---|
| G-01 | `npm run check` pasa en local y en CI (tests, dependencias fijadas, OpenSpec válido). | Salida del comando en `VALIDATION.md` y el check de CI en verde en la PR. |
| G-02 | Cada escenario WHEN/THEN de las specs del change tiene al menos un test automático que primero falló (RED) y después pasó (GREEN). | Lista de escenarios con el nombre de su test en `VALIDATION.md`, y la salida de los tests. |
| G-03 | Las reglas de capas se respetan: `src/backend/domain` no importa de otras capas, ni de Express ni de Prisma, y los handlers no usan Prisma. | Revisión del diff registrada en `VALIDATION.md` (y, cuando exista, la comprobación automática que añada el slice de arranque). |
| G-04 | Los permisos de cada endpoint nuevo están probados: sin sesión (`401`), con contraseña temporal (`403`), rol insuficiente (`403`) y gasto ajeno o propio, según la regla (`404` o `403`). | Tests de endpoint nombrados en `VALIDATION.md`. |
| G-05 | Las reglas de fecha están probadas con el reloj fijado, incluidos los bordes: último y primer día de mes en `Europe/Madrid`, exactamente 90 y 91 días, y hoy frente a mañana. | Tests de dominio nombrados en `VALIDATION.md`. |
| G-06 | Los flujos del slice se han probado a mano en un móvil (o un navegador a 360 px) y en escritorio con la aplicación arrancada. | Tarea `[MANUAL]` en `VALIDATION.md` con lo comprobado en cada dispositivo. |
| G-07 | Si el slice escribe historial o transiciones, el estado guardado coincide con el último evento y los cambios simultáneos responden `409`. | Tests de servicio de aplicación nombrados en `VALIDATION.md`. |
| G-08 | Los cambios de esquema tienen su migración generada con `prisma migrate` y aplicada desde cero sin errores. | Nombre de la migración y salida de la aplicación en `VALIDATION.md`. |
| G-09 | `VALIDATION.md` está firmado por la persona responsable del change. | Sección «Firma» de `VALIDATION.md` rellenada y casilla marcada; el gate de la PR (`scripts/sdd_gate.mjs`) lo comprueba. |

## 8. Matriz de trazabilidad

| R-XX | RF que lo cubren | Decisiones |
|---|---|---|
| R-01 | RF-01, RF-24 | D-06, D-07, D-08, D-12, D-32, D-39 |
| R-02 | RF-02 | D-09, D-11, D-29 |
| R-03 | RF-03, RF-04 | D-10, D-11, D-28, D-35 |
| R-04 | RF-04, RF-05 | D-11, D-13, D-34 |
| R-05 | RF-06, RF-07 | D-12, D-20, D-33, D-36 |
| R-06 | RF-08 | D-14, D-20, D-33, D-36 |
| R-07 | RF-09 | D-16, D-33 |
| R-08 | RF-10, RF-11, RF-12 | D-05, D-21, D-37, D-41 |
| R-09 | RF-13, RF-14 | D-15, D-26, D-35, D-36 |
| R-10 | RF-15 | D-17, D-31 |
| R-11 | RF-16, RF-17 | D-18, D-21 |
| R-12 | RF-18 | D-22, D-23, D-30 |
| R-13 | RF-20, RF-21, RF-22, RF-23 | D-20, D-22, D-23, D-27, D-28, D-38 |
| R-14 | RF-24 | D-24, D-25, D-39 |
| R-15 | RF-19 | D-27, D-40 |

## 9. Riesgos y preguntas abiertas

**Riesgos.**

| Id | Riesgo | Mitigación |
|---|---|---|
| RK-08 | Un concepto que empieza por `=` o `+` se ejecuta como fórmula al abrir el CSV (inyección de fórmulas). | Neutralización de esos textos (sección 4.2, D-31) y un test de exportación con esos casos. |
| RK-09 | Ataques de fuerza bruta contra el inicio de sesión. | Hash lento (D-40) y límite de intentos fallidos por cuenta y por origen (D-59 de `add-installation-and-login`): 5 fallos con el mismo correo o 20 desde el mismo origen en 15 minutos bloquean ese correo u origen durante 15 minutos. Límite del cambio de contraseña (D-68 de `add-password-change`): 5 contraseñas actuales incorrectas de una cuenta en 15 minutos bloquean su cambio de contraseña durante 15 minutos. |
| RK-10 | Errores al convertir entre euros y céntimos en la interfaz (por ejemplo, «12,5» o «12.50»). | Conversión en un único punto de la interfaz, con tests de los formatos habituales; la API solo acepta enteros. |
| RK-11 | Una sesión de 30 días queda abierta en un móvil compartido o perdido. | Cierre de sesión visible; un responsable puede restablecer la contraseña o desactivar la cuenta, y eso cierra todas sus sesiones (D-30). |
| RK-12 | La zona horaria de la instalación está mal configurada y desplaza «hoy» y los fines de mes. | Valor por defecto `Europe/Madrid`, el arranque falla si la zona no es válida, y tests de bordes (G-05). |

**Preguntas abiertas.** Ninguna.

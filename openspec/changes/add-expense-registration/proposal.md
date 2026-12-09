# Proposal

## Why

Avanza el slice **S-02: Apuntar un gasto y ver los míos** (issue #9) de [`03-slices.md`](../../../docs/initiatives/expense-tracker-mvp/03-slices.md). Su sub-issue es #22 y es el primero de los dos changes del slice; el segundo, `add-my-expenses-list` (#23), entrega la lista y el detalle. Cubre RF-01, RF-02, RF-03 (asignación con el mes de inicio) y la parte de RF-24 del formulario de alta.

Hoy el equipo puede instalar la aplicación y entrar, pero no puede hacer lo único para lo que existe: apuntar un gasto. Los gastos siguen llegando por mensajes, tickets en un cajón y hojas de cálculo, con fechas imposibles, importes mal escritos y meses mezclados. Apuntar es la acción que más veces se repite, así que tiene que costar menos de 30 segundos desde el móvil (D-24). Y cada gasto tiene que caer en el periodo contable correcto sin que nadie lo elija: si el mes de su fecha es anterior a la instalación, en el mes de inicio (D-11, D-28).

## What Changes

- **Apuntar un gasto propio** (RF-01, D-06, D-07, D-08, D-12, D-32): cualquier persona con sesión, responsable o miembro, apunta un gasto con fecha (día del calendario), importe en céntimos, una de las cinco categorías y concepto.
  - El sistema guarda a la persona como autora, crea el gasto Pendiente, le asigna el periodo y responde `201` con el gasto.
  - Lo que llegue en el cuerpo como autor, periodo o estado se ignora: siempre los pone el sistema (D-11).
  - Queda registrado en el historial del gasto un evento de creación con su autora y el instante (D-33).
- **Validaciones al apuntar** (RF-02, D-09, D-29), con un detalle por campo en `400 VALIDATION_ERROR`:
  - Fecha posterior a hoy (`DATE_IN_FUTURE`) o con más de 90 días de antigüedad (`DATE_TOO_OLD`). «Hoy» se cuenta en la zona horaria de la instalación; exactamente 90 días se acepta y 91 no.
  - Importe de cero o negativo (`AMOUNT_NOT_POSITIVE`). Un importe que no es un número entero de céntimos o que supera 2.147.483.647 céntimos es `INVALID`: es un límite técnico, no un tope de negocio (decidido por la persona).
  - Categoría fuera de la lista (`UNKNOWN_CATEGORY`).
  - Concepto: se recortan los espacios del principio y del final antes de validar y guardar. Vacío o solo con espacios es `REQUIRED`, como cualquier campo que falta; más de 200 caracteres es `CONCEPT_LENGTH` (decidido por la persona).
  - Un campo que falta es `REQUIRED`; una fecha con otra forma o que no existe (`2026-02-30`), `INVALID`.
- **Asignación del periodo contable** (RF-03, D-10, D-11, D-28): el periodo es el mes de la fecha si está abierto y, si no, el primer mes abierto. Los meses anteriores al mes de inicio de la instalación cuentan como cerrados, así que un gasto con fecha anterior al mes de inicio va al mes de inicio y conserva su fecha real. Los meses cerrados por un cierre llegan en S-07.
- **Formulario para apuntar un gasto** (RF-24, D-24, D-39):
  - La pantalla de inicio ofrece «Apuntar gasto». El formulario tiene los cuatro campos, propone la fecha de hoy y se envía en un solo paso.
  - La fecha propuesta es la del navegador (decidido por la persona): solo es un valor inicial; la API sigue siendo quien decide qué es «hoy».
  - El importe se escribe en euros con coma o punto y hasta dos decimales (`12`, `12,5`, `12.50`), sin separador de miles ni signo (decidido por la persona). La conversión a céntimos ocurre en un único punto de la interfaz (RK-10).
  - Las categorías se muestran con su etiqueta en español. Los errores se explican en español junto a su campo, tanto los que comprueba la interfaz como los que devuelve la API.
  - Al guardar, vuelve a la pantalla de inicio con un aviso que dice importe, categoría y periodo; si el periodo no es el mes de la fecha, el aviso lo dice expresamente (RK-01) (decidido por la persona). `add-my-expenses-list` llevará después a la lista.
  - Se usa igual en un móvil de 360 px y en el escritorio.
- **Documentos de la iniciativa** (se aprueban con esta propuesta): en `02-solution.md`, la fila de `POST /api/v1/expenses` de la sección 4.1 precisa la forma de la respuesta `201` (`{ id, date, amountCents, category, concept, period, status, author: { id, name }, createdAt }`, decidida por la persona), que el concepto se guarda recortado, y los códigos de detalle de `400 VALIDATION_ERROR`: añade `REQUIRED` (falta o vacío, también un concepto solo con espacios) e `INVALID` (forma o tipo incorrectos, fecha inexistente, importe no entero o mayor que 2.147.483.647) a los cinco que ya lista. El campo *Fecha* anota la actualización. No cambia ninguna ruta, método ni código de estado. Al archivar, se actualiza la fila de S-02 en la tabla de progreso de `03-slices.md`. `01-prd.md` no cambia.

### Endpoints `/api/v1`

| Método | Ruta | Cambio | Quién puede llamarla |
|---|---|---|---|
| POST | `/api/v1/expenses` | Nuevo. Apunta un gasto `{ date, amountCents, category, concept }` de quien tiene la sesión y responde `201` con `{ id, date, amountCents, category, concept, period, status, author: { id, name }, createdAt }`, con `status` `PENDING`. Errores: `400 VALIDATION_ERROR` (detalles `REQUIRED`, `INVALID`, `DATE_IN_FUTURE`, `DATE_TOO_OLD`, `AMOUNT_NOT_POSITIVE`, `UNKNOWN_CATEGORY`, `CONCEPT_LENGTH`), `401 UNAUTHENTICATED` y `403 PASSWORD_CHANGE_REQUIRED`. | Cualquier persona con sesión y sin contraseña temporal, responsable o miembro. Solo apunta gastos propios. |

## Capabilities

### New Capabilities

- `expenses`: apuntar un gasto propio, sus validaciones con «hoy» en la zona horaria de la instalación, los permisos del alta y el formulario de alta en la interfaz. Los changes siguientes de S-02 y S-03 añaden aquí listar, ver el detalle, editar y borrar.
- `periods`: la asignación del periodo contable a un gasto desde el mes de inicio. S-07 añadirá aquí los meses cerrados por cierre y el cierre de mes.

### Modified Capabilities

Ninguna. `accounts` no cambia: su «Pantalla de inicio y salida» sigue igual y el botón «Apuntar gasto» se describe en `expenses`. `platform` tampoco: la zona horaria ya se configura con `APP_TIMEZONE`.

## Out of scope

- La lista de mis gastos de un periodo, su filtro por estado y el detalle con quién lo apuntó y cuándo (RF-09, RF-10, RF-12): van en `add-my-expenses-list` (#23), que también cubre el gate S-02-G2 y cierra el slice.
- Editar o borrar un gasto Pendiente (RF-04, RF-05): van en `add-pending-expense-correction` (#24), en S-03.
- Aprobar, rechazar y revertir (eventos `APPROVED`, `REJECTED` y `REVERTED`): S-04 y S-06.
- Meses cerrados por un cierre y el gasto tardío que va al primer mes abierto: S-07. Aquí solo existen los meses anteriores al mes de inicio como cerrados.
- Que la API diga a la interfaz qué día es hoy en la zona de la instalación: la persona ha decidido usar la fecha del navegador como valor inicial.
- Topes de importe por categoría u otras políticas de gasto, justificantes, otras monedas, proyectos o clientes: no-objetivos del PRD (D-02, D-07, D-08, D-09).
- Borradores: un gasto nace Pendiente (D-12).
- Evitar duplicados si alguien apunta dos veces el mismo gasto: la interfaz solo desactiva el botón mientras envía.

## Impact

- **Código nuevo o cambiado:** `src/backend/` (capas `domain`, `application`, `infrastructure` y `api`, y `main.ts`) y `src/frontend/app/` (cliente de la API, pantalla nueva del formulario, conversión de euros, etiquetas de categorías, `HomeScreen`, `App` y estilos).
- **Base de datos:** esquema nuevo de gastos y de su historial de eventos, con su migración generada con `prisma migrate`. La instalación existente no cambia.
- **Dependencias nuevas:** ninguna previstas.
- **Documentación y fuentes de verdad:** `02-solution.md` (fila de `POST /api/v1/expenses` y campo *Fecha*) y, al archivar, la fila de S-02 en `03-slices.md`. La PR cierra #22; no cierra #9, porque `add-my-expenses-list` sigue abierto.

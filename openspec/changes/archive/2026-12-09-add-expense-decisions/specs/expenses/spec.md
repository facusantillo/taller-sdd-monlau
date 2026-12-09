# Spec Delta

## MODIFIED Requirements

### Requirement: Detalle de un gasto con su historial

`GET /api/v1/expenses/{id}` SHALL responder `200` a quien apuntó el gasto y a cualquier responsable con el gasto, en la forma de la respuesta del alta, más `updatedAt` (instante ISO 8601 de la última edición o decisión; al apuntarlo, igual que `createdAt`) y `history`: sus eventos en orden cronológico, cada uno con `type` (`CREATED`, `APPROVED`, `REJECTED` o `REVERTED`), `actor` (`id` y `name`), `at` (instante ISO 8601) y `reason` (`null` si no tiene motivo).

#### Scenario: Quien lo apuntó ve su gasto

- **GIVEN** que Marta apuntó un gasto en el instante `2026-12-09T09:30:00.000Z`
- **WHEN** Marta pide `GET /api/v1/expenses/{id}` con su `id`
- **THEN** la API responde `200` con el gasto completo, `author` Marta, `createdAt` `2026-12-09T09:30:00.000Z` y `updatedAt` `2026-12-09T09:30:00.000Z`
- **AND** `history` tiene un único evento `{ type: "CREATED", actor: { id, name } de Marta, at: "2026-12-09T09:30:00.000Z", reason: null }`

#### Scenario: Un responsable ve un gasto ajeno

- **GIVEN** que Marta apuntó un gasto
- **WHEN** Ana, responsable, pide su detalle
- **THEN** la API responde `200` con el gasto, su `updatedAt` y su historial, con `author` Marta

#### Scenario: Historial en orden cronológico

- **GIVEN** que un gasto de Marta tiene el evento `CREATED` de Marta a las 09:30 y después el evento `REJECTED` de Ana a las 11:00 con el motivo «Falta el ticket»
- **WHEN** Marta pide su detalle
- **THEN** `history` tiene primero el evento `CREATED` con `reason` `null` y después el `REJECTED` con Ana como `actor` y `reason` «Falta el ticket»

#### Scenario: updatedAt tras una edición

- **GIVEN** que Marta apuntó un gasto en el instante `2026-12-09T09:30:00.000Z` y lo editó en el instante `2026-12-09T10:15:00.000Z`
- **WHEN** Marta pide su detalle
- **THEN** la API responde `200` con `createdAt` `2026-12-09T09:30:00.000Z` y `updatedAt` `2026-12-09T10:15:00.000Z`

#### Scenario: updatedAt solo en el detalle

- **WHEN** Marta pide la lista de su periodo, apunta un gasto o edita uno
- **THEN** ninguna de esas respuestas incluye `updatedAt`

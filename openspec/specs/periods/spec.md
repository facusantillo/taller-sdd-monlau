# periods Specification

## Purpose

Los periodos contables del equipo: qué mes cuenta cada gasto según su fecha y los meses abiertos o cerrados, y el cierre ordenado de los meses.

## Requirements

### Requirement: Asignación del periodo contable al apuntar

Al apuntar un gasto, el sistema SHALL asignarle como periodo contable el mes de su fecha si ese mes está abierto y, si no, el primer mes abierto posterior. Los meses anteriores al mes de inicio de la instalación MUST contar como cerrados. El gasto conserva siempre su fecha real, aunque su periodo sea otro mes.

#### Scenario: Fecha anterior al mes de inicio

- **GIVEN** que el mes de inicio de la instalación es `2026-12` y hoy es 2026-12-09 en su zona horaria
- **WHEN** Marta apunta un gasto con la fecha `2026-11-20`
- **THEN** la API responde `201` con `period` `2026-12` y `date` `2026-11-20`

#### Scenario: Fecha en el mes de inicio

- **GIVEN** que el mes de inicio de la instalación es `2026-12` y hoy es 2026-12-09 en su zona horaria
- **WHEN** Marta apunta un gasto con la fecha `2026-12-01`
- **THEN** la API responde `201` con `period` `2026-12`

#### Scenario: Fecha posterior al mes de inicio

- **GIVEN** que el mes de inicio de la instalación es `2026-11` y hoy es 2026-12-09 en su zona horaria
- **WHEN** Marta apunta un gasto con la fecha `2026-12-05`, y otro con la fecha `2026-11-30`
- **THEN** la API responde `201` con `period` `2026-12` para el primero y `2026-11` para el segundo

#### Scenario: Fecha del último día del mes anterior al inicio

- **GIVEN** que el mes de inicio de la instalación es `2026-12` y hoy es 2026-12-01 en su zona horaria
- **WHEN** Marta apunta un gasto con la fecha `2026-11-30`
- **THEN** la API responde `201` con `period` `2026-12` y `date` `2026-11-30`

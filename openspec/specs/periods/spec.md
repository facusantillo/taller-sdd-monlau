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

### Requirement: Recalcular el periodo contable al editar

Al editar un gasto Pendiente, el sistema SHALL volver a asignarle el periodo contable con la misma regla que al apuntarlo, a partir de la fecha nueva: el mes de esa fecha si está abierto y, si no, el primer mes abierto posterior. El gasto conserva siempre su fecha real, aunque su periodo sea otro mes.

#### Scenario: La fecha pasa a un mes abierto anterior

- **GIVEN** que el mes de inicio de la instalación es `2026-11`, hoy es 2026-12-09 en su zona horaria y Marta tiene un gasto Pendiente con la fecha `2026-12-05` y `period` `2026-12`
- **WHEN** Marta lo edita con la fecha `2026-11-28`
- **THEN** la API responde `200` con `date` `2026-11-28` y `period` `2026-11`

#### Scenario: La fecha pasa a un mes anterior al de inicio

- **GIVEN** que el mes de inicio de la instalación es `2026-12`, hoy es 2026-12-09 en su zona horaria y Marta tiene un gasto Pendiente con la fecha `2026-12-05` y `period` `2026-12`
- **WHEN** Marta lo edita con la fecha `2026-11-20`
- **THEN** la API responde `200` con `date` `2026-11-20` y `period` `2026-12`

#### Scenario: La fecha vuelve a su mes

- **GIVEN** que el mes de inicio de la instalación es `2026-11`, hoy es 2026-12-09 en su zona horaria y Marta tiene un gasto Pendiente con la fecha `2026-11-28` y `period` `2026-11`
- **WHEN** Marta lo edita con la fecha `2026-12-02`
- **THEN** la API responde `200` con `period` `2026-12`

#### Scenario: Sin cambiar la fecha, el periodo no cambia

- **GIVEN** que el mes de inicio de la instalación es `2026-12` y Marta tiene un gasto Pendiente con la fecha `2026-11-20` y `period` `2026-12`
- **WHEN** Marta lo edita cambiando solo el concepto
- **THEN** la API responde `200` con `date` `2026-11-20` y `period` `2026-12`

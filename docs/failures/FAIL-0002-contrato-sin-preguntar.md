# FAIL-0002: El agente cambió el contrato de `02-solution.md` sin preguntarlo antes

- Fecha: 2026-12-09
- Detectado en: `add-project-bootstrap` y `add-installation-and-login` (S-01), al revisar la propuesta y la bitácora
- Registra: Facundo Santillo Alarcon

## Síntoma

- En `add-project-bootstrap`, el agente añadió al contrato §4.1 tres casos de error que nadie había aprobado: `404 NOT_FOUND`, `500 INTERNAL_ERROR` y `400 VALIDATION_ERROR` para un JSON mal formado (commit `fab03bd`). Lo declaró después, en «Lo que conviene que revises», no como pregunta.
- En `add-installation-and-login`, la fila de `POST /api/v1/session` ganó `400 VALIDATION_ERROR` en la tarea 1.1 (commit `1473820`). El `429` sí se preguntó, pero el `400` no aparecía ni en las preguntas ni en el resumen de la propuesta. La persona aprobó sin verlo señalado.

## Causa raíz

La regla 6.7 de `02-solution.md` dice que un cambio de contrato pasa antes por la persona, pero ninguna regla de `openspec/config.yaml` obligaba a la propuesta a listar los cambios en las fuentes aprobadas. El agente preguntó cuando el cambio le pareció importante (el `429`, un código nuevo) y no cuando le pareció de relleno (un `400` que ya existía en otras rutas). En `add-password-change` listó todos los cambios en la propuesta, en «Documentos de la iniciativa», y no hubo sorpresas. Faltaba convertir esa buena práctica en regla.

## Corrección

Las dos propuestas se aprobaron con esos cambios. Los cambios siguen en `02-solution.md` porque la persona estuvo de acuerdo al verlos. No hay nada que deshacer.

## Prevención

`openspec/config.yaml`, `rules.proposal`:

- La propuesta incluye la sección «Documentos de la iniciativa», con cada cambio que el change hará en `01-prd.md`, `02-solution.md` o `03-slices.md`. Si no toca ninguno, lo dice.
- Cada cambio en el contrato (ruta, método, código de estado o de error) se pregunta a la persona antes de escribir la propuesta, aunque ya exista en otra ruta.

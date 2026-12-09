# Decisiones de arquitectura (ADR)

Las decisiones estructurales del proyecto: las que afectan a más de un change, son caras de revertir o un agente no podría deducir leyendo el código.

Las decisiones de un change viven en su `design.md` como D-XX. Una decisión sube a ADR cuando trasciende el change: elegir la base de datos, fijar la estructura en capas, cambiar la forma de autenticar.

## Cómo se escribe

1. Copia [`../templates/ADR.md`](../templates/ADR.md) como `ADR-NNNN-titulo-corto.md`, con el siguiente número libre.
2. Rellena todas las secciones. Las alternativas descartadas y su motivo son lo que evita que la discusión se repita.
3. Un ADR aceptado no se edita: si la decisión cambia, se escribe uno nuevo y el anterior pasa a "Sustituida por ADR-NNNN".

## Índice

| ADR | Decisión | Estado |
|---|---|---|
| [ADR-0001](ADR-0001-versionado-harness-por-slice.md) | Versionar el harness junto al producto: un tag por slice cerrado y una evolución del harness detrás. | Aceptada |

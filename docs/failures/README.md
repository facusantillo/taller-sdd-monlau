# Memoria de fallos

Los fallos que ya ocurrieron, por qué ocurrieron y qué impide que se repitan.

Cada fallo que se registra termina en algo duradero: un test, un check, un hook o una regla. Así el harness mejora con cada error en lugar de depender de que alguien lo recuerde. Un fallo sin prevención es una anécdota.

## Cuándo se registra

- Un agente introduce un error que llega a la validación o más allá.
- Un error se repite.
- La validación de un change descubre algo que el spec, el design o los checks deberían haber detectado.

## Cómo se escribe

1. Copia [`../templates/FAILURE.md`](../templates/FAILURE.md) como `FAIL-NNNN-titulo-corto.md`, con el siguiente número libre.
2. La sección **Prevención** es obligatoria y apunta a algo que existe en el repositorio. `npm run check` falla si está vacía.
3. Si la prevención necesita código (un test, un check), se hace en un change propio.

## Índice

| Fallo | Qué pasó | Prevención |
|---|---|---|
| | | |

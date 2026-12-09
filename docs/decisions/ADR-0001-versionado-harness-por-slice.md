# ADR-0001: Versionar el harness junto al producto: un tag por slice cerrado y una evolución del harness detrás

- Estado: Aceptada
- Fecha: 2026-12-09
- Decide: Facundo Santillo Alarcon
- Origen: cierre del slice S-01 (#8) y lo que dejó en la bitácora del harness (FAIL-0001 a FAIL-0008)

## Contexto

- `harness-v1.0.0` y `harness-v1.1.0` marcan el harness antes de la primera línea de producto. El README los da como punto de partida para clonar.
- Hasta S-01, una corrección del harness movía el tag vigente y una evolución creaba uno minor nuevo.
- Con S-01, `main` ya tiene producto (`src/`), y los tres changes del slice dejaron ocho fallos registrados en `docs/failures/`. Casi todos se corrigen en el harness: reglas, plantillas, hooks y un comando nuevo.
- Mover `harness-v1.1.0` sobre `main` metería el producto en el punto de partida.

La tesis del taller es que un harness no es una tarea de one-shot. Nace lejos de su versión final y evoluciona con el código, con las necesidades que van surgiendo y con los errores que el agente comete en el proceso.

## Decisión

1. Cuando se cierra un slice, su último PR lleva un tag anotado en `main`: `slice-S-XX`, sobre el squash que cierra el issue del slice.
2. Lo que ese slice enseñó sobre el harness (la bitácora, y los fallos registrados en `docs/failures/`) entra en `main` en una PR propia, sin OpenSpec, porque no es comportamiento del producto. Sobre su squash va un tag minor nuevo: `harness-v1.2.0` después de S-01, `harness-v1.3.0` después del siguiente slice que deje aprendizajes.
3. Todo lo que sale del trabajo con el producto es evolución, también lo que antes se habría llamado corrección. Los tags anteriores no se mueven.
4. `harness-v1.0.0` y `harness-v1.1.0` siguen siendo el punto de partida sin producto. Los tags posteriores llevan el producto de ese momento, y el README lo explica en su tabla de tags.
5. Cada tag se crea después del merge, sobre el squash, tras comprobar que es idéntico a la rama, y con el OK de la persona responsable.

## Alternativas descartadas

| Alternativa | Por qué no |
|---|---|
| Mover `harness-v1.1.0` con cada corrección | Mete el producto en el punto de partida, y borra la historia de cómo evolucionó el harness. |
| Aplicar las correcciones con cherry-pick sobre `harness-v1.1.0`, en commits fuera de `main` | Mantiene un harness sin producto, pero separa la evolución del código que la provocó. La historia del taller es justo que avanzan juntos. |
| Un solo tag por slice, que marque a la vez el producto y el harness | El tag del slice marcaría un estado del harness anterior a lo que el slice enseñó. Con dos tags se ve el ritmo: el slice cierra y el harness mejora. |
| Llevar la evolución del harness como change de OpenSpec | Las specs describen el comportamiento del producto. El harness tiene su propia trazabilidad: bitácora → `docs/failures/` → PR → tag. |

## Consecuencias

- `git log --oneline --decorate` cuenta la historia: cada `slice-S-XX` va seguido de su `harness-vX.Y.0`.
- Quien quiera empezar un proyecto propio sigue partiendo de `harness-v1.1.0`. Los tags posteriores sirven para ver el harness evolucionado, pero traen el producto de ejemplo.
- Un slice que no deja aprendizajes no sube la versión del harness. Su tag `slice-S-XX` existe igual.

## Cómo se comprueba

No hay un check automático: los tags los crea la persona, o el agente con su OK, al cerrar cada slice. La tabla de tags del README es el registro visible.

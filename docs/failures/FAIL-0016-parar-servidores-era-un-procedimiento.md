# FAIL-0016: La prevención de los procesos huérfanos era un procedimiento manual, no un arreglo

- Fecha: 2026-12-09
- Detectado en: `add-pending-expense-correction` (S-03), primer change con la prevención de FAIL-0011
- Registra: Facundo Santillo Alarcon

## Síntoma

Tras el `TaskStop` de `npm run e2e:db -- run dev`, Vite (PID 14364) y `tsx` (PID 16388) seguían escuchando en 5173 y 3000, por quinta vez. El agente siguió el procedimiento que `AGENTS.md` pedía desde `harness-v1.3.0`. Los buscó por puerto con `Get-NetTCPConnection` y por línea de comandos, los paró con `taskkill /PID … /T /F` y comprobó los puertos. Funcionó, pero el síntoma seguía y la limpieza costaba varios comandos en cada change.

## Causa raíz

FAIL-0011 convirtió el problema en una regla escrita: un procedimiento de cuatro pasos que el agente tenía que reconstruir cada vez. La causa (en Windows los hijos no mueren con el padre) no se puede arreglar desde el script, porque `TaskStop` mata el proceso de arriba sin avisar. Pero la limpieza sí se puede convertir en un comando.

## Corrección

En `add-pending-expense-correction`, el agente paró los dos procesos a mano con el procedimiento de `AGENTS.md`.

## Prevención

- `npm run stop` (`scripts/stop-dev.mjs`, con tests en `scripts/stop-dev.test.mjs`): busca lo que escucha en 3000 y 5173, se queda solo con los procesos cuya línea de comandos apunta a la carpeta del repositorio, los para con su árbol y comprueba los puertos. Un servidor de otra carpeta solo se nombra, nunca se para. Probado con un servidor del repositorio y otro ajeno a la vez.
- `AGENTS.md`, sección *Commands*: el procedimiento manual de FAIL-0011 pasa a ser `npm run stop`.

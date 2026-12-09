# FAIL-0011: Al parar la app en segundo plano, `tsx` y Vite siguieron escuchando

- Fecha: 2026-12-09
- Detectado en: `add-installation-and-login`, `add-password-change`, `add-expense-registration` y `add-my-expenses-list` (S-01 y S-02)
- Registra: Facundo Santillo Alarcon

## Síntoma

En los cuatro changes, el agente arrancó la app con su herramienta de tareas en segundo plano (`npm run dev`, `npm start` o `npm run e2e:db -- run dev`) y la paró con esa misma herramienta. En Windows, los puertos 3000 y 5173 seguían escuchando. Eran el `main.ts` de `tsx` y el Vite de la prueba. Por ejemplo, en `add-my-expenses-list` fueron los PID 21252 y 11964. El agente los encontró con `Get-CimInstance Win32_Process` y los paró por PID. En `add-installation-and-login`, un `Stop-Process` con un filtro amplio lo denegó el clasificador de permisos.

## Causa raíz

En Windows, parar el proceso padre no para a sus hijos. `npm run dev` lanza npm, que lanza `scripts/dev.mjs`, que lanza un npm por servicio, y cada uno lanza `tsx` o Vite. Con Ctrl+C en una terminal se paran todos, porque comparten la consola. Con la herramienta de tareas, no. Cada vez, el agente descubría el problema por el `netstat` del final y lo resolvía a mano. Ninguna regla decía cómo parar lo que arrancó.

## Corrección

En cada change, el agente paró los procesos por PID y comprobó que los puertos quedaban libres.

## Prevención

`AGENTS.md`, sección *Commands*: un servidor arrancado en segundo plano se para con todo su árbol de procesos. Se buscan por puerto (3000, 5173) y por línea de comandos, se para cada PID con su árbol (`taskkill /PID <pid> /T /F`) y se comprueba que los puertos quedan libres.

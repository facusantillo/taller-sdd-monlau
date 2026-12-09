# FAIL-0012: El agente probó el SDD gate en local con el archivado solo en el índice

- Fecha: 2026-12-09
- Detectado en: `add-installation-and-login` (S-01) y `add-my-expenses-list` (S-02)
- Registra: Facundo Santillo Alarcon

## Síntoma

Las dos veces, el agente ejecutó `node scripts/sdd_gate.mjs main` con el change archivado en el índice (`git add`) pero sin commit, y el gate falló. En `add-my-expenses-list`: *"SDD gate FAILED: ✗ Changes production code (src/backend/api/app.ts and 34 more) without archiving an OpenSpec change."* Después del commit de archivado (`d361f5b`), el gate pasó.

## Causa raíz

El gate compara commits (`git diff … ${base}...HEAD`, `scripts/sdd_gate.mjs`), no el índice. La bitácora lo había apuntado después de la primera vez, pero `AGENTS.md` no listaba el comando ni decía cómo usarlo. El agente lo descubrió de nuevo leyendo el código del gate.

## Corrección

El agente hizo el commit de archivado y repitió el gate, que pasó.

## Prevención

`AGENTS.md`, sección *Commands*: `node scripts/sdd_gate.mjs main` es el gate de la PR en local. Compara commits, no el índice, así que se ejecuta después del commit de archivado.

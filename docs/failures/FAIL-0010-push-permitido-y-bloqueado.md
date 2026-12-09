# FAIL-0010: `AGENTS.md` permitía el push si se pedía, y el hook no lo permite nunca

- Fecha: 2026-12-09
- Detectado en: `add-my-expenses-list` (S-02), al abrir la PR #39
- Registra: Facundo Santillo Alarcon

## Síntoma

La persona escribió «Crea el PR en gh». El agente lo leyó como una orden de push, apoyándose en `AGENTS.md` («No `git push` or destructive git operations unless asked.») y en su memoria. Juntó en un solo comando de Bash el push, la escritura del cuerpo de la PR con un heredoc y `gh pr create`. `scripts/hooks/guard-bash.mjs` bloqueó el comando entero: *"Blocked by repository hook: agents never push. The person reviews the commits and pushes."* Con él cayó también el heredoc. La persona hizo el push y el agente abrió la PR después.

## Causa raíz

Dos capas del mismo harness decían cosas distintas. El hook no deja hacer push nunca, y `AGENTS.md` lo permitía «si se pide». Ganó la más estricta, que es la correcta, pero el agente siguió al pie de la letra la instrucción escrita. Además, la memoria del agente decía «cada push requiere orden explícita», que era una regla pensada para otra sesión, fuera del repositorio.

## Corrección

La persona hizo el push de `feat/add-my-expenses-list` y el agente abrió la PR #39.

## Prevención

- `AGENTS.md`, *Rules you never break*: el agente nunca hace push, ni aunque se lo pidan. Hace el commit y pide a la persona que haga el push. Ahora dice lo mismo que el hook.
- La memoria del agente para las sesiones dentro del repositorio dice lo mismo.

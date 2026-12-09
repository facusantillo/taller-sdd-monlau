# FAIL-0003: El escáner de secretos saltó al hacer el commit, con el change ya validado

- Fecha: 2026-12-09
- Detectado en: `add-installation-and-login` y `add-password-change` (S-01), en el primer `git commit`
- Registra: Facundo Santillo Alarcon

## Síntoma

- En `add-installation-and-login`, el hook `secrets` de lefthook bloqueó el commit: *"leaks found: 17"*. Eran contraseñas de prueba inventadas en 9 ficheros de test, con la regla `generic-api-key`. La suite estaba en verde y `VALIDATION.md` ya estaba redactado.
- En `add-password-change` volvió a pasar, con el registro ya firmado: *"leaks found: 1"*, en `openspec/changes/add-password-change/specs/accounts/spec.md:12`. Un paso WHEN escribía el cuerpo de la petición como JSON con las contraseñas de ejemplo.

Las dos veces hubo que cambiar código o specs después de validar, y declararlo en `VALIDATION.md` §1 y §4. La segunda vez, la persona había firmado sin ver ese cambio.

## Causa raíz

gitleaks solo corría en el `pre-commit`, y el commit es lo último del ciclo. La tarea de suite completa (tests, typecheck, `npm run check`) no lo incluía, así que el único check que mira el diff entero con criterio de secretos llegaba tarde.

## Corrección

- `add-installation-and-login`: las contraseñas de prueba pasaron a `src/backend/test/support/passwords.ts` y `src/frontend/test/passwords.ts`, cada línea con su `// gitleaks:allow`.
- `add-password-change`: el paso de la spec se reescribió sin JSON.

## Prevención

- `openspec/config.yaml`, `rules.tasks`: la tarea de suite completa prepara el commit (`git add -A`) y ejecuta `npx --no-install lefthook run pre-commit`, que corre gitleaks y los demás hooks sobre lo que se va a commitear, antes de redactar `VALIDATION.md`.
- `docs/templates/VALIDATION.md` §6 tiene una fila «Hooks de commit» para esa ejecución.

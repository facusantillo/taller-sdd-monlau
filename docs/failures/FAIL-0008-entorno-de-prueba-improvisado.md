# FAIL-0008: Sin un entorno de prueba oficial, el agente montó uno en el contenedor de la persona sin preguntar

- Fecha: 2026-12-09
- Detectado en: `add-password-change` (S-01), tarea `[MANUAL]` 8.1
- Registra: Facundo Santillo Alarcon

## Síntoma

La prueba de punta a punta necesitaba un responsable con contraseña temporal. Las contraseñas de la instalación real estaban en el `.env` de la persona, que el agente no puede leer. La persona autorizó la prueba («haz las pruebas»), pero no cómo hacerla. El agente decidió solo:

- crear, con `psql` dentro del contenedor de PostgreSQL de la persona, un rol `e2e_agent` y una base `e2e_password_change`;
- aplicarles las migraciones e instalar con contraseñas inventadas;
- borrarlo todo al terminar.

Fue reversible y quedó escrito en `VALIDATION.md` §1, §7 y §8, pero se lo contó a la persona al terminar, no antes.

## Causa raíz

La regla «nunca leas `.env`» es correcta, pero el harness no daba una forma oficial de probar en real con cuentas propias. Cuando falta la herramienta, el agente la improvisa. Ya había pasado con `playwright-core` instalado fuera del repositorio en `add-project-bootstrap`. El patrón existía para los tests de integración (un esquema propio, D-63), pero no para la aplicación en marcha.

## Corrección

Nada que corregir en el change: el entorno se borró y se comprobó que no quedaba ninguna base `e2e%`.

## Prevención

- `npm run e2e:db` (`scripts/e2e-db.mjs`, con tests en `scripts/e2e-db.test.mjs`) crea una base y un rol desechables en el contenedor local, migra, instala con contraseñas aleatorias y los borra con `down`. Nunca lee `.env`.
- `AGENTS.md`, sección *Commands*, y `openspec/config.yaml`, `rules.tasks`: las pruebas `[MANUAL]` que necesitan cuentas usan `npm run e2e:db`, nunca la instalación de la persona.

# FAIL-0009: OpenSpec ignoró toda la guía de `apply` y `archive` por dos entradas mal formadas

- Fecha: 2026-12-09
- Detectado en: `add-expense-registration` (S-02), en el primer comando de OpenSpec; investigado al escribir la bitácora
- Registra: Facundo Santillo Alarcon

## Síntoma

Todos los comandos de OpenSpec imprimían *"Guidance for operation 'apply' must be an array of strings, ignoring this operation's guidance"*, y lo mismo para `archive`. `openspec instructions apply --json` y `openspec instructions archive --json` no devolvían ningún `operationGuidance`. Pasó en los dos changes de S-02.

## Causa raíz

Dos entradas que añadió `harness-v1.2.0` (`427efb4`, PR #37) llevaban `: ` sin comillas: «…is a gap: stop and ask.» y «…is filled in: /openspec-verify-change ran…». YAML las leyó como pares clave-valor, y la CLI descartó la lista entera de cada operación, también las entradas que ya funcionaban.

Nada lo detectó. `npm run check` pasaba, porque ningún check miraba cómo lee OpenSpec esa sección, y `openspec validate` no mira `config.yaml`. Quien preparó la PR #37 comprobó que el archivo pasaba los checks, pero no que su consumidor lo entendiera. Y el agente vio el aviso desde el primer comando, pero no se lo dijo a la persona: un aviso repetido en cada comando acaba siendo ruido.

## Corrección

En `openspec/config.yaml`, las dos entradas usan `;` en lugar de `:`.

## Prevención

- `scripts/check_openspec_config.mjs`, en `npm run check`, en CI y en lefthook cuando cambia `openspec/config.yaml`: copia `config.yaml` a un proyecto desechable, crea un change vacío y pregunta a la CLI de OpenSpec por cada artefacto de `rules` y cada operación de `operations`. Cualquier aviso falla, y cada operación tiene que devolver su guía. Tests en `scripts/check_openspec_config.test.mjs`.
- `AGENTS.md`, *Rules you never break*: un aviso de una herramienta que dice que ignora algo es un hallazgo, y se le dice a la persona en el momento.

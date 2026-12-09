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
3. Si la prevención necesita código del producto, se hace en un change de OpenSpec. Si es del harness (una regla, una plantilla, un hook, un comando), entra en la PR que evoluciona el harness al cerrar el slice ([ADR-0001](../decisions/ADR-0001-versionado-harness-por-slice.md)).

## Índice

| Fallo | Qué pasó | Prevención |
|---|---|---|
| [FAIL-0001](FAIL-0001-openspec-global.md) | El agente llamó al OpenSpec global, de otra versión. | `npx --no-install openspec` en `AGENTS.md`; aviso del hook `session-context.mjs` |
| [FAIL-0002](FAIL-0002-contrato-sin-preguntar.md) | El contrato de `02-solution.md` cambió sin preguntarlo. | «Documentos de la iniciativa» en la propuesta (`rules.proposal`) |
| [FAIL-0003](FAIL-0003-gitleaks-tras-validar.md) | gitleaks saltó al hacer el commit, con todo validado. | Hooks de commit en la tarea de suite completa (`rules.tasks`) |
| [FAIL-0004](FAIL-0004-verify-sin-ejecutar.md) | Un change se archivó sin pasar por el verify. | Tarea de verify y sección «Verify» en `VALIDATION.md` |
| [FAIL-0005](FAIL-0005-manual-orden-estados.md) | Una prueba manual perdió el estado «antes». | Orden de las comprobaciones en las tareas `[MANUAL]` (`rules.tasks`) |
| [FAIL-0006](FAIL-0006-credencial-vista-en-navegador.md) | El agente intentó usar una contraseña vista en el navegador. | Regla del navegador en `AGENTS.md`; `npm run e2e:db` |
| [FAIL-0007](FAIL-0007-job-ci-no-exigido.md) | Un job del CI no estaba entre los checks exigidos. | Ruleset corregido; nota en `ci.yml` y `AGENTS.md` |
| [FAIL-0008](FAIL-0008-entorno-de-prueba-improvisado.md) | El agente improvisó un entorno de prueba sin preguntar. | `npm run e2e:db` (`scripts/e2e-db.mjs`) |
| [FAIL-0009](FAIL-0009-guia-de-openspec-ignorada.md) | OpenSpec ignoró toda la guía de `apply` y `archive` por dos entradas mal formadas. | `scripts/check_openspec_config.mjs`; los avisos que ignoran algo son hallazgos |
| [FAIL-0010](FAIL-0010-push-permitido-y-bloqueado.md) | `AGENTS.md` permitía el push si se pedía; el hook no. | `AGENTS.md` dice lo mismo que el hook: el agente nunca hace push |
| [FAIL-0011](FAIL-0011-procesos-huerfanos.md) | Al parar la app en segundo plano, `tsx` y Vite siguieron escuchando. | Parar el árbol de procesos y comprobar los puertos (`AGENTS.md`) |
| [FAIL-0012](FAIL-0012-gate-local-con-el-indice.md) | El SDD gate en local se probó con el archivado solo en el índice. | El comando del gate y cuándo se ejecuta, en `AGENTS.md` |
| [FAIL-0013](FAIL-0013-capturas-fuera-de-carpeta.md) | Las capturas del navegador fallaron fuera de su carpeta. | `.playwright-mcp/` como única carpeta, en `AGENTS.md` |
| [FAIL-0014](FAIL-0014-extension-como-decision.md) | Una respuesta de la persona se extendió a otro campo, con la etiqueta de su decisión. | «Decidido por la persona» solo si la pregunta nombró ese punto (`rules.proposal`) |
| [FAIL-0015](FAIL-0015-tarea-que-no-se-cumple-en-su-orden.md) | Tareas cuya comprobación solo se cumplía con una tarea posterior. | Cada comprobación pasa al terminar su tarea, en orden (`rules.tasks`) |
| [FAIL-0016](FAIL-0016-parar-servidores-era-un-procedimiento.md) | La prevención de FAIL-0011 era un procedimiento manual. | `npm run stop` (`scripts/stop-dev.mjs`) |
| [FAIL-0017](FAIL-0017-npx-descarga-herramientas.md) | El agente llamó con `npx` a un formateador que el repositorio no tiene. | `guard-bash` bloquea `npx` sin `--no-install` |
| [FAIL-0018](FAIL-0018-test-sin-mirar-los-vecinos.md) | Tests con *matchers* que el repositorio no instala, y un test roto por las comillas de la shell. | Abrir un test vecino antes de escribir uno; archivos solo con la herramienta de edición (guía de `apply`) |
| [FAIL-0019](FAIL-0019-corte-y-escenario-provisional.md) | Un change sin camino en la interfaz y un escenario provisional que no se podía retirar. | Orden de changes en `/create-slices`; lo provisional, en un requisito propio (`rules.specs`) |

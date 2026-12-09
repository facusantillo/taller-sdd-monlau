# Validación: `<change-name>`

> Copia esta plantilla en `openspec/changes/<change-name>/VALIDATION.md` al terminar `/openspec-verify-change`.
> Es un **registro descriptivo** de lo que se ejecutó para validar el change. El agente redacta las secciones 1 a 9 **solo con lo que de verdad ejecutó**; nunca da por bueno algo que no corrió. La sección 10 la rellena una persona, y el agente nunca la toca (un hook lo impide).

## 1. Qué se ejecutó

- **Commit validado:** `<sha>` en `<rama>`. Desde entonces solo han cambiado `tasks.md` y este archivo.
- **Entorno:** dónde se probó (equipo local con la base de datos en Docker, entorno desplegado…), con qué datos y con qué identidad. Los secretos se leyeron de variables de entorno y no se imprimieron.
- **Ejecutado por:** <agente o persona>, el AAAA-MM-DD de HH:MM a HH:MM. **Pendiente de firma.**

## 2. Criterios de aceptación recorridos

Una fila por escenario de cada spec del change. El resultado se marca con honestidad:

- **Pasa**: comprobado con un test **y** observado en el entorno real.
- **Pasa (solo tests)**: cubierto por tests, no observado en el entorno. Explica por qué.
- **Pasa (desviación)**: comprobado por un camino distinto del previsto. Explica cuál y por qué es equivalente.
- **No ejecutado**: no se pudo comprobar. Solo si se decidió con la persona; explica el motivo y qué evidencia lo sustituye.

### `<capability>`

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| ... | ... | Pasa | `nombre_del_test`; en local: petición, respuesta y estado resultante |

## 3. Gate del slice

Las comprobaciones de `03-slices.md` para este slice y del gate común de `02-solution.md`.

| Id | Comprobación | Resultado | Evidencia |
|---|---|---|---|
| S-XX-G1 | ... | ... | ... |

## 4. Hallazgos

- **Corregido durante el apply:** qué falló, por qué y cómo se arregló (decisión D-XX o test que lo cubre).
- **Corregido durante la validación:** ídem, indicando si se decidió con la persona.
- **Decisiones del apply que la spec no fija:** cada decisión pequeña que tomó el agente sin que la spec ni el design la fijaran (un texto, una comprobación defensiva), con el test que la cubre. Lo que cambia el contrato o un comportamiento de las specs no va aquí: se pregunta antes.
- **Observaciones previas, no introducidas por este change:** candidatas a un change futuro.
- Si un fallo no era obvio, enlaza su nota en `docs/failures/`. Si no hay nada: "Ningún defecto encontrado".

## 5. Pruebas exploratorias

Preguntas que nadie escribió como escenario y que conviene responder.

| Pregunta | Resultado |
|---|---|
| ¿Qué pasa si…? | ... |

## 6. Suite completa

| Ejecución | Resultado |
|---|---|
| Línea base (antes del change) | N tests en verde |
| Build | Sin errores ni avisos nuevos |
| Tests (después del change) | N tests, 0 fallos |
| Harness | `npm run check` en verde; `openspec validate <change-name> --strict` válido |
| Hooks de commit | `git add -A` y `npx --no-install lefthook run pre-commit` en verde (gitleaks: «no leaks found»), antes de validar |
| TDD | Qué falló primero en cada slice (error de compilación, aserción en rojo…) y qué tests, si alguno, nacieron en verde y por qué |

## 7. Verify

Resultado de `/openspec-verify-change` sobre el estado final del change. El archivado no se hace sin esta sección.

- **Ejecutado:** AAAA-MM-DD, sobre el commit `<sha>` o el árbol de trabajo validado.
- **Resultado:** N críticos, N avisos, N sugerencias. La firma pendiente cuenta como crítico esperado.

| Hallazgo | Tipo | Qué se hizo |
|---|---|---|
| ... | Crítico, aviso o sugerencia | Corregido (cómo) o se archiva así: decisión de la persona y motivo |

## 8. Limitaciones conocidas

Lo que queda verificado solo por tests, o sin verificar, y por qué. **No esconder aquí un fallo.** Si no hay nada: "Ninguna".

## 9. Estado en que queda el entorno

Datos de prueba creados, procesos a medio camino o cualquier cosa que la siguiente persona deba saber. Si no aplica: "Nada que señalar".

## 10. Firma

Solo una persona rellena esta sección. Al firmar, responde de la evidencia de este registro.

- Firmado por: <!-- nombre de la persona responsable del change -->
- Fecha: <!-- AAAA-MM-DD -->
- [ ] Confirmo que he revisado la evidencia y que el comportamiento es correcto.

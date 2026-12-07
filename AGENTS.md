# AGENTS.md

Instrucciones para cualquier agente de IA que trabaje en este repositorio. Es la **única fuente de instrucciones**; los demás archivos de instrucciones solo apuntan aquí. Mantenlo corto: se carga en cada petición.

## Qué es este repo

Expense Tracker, una app para gestionar gastos menores de equipo, construida con Spec-Driven Development. El contexto del proyecto, el stack y las reglas de arquitectura están en `openspec/config.yaml`. No los repitas aquí.

## Cómo se trabaja

1. **Antes de escribir código hay tres niveles de refinamiento**, por iniciativa, en `docs/initiatives/<iniciativa>/`:
   - `00-brief.md`: el problema (entrada de la entrevista).
   - `01-prd.md` (`/create-prd`): el problema y sus decisiones D-XX.
   - `02-solution.md` (`/create-solution`): la solución con trazabilidad D-XX ↔ RF-XX.
   - `03-slices.md` (`/create-slices`): los vertical slices; cada uno es un issue.
2. **Cada slice se completa con uno o más changes de OpenSpec:** explore → propose → apply → verify → `VALIDATION.md` firmado → archive → PR.
3. **Test-first:** RED → GREEN → REFACTOR, en slices verticales.

## Reglas que no se rompen

- No hay código de producción sin un change activo de OpenSpec.
- **Nunca firmes `VALIDATION.md` ni marques la tarea `[MANUAL]` de validación.** Esa firma es de una persona.
- No modifiques changes archivados (`openspec/changes/archive/`). Una corrección es un change nuevo.
- Si la spec o el diseño tienen un hueco o una contradicción, para y pregunta. No lo resuelvas por tu cuenta.
- Nunca debilites un test, un check o el gate para que pase.
- Ningún secreto en el repo. No leas ni escribas `.env`.
- No añadas dependencias sin justificarlas en el `design.md` del change.
- No hagas `git push` ni operaciones destructivas de git sin que te lo pidan.

## Comandos

Todavía no hay código. Esta sección se completa en el slice de bootstrap; no inventes comandos que aún no existen.

- Estado de los changes: `openspec list`, `openspec status --change <name>`, `openspec show <name>`.
- Validar artefactos: `openspec validate --all`.

## Dónde mirar

| Para | Mira |
|---|---|
| Contexto, stack, reglas por artefacto | `openspec/config.yaml` |
| Decisiones de arquitectura | `docs/decisions/` |
| Fallos ya vistos y cómo se previenen | `docs/failures/` |
| Specs vigentes del sistema | `openspec/specs/` |

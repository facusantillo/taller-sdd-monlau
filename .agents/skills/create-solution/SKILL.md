---
name: create-solution
description: Write or update an initiative's solution document (level 2 of refinement) at docs/initiatives/<initiative>/02-solution.md, from its approved 01-prd.md. Use when asked to "create the solution", "crear la solución", "/create-solution", or to turn PRD decisions into functional requirements. It lands the solution and traces every RF-XX back to the PRD's R-XX and D-XX.
---

# /create-solution: from decisions to a traceable solution

The solution document is **level 2** of refinement. The PRD said *what problem* and *what we decided*. This document says **how the solution looks** at a level a team can plan from: functional requirements, the shape of the system, the contracts between parts, and the rules and gate every change must pass. It does **not** cut the work into deliverables; that is level 3 (`/create-slices`).

## Inputs

1. `docs/initiatives/<initiative>/01-prd.md`. **If it does not exist, or its status is not `Aprobado`, stop** and tell the person: level 2 starts from an approved level 1.
2. `openspec/config.yaml` (stack, architecture rules, vocabulary) and `openspec/specs/` (what the system already does).
3. If `02-solution.md` already exists, update it. Do not rewrite it from scratch.

## How to work

1. **Turn every PRD requirement (R-XX) into one or more functional requirements (RF-XX).** An RF is concrete and verifiable: what the system does, for whom, and the visible result. Every RF cites the R-XX and D-XX it comes from. Every R-XX must be covered by at least one RF.
2. **Take the solution decisions the PRD left open** (shape of the data, API surface, how a rule is enforced). Record each one as a D-XX that **continues the PRD numbering** (if the PRD ends at D-08, the first one here is D-09), with rationale, rejected alternatives and risks. Ask the person when a decision has real trade-offs; never pick silently.
3. **Respect the stack and architecture rules in `openspec/config.yaml`.** If the solution needs to break one, do not do it: raise it as a question and propose an ADR in `docs/decisions/`.
4. **Write the document with the structure below**, with at least one Mermaid diagram of the solution (components, sequence or states).
5. **If you find a gap or a contradiction in the PRD, stop and ask.** The fix goes into the PRD first, through the person, never patched here.
6. **Never mark the document as `Aprobado`.** Approving it is the person's gate.

## Language

Write the document in **Spanish (Spain, neutral)**, with technical terms, commands, paths, endpoints and code identifiers in English. Keep the Spanish template headings below.

## Structure of `02-solution.md`

```markdown
# Solución: <título de la iniciativa>

| Campo | Valor |
|---|---|
| Estado | Borrador / En revisión / Aprobado (solo lo cambia la persona) |
| Fecha | AAAA-MM-DD (actualizado AAAA-MM-DD) |
| PRD | [01-prd.md](01-prd.md) |

## 1. Resumen de la solución
Qué se construye, en un párrafo, y un diagrama Mermaid de la solución.

## 2. Requisitos funcionales
| Id | Requisito funcional | Origen (R / D) | Área |
|---|---|---|---|
| RF-01 | ... | R-01, D-02 | API / UI / Datos |

## 3. Modelo de datos
Entidades, campos relevantes, estados y reglas que el sistema hace cumplir. Diagrama si ayuda (`erDiagram` o `stateDiagram-v2`).

## 4. Contratos
Superficie de la API (`/api/v1/...`): método, ruta, qué hace, respuestas de error relevantes y el RF que cubre. Formatos de intercambio si los hay (por ejemplo, el de una exportación).

## 5. Decisiones de solución
| Id | Decisión | Motivo | Alternativas descartadas | Riesgos |
|---|---|---|---|---|
| D-09 | ... | ... | ... | ... |

## 6. Reglas para cada change
Lo que todo change de esta iniciativa cumple, además de `openspec/config.yaml` (por ejemplo: un change por concern, cómo se nombra, qué se actualiza al archivar).

## 7. Gate común de validación
Comprobaciones que cierran cualquier slice de esta iniciativa, cada una con la evidencia que la demuestra.
| Id | Comprobación | Evidencia |
|---|---|---|
| G-01 | ... | ... |

## 8. Matriz de trazabilidad
| R-XX | RF que lo cubren | Decisiones |
|---|---|---|
| R-01 | RF-01, RF-02 | D-01, D-09 |

## 9. Riesgos y preguntas abiertas
Riesgos nuevos de la solución (RK-XX, continuando la numeración del PRD) y preguntas abiertas (Q-XX). Cuando no quede ninguna: "Ninguna".
```

## Rules

- **Identifiers are stable and shared across the initiative.** D-XX, RK-XX and Q-XX continue the PRD numbering; RF-XX and G-XX start at 01. None is ever reused or renumbered.
- **A decision that changes is never deleted.** Mark it "Sustituida por D-YY" and add the new one.
- **No implementation detail below the contract.** Endpoints, fields and states yes; file names, classes and functions no. Those belong in each change's `design.md`.
- **No delivery plan.** Ordering and cutting the work into slices is `/create-slices`.

## Before finishing, check

- [ ] Every R-XX of the PRD is covered by at least one RF-XX (matrix in section 8).
- [ ] Every RF-XX cites its origin (R-XX and/or D-XX).
- [ ] Every new decision has a rationale, at least one rejected alternative and its risks.
- [ ] Nothing contradicts `openspec/config.yaml`; anything that would is raised as a question or an ADR proposal.
- [ ] There is at least one Mermaid diagram.
- [ ] Every gate check names its evidence.
- [ ] The status matches reality: with open questions it cannot be `Aprobado`.

When done, summarise for the person (in Spanish) the RFs, the new decisions and the open questions, and remind them that the next step, once they approve the solution, is `/create-slices`.

---
name: create-prd
description: Write or update an initiative's PRD (level 1 of refinement) at docs/initiatives/<initiative>/01-prd.md, from its 00-brief.md and the person's answers. Use when asked to "create the PRD", "crear el PRD", "/create-prd", or to turn a brief into decisions. The document is about the problem and its D-XX decisions, not technical design.
---

# /create-prd: from the problem to decisions

The PRD is **level 1** of refinement. It answers **which problem we are solving and what we have decided about it**. It does not describe screens, endpoints, tables or classes: that belongs to level 2 (`/create-solution`).

## Inputs

1. `docs/initiatives/<initiative>/00-brief.md`. **If it does not exist, stop** and ask the person to write it or to describe the problem.
2. The person's answers: from an earlier interview (for example with grill-me) or from the questions you ask.
3. If `01-prd.md` already exists, update it. Do not rewrite it from scratch.

If the initiative name is missing, propose a short kebab-case name and confirm it.

## How to work

1. **Read the brief and list the decisions still missing** to scope the problem: who uses the system, which data is essential, what stays out of the first version, which business rules apply.
2. **Ask, never invent.** Ask one question at a time or in small batches, each with your recommendation. Whatever the person cannot answer yet goes to "Preguntas abiertas"; never fill it with a silent assumption.
3. **Every relevant answer becomes a D-XX decision**, with its rationale and the alternatives rejected. A decision with no rejected alternative is usually a requirement in disguise: review it.
4. **Write the document with the structure below.** Use Mermaid diagrams for the current situation and for any flow or lifecycle that helps understand the problem.
5. **Propose the changes to `openspec/config.yaml`.** The PRD glossary feeds `DOMAIN VOCABULARY` and the non-goals feed `OUT OF SCOPE`. Show the diff and wait for the person's OK before applying it.
6. **Never mark the PRD as `Aprobado`.** Leave it as `Borrador` or `En revisión`. Approving it is the person's gate, and a PRD can only be approved with no open questions.

## Language

Write the PRD in **Spanish (Spain, neutral)**, with technical terms, commands and paths in English. The template headings below are in Spanish on purpose: keep them.

## Structure of `01-prd.md`

```markdown
# PRD: <título de la iniciativa>

| Campo | Valor |
|---|---|
| Estado | Borrador / En revisión / Aprobado (solo lo cambia la persona) |
| Fecha | AAAA-MM-DD (actualizado AAAA-MM-DD) |
| Brief | [00-brief.md](00-brief.md) |
| Ejes cerrados | <ejes de decisión ya resueltos> |
| Ejes abiertos | <ejes con preguntas pendientes, o "Ninguno"> |

## 1. Resumen
Tres a cinco frases: el problema, a quién afecta y qué se propone en términos de resultado, no de tecnología.

## 2. Contexto y problema
### 2.1 Situación actual
Cómo se hace hoy, con un diagrama Mermaid (secuencia o flujo).
### 2.2 Problemas
Lista concreta: qué falla, a quién y con qué consecuencia.

## 3. Objetivo y no-objetivos
**Objetivo.** Una frase medible.
**No-objetivos.** Lo que esta iniciativa NO hace, cada uno con el motivo o la decisión que lo respalda.

## 4. Usuarios
Perfiles, qué necesita cada uno y si pueden coincidir en una misma persona.

## 5. Evidencia y supuestos
Lo que sabemos y de dónde sale. Lo no verificado se marca como **[SUPUESTO]**.

## 6. Decisiones
Agrupadas por eje (por ejemplo: A. Alcance, B. Datos, C. Reglas de negocio, D. Usuarios y permisos).

| Id | Decisión | Motivo | Alternativas descartadas |
|---|---|---|---|
| D-01 | ... | ... | ... |

## 7. Requisitos de alto nivel
Lo que el sistema debe permitir, sin diseño. Cada requisito cita las decisiones en las que se apoya.

| Id | Requisito | Decisiones |
|---|---|---|
| R-01 | ... | D-01, D-03 |

## 8. Riesgos
| Id | Riesgo | Mitigación |
|---|---|---|
| RK-01 | ... | ... |

## 9. Preguntas abiertas
| Id | Pregunta | Bloquea |
|---|---|---|
| Q-01 | ... | R-02 |
Cuando no quede ninguna: "Ninguna".

## Anexo A. Glosario
Términos del dominio y su significado en esta iniciativa. Es la fuente del vocabulario de `openspec/config.yaml`.
```

## Rules

- **Identifiers are stable.** A D-XX, R-XX, RK-XX or Q-XX is never reused or renumbered.
- **A decision that changes is never deleted.** Mark it "Sustituida por D-YY" and add the new one, so the history stays.
- **A resolved question** is marked "Resuelta por D-XX" and kept.
- **No technology unless it is a decision about the problem.** "Export in a format Excel can open" belongs in the PRD. "Use library X" belongs in the design.

## Before finishing, check

- [ ] Every non-goal has a reason.
- [ ] Every decision has at least one rejected alternative.
- [ ] Every requirement cites at least one decision.
- [ ] No assumption is left unmarked.
- [ ] There is at least one Mermaid diagram.
- [ ] The status matches reality: with open questions it cannot be `Aprobado`.
- [ ] You have proposed, without applying it, the diff for `openspec/config.yaml`.

When done, summarise for the person (in Spanish) the decisions taken and the open questions, and remind them that the next step, once they approve the PRD, is `/create-solution`.

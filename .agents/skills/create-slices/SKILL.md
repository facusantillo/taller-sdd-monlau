---
name: create-slices
description: Cut an initiative's approved solution into vertical slices (level 3 of refinement) at docs/initiatives/<initiative>/03-slices.md and, once the person approves, create one GitHub issue per slice, with one sub-issue per expected change, through the GitHub MCP server. Use when asked to "create the slices", "crear los slices", "create the backlog", "/create-slices", or to load the backlog into the board.
---

# /create-slices: from the solution to deliverable slices

The slices document is **level 3** of refinement. Each slice is the **smallest unit of value that can be delivered**: a ticket on the board. An SDD Engineer delivers it through one or more OpenSpec changes.

## What a vertical slice is

- **It delivers something a user can see or use**, end to end: the data, the API and the UI it needs, all together.
- **It can be verified on its own**, with its own gate.
- **It is small enough to review in one sitting.** If it is not, split it.
- **It is never a horizontal layer.** "Create the layers", "set up the database" or "build the UI skeleton" are not slices. Technical foundations ride along with the **first slice that needs them**: slice 1 is usually a *walking skeleton*, the thinnest end-to-end flow, including the bootstrap of the project.

## Inputs

1. `docs/initiatives/<initiative>/02-solution.md`. **If it does not exist, or its status is not `Aprobado`, stop**: level 3 starts from an approved level 2.
2. `01-prd.md` (for priorities and non-goals) and `openspec/config.yaml`.
3. If `03-slices.md` already exists, update it. Never renumber existing slices.

## How to work

1. **Group the RF-XX into slices** following the definition above. Every RF goes to at least one slice; if an RF is split across slices, say which part goes where.
2. **Order the slices** by dependency first, then by value and risk: what unblocks the rest, what proves the riskiest decision early, what the user needs first. Write the reason for the order.
3. **For each slice**, name the OpenSpec changes you expect (kebab-case, one per concern). It is an estimate: the SDD Engineer may open more.
   - Order the changes of a slice so that each one can be walked end to end in the interface on its own. When that is not possible (the way in to a screen arrives with a later change), say in the slice section which gate checks each change closes, so the first change does not discover it halfway.
4. **Add slice-specific gate checks** on top of the common gate (G-XX) of `02-solution.md`.
5. **Write the document with the structure below** and a Mermaid map of the slices.
6. **Never mark the document as `Aprobado`.** The person approves it.
7. **Only after the person approves it, load the board** (see "Creating the issues").

## Creating the issues

- Ask for explicit confirmation before creating anything: list the issues and sub-issues you will create (title and labels) and wait for a yes.
- Use the GitHub MCP server: `.mcp.json` configures it for Claude Code and `.vscode/mcp.json` for GitHub Copilot; OpenCode has none. **If it is not available, or the repository has no GitHub remote, do not improvise** (no `gh`, no API calls with tokens): print the issue bodies ready to paste and stop.
- One issue per slice. Title: `S-XX: <título del slice>`. Body: the slice section of `03-slices.md` plus a link to the document. Labels: `slice` and the initiative name.
- One sub-issue per expected change, attached to its slice's issue. Title: `S-XX · <change-name>`. Body: one or two sentences on what the change delivers within the slice, a link to the slice's issue, and a note that it is completed with the summary of `proposal.md` once the proposal is approved. Labels: `change` and the initiative name.
- If the slices are already on the board but some expected changes have no sub-issue, create only the missing sub-issues.
- Write each issue and sub-issue number back into `03-slices.md` (progress table and slice section), so the document and the board point at each other.
- Never close, edit or delete slice issues. Change sub-issues are the exception, always with the person's OK: when a change is split, edit the original sub-issue and add a new one under the same slice; when two changes are merged, close the leftover sub-issue as *not planned*. Update `03-slices.md` to match.

## Language

Write the document and the issues in **Spanish (Spain, neutral)**, with technical terms, commands, paths and change names in English. Keep the Spanish template headings below.

## Structure of `03-slices.md`

```markdown
# Slices: <título de la iniciativa>

| Campo | Valor |
|---|---|
| Estado | Borrador / En revisión / Aprobado (solo lo cambia la persona) |
| Fecha | AAAA-MM-DD (actualizado AAAA-MM-DD) |
| Solución | [02-solution.md](02-solution.md) |

## 1. Progreso
| Slice | Issue | Changes | Estado | Archivado |
|---|---|---|---|---|
| S-01 | #— | `change-name` (#—) | Pendiente / En curso / Cerrado | AAAA-MM-DD |

## 2. Mapa de slices
Diagrama Mermaid (`flowchart`) con las dependencias entre slices.

## 3. Orden y motivo
Por qué este orden: dependencias, valor y riesgo.

## 4. Slices

### S-01: <título> (#issue)
| Campo | Valor |
|---|---|
| Valor | Qué puede hacer la persona usuaria al terminar este slice |
| Requisitos | RF-01, RF-02 (y qué parte, si un RF se reparte) |
| Decisiones | D-XX relevantes |
| Depende de | S-XX, o "Ninguno" |
| Changes previstos | `change-name` (#sub-issue), uno por concern, en orden; si uno no se puede recorrer de punta a punta en la interfaz, qué comprobaciones del gate cierra cada uno |

**Gate del slice** (además del gate común de `02-solution.md`):
| Id | Comprobación | Evidencia |
|---|---|---|
| S-01-G1 | ... | ... |

## 5. Fuera de este backlog
RF aplazados o ideas futuras, cada una con el motivo (por ejemplo, un no-objetivo del PRD).
```

## Rules

- **Identifiers are stable.** S-XX are never reused or renumbered; a slice that is dropped is marked "Descartado" with its reason.
- **A slice closes only when its gate passes**, including the signed `VALIDATION.md` of every change in it. The next slice starts from a closed one.
- **No implementation detail.** Files, classes and tasks belong to each change's `design.md` and `tasks.md`.

## Before finishing, check

- [ ] Every RF-XX of `02-solution.md` belongs to at least one slice.
- [ ] No slice is a horizontal layer; slice 1 is a thin end-to-end flow.
- [ ] Every slice states its user value, dependencies and expected changes.
- [ ] In a slice with several changes, each change can be walked end to end, or the slice says which gate checks each one closes.
- [ ] Every slice has at least one specific gate check with its evidence.
- [ ] The order has a written reason and the Mermaid map matches the dependencies.
- [ ] Every expected change has its sub-issue under its slice's issue, and `03-slices.md` names both numbers.
- [ ] No issue or sub-issue was created, edited or closed without the person's explicit OK.

When done, summarise for the person (in Spanish) the slices, their order and why, and remind them that each change starts with `/openspec-propose` (or `/openspec-explore` first, if it has open questions) and that its PR closes its sub-issue.

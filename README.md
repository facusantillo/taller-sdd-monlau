# Taller SDD — Expense Tracker

Repositorio de ejemplo de **Spec-Driven Development (SDD)** con agentes de IA. Lo importante aquí no es la app, sino **cómo se construye** y el **harness** que hace que el desarrollo con IA sea fiable.

> **La tesis.** El vibe coding (pedirle código a la IA y aceptar lo que salga) no sirve para desarrollar software en serio. El AI slop no se evita con más agentes, sino con **estructura**: cada nivel de refinamiento parte del anterior y deja trazabilidad, y un entorno de trabajo hace cumplir las reglas.

## Qué vas a encontrar

| Qué | Dónde |
|---|---|
| Instrucciones para el agente (fuente única) | [`AGENTS.md`](AGENTS.md) |
| Contexto del proyecto y reglas por artefacto | [`openspec/config.yaml`](openspec/config.yaml) |
| Los tres niveles de refinamiento, por iniciativa | [`docs/initiatives/`](docs/initiatives/) |
| Specs vigentes y changes archivados | [`openspec/specs/`](openspec/specs/), [`openspec/changes/archive/`](openspec/changes/archive/) |
| Skills del agente (OpenSpec y propias) | `.agents/skills/` (Copilot, OpenCode), `.claude/skills/` (Claude Code) |

## Del problema al código: tres niveles

Antes de escribir código, cada iniciativa pasa por tres documentos en `docs/initiatives/<iniciativa>/`:

1. **`01-prd.md`: el problema.** Qué se quiere resolver y las **decisiones** tomadas (D-XX), con las alternativas descartadas.
2. **`02-solution.md`: la solución.** La propuesta aterrizada, con trazabilidad entre decisiones y requisitos funcionales (RF-XX).
3. **`03-slices.md`: la entrega.** Vertical slices: la unidad mínima de valor que se puede entregar. Cada slice es un ticket, y se completa con uno o más changes de OpenSpec.

El punto de partida es un brief corto del problema (`00-brief.md`).

## El ciclo de cada change

```
explore → propose → apply (test-first) → verify → VALIDATION.md firmado por una persona → archive → PR
```

El agente trabaja entre los gates; **la persona es dueña de los gates y el agente nunca firma**.

## Cómo recorrer el repo

El historial de git cuenta cómo se construyó: cada pieza del harness llega en su propio commit, con el motivo de por qué existe.

```bash
git log --oneline --reverse
```

## Requisitos

- [OpenSpec](https://github.com/Fission-AI/OpenSpec) 2.x: `npm install -g @fission-ai/openspec`
- VS Code con GitHub Copilot, Claude Code u [OpenCode](https://opencode.ai). Las skills están para las tres herramientas.

Las instrucciones para levantar la app se añadirán cuando exista el primer slice.

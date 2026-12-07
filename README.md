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
| Guardarraíles: hooks de agente, checks, gate SDD | [`scripts/`](scripts/), [`lefthook.yml`](lefthook.yml), [`.github/workflows/ci.yml`](.github/workflows/ci.yml) |
| Plantillas: validación, ADR, fallos | [`docs/templates/`](docs/templates/) |
| Controles de seguridad | [`SECURITY.md`](SECURITY.md) |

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

- Node.js 24 LTS.
- [gitleaks](https://github.com/gitleaks/gitleaks#installing), para el escaneo de secretos del pre-commit.
- VS Code con GitHub Copilot, Claude Code u [OpenCode](https://opencode.ai). Las skills están para las tres herramientas.

OpenSpec, lefthook y codegraph se instalan con el proyecto, con la versión fijada:

```bash
npm ci          # instala dependencias y activa los hooks de git
npm run check   # los mismos checks que el CI
```

### grill-me

La entrevista que convierte el `00-brief.md` en las respuestas de `/create-prd` usa **grill-me**, de [mattpocock/skills](https://github.com/mattpocock/skills). No se copia al repositorio: cada persona la instala en su perfil, junto con `grilling`, a la que delega. El CLI `skills` ya viene fijado con el proyecto, así que no hace falta descargar nada más:

```powershell
$env:DO_NOT_TRACK = "1"   # sin telemetría del CLI (en bash: export DO_NOT_TRACK=1)
npx --no skills add mattpocock/skills --skill grill-me grilling -g
```

Elige tus agentes cuando lo pregunte (GitHub Copilot, Claude Code, OpenCode) y reinicia el editor. Se invoca con `/grill-me`.

### MCP de GitHub

Los slices se convierten en issues a través del MCP de GitHub, limitado a issues y pull requests.

- **GitHub Copilot** (`.vscode/mcp.json`): se conecta por OAuth. VS Code abre el navegador la primera vez; no hay token.
- **Claude Code** (`.mcp.json`): usa un token que se lee de la variable de entorno `GITHUB_MCP_PAT`. Nunca se escribe en un archivo.
  1. Crea un token *fine-grained* en GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens:
     - **Repository access:** solo este repositorio.
     - **Permissions:** Issues y Pull requests en *Read and write*. Metadata queda en *Read-only* automáticamente.
     - **Expiration:** la más corta que te sirva.
  2. Guárdalo como variable de entorno de tu usuario: en Windows, "Editar las variables de entorno de esta cuenta" → Nueva → `GITHUB_MCP_PAT`. No lo pegues en la terminal, para que no quede en el historial.
  3. Reinicia VS Code. Claude Code te pedirá aprobar los servidores de `.mcp.json` la primera vez.

Las instrucciones para levantar la app se añadirán cuando exista el primer slice.

## Cómo adaptarlo a tu proyecto

El tag `harness-v1.0.0` marca el harness completo, antes de la primera línea de producto. Puedes partir de ahí:

```bash
git clone --branch harness-v1.0.0 https://github.com/facusantillo/taller-sdd-monlau.git mi-proyecto
cd mi-proyecto
git switch -c main
git remote remove origin
```

**Lo que es de este proyecto y tienes que cambiar:**

| Archivo | Qué cambiar |
|---|---|
| [`openspec/config.yaml`](openspec/config.yaml) | El bloque `context`: PROJECT, TECH STACK y ARCHITECTURE RULES. DOMAIN VOCABULARY y OUT OF SCOPE se completan cuando apruebes tu PRD. Las reglas por artefacto (`rules`) valen tal cual. |
| [`AGENTS.md`](AGENTS.md) | La sección *What this repo is*: una frase sobre tu producto. |
| [`docs/initiatives/`](docs/initiatives/) | Borra `expense-tracker-mvp/` y escribe el `00-brief.md` de tu primera iniciativa. |
| [`.github/CODEOWNERS`](.github/CODEOWNERS) | Tu usuario de GitHub en lugar de `@facusantillo`. |
| [`scripts/sdd-gate.config.json`](scripts/sdd-gate.config.json) | `productionPaths`: las carpetas que son código de producción en tu estructura. |
| [`package.json`](package.json) | `name` y `description`. |
| Este README | Tu producto y cómo se levanta. |

**Lo que no se toca**, salvo para mejorarlo con un change propio: los hooks de `scripts/hooks/`, los checks, el gate, las plantillas de `docs/templates/` y los skills. Son el método, no el proyecto.

**Lo que se configura en GitHub**, porque no vive en el código: la protección de la rama `main` con los jobs del CI como requeridos, secret scanning con push protection y el reporte privado de vulnerabilidades. La lista completa está en [`SECURITY.md`](SECURITY.md).

Cuando cambies el stack, el slice de bootstrap añade al CI los jobs de build y tests del producto.

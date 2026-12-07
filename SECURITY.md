# Seguridad

## Cómo reportar una vulnerabilidad

No abras un issue público. Usa el reporte privado de GitHub: pestaña **Security** del repositorio → **Report a vulnerability**. Indica qué encontraste, cómo reproducirlo y qué impacto tiene.

Este es un repositorio de formación: se responde en cuanto sea posible, sin compromiso de plazos.

## Qué protege el repositorio y cómo

Las instrucciones a un agente son probabilísticas: `AGENTS.md` *pide*; los controles de esta tabla *impiden*. Cada uno está en el repositorio y se puede leer.

| Riesgo | Control | Dónde |
|---|---|---|
| Un secreto entra en un commit | gitleaks en el pre-commit sobre lo que se commitea | `lefthook.yml`, `.gitleaks.toml` |
| Un agente lee o escribe `.env` | Hook que bloquea la herramienta antes de ejecutarse | `scripts/hooks/guard-files.mjs`, `guard-bash.mjs` |
| Un agente hace push, `reset --hard`, `rm -rf` o salta los checks con `--no-verify` | Hook de comandos de shell | `scripts/hooks/guard-bash.mjs` |
| Un agente firma la validación en lugar de una persona | Hook de archivos + gate en CI | `scripts/hooks/guard-files.mjs`, `scripts/sdd_gate.mjs` |
| Código de producción sin especificar ni validar | Gate SDD en cada PR | `scripts/sdd_gate.mjs` |
| Una dependencia cambia sin que nadie lo decida (paquete retirado y republicado, cuenta comprometida) | Versiones exactas, lockfile con hash, registro público | `.npmrc`, `scripts/check_pinned_deps.mjs` |
| Dependencias con vulnerabilidades conocidas | `npm audit` y dependency review en CI; Dependabot | `.github/workflows/ci.yml`, `.github/dependabot.yml` |
| Una action de CI cambia de contenido bajo el mismo tag | Actions fijadas por SHA de commit | `.github/workflows/ci.yml` |
| El token de CI se usa para algo más que leer | `permissions: contents: read`, sin credenciales persistidas | `.github/workflows/ci.yml` |
| Un agente con más permisos sobre GitHub de los necesarios, o un token guardado en un archivo | Copilot: MCP remoto con OAuth, sin token. Claude Code: token *fine-grained* limitado a este repo, leído de una variable de entorno. En ambos, solo los toolsets de issues y PRs y lockdown | `.vscode/mcp.json`, `.mcp.json` |
| Una herramienta del agente envía datos fuera o se actualiza sola | codegraph fijado por versión, sin telemetría, sin comprobación de actualizaciones y sin descarga de reserva; nunca vía `npx` | `scripts/codegraph.mjs` |
| Alguien relaja un guardarraíl en una PR cualquiera | Revisión obligatoria del responsable sobre el harness | `.github/CODEOWNERS` |

## Lo que depende de la configuración en GitHub

Estos controles no viven en el código; hay que activarlos en el repositorio:

- Protección de la rama `main`: PR obligatoria, jobs de CI requeridos y, cuando haya más personas contribuyendo, revisión de code owners.
- Secret scanning y push protection.
- Reporte privado de vulnerabilidades.
- Dependency graph (necesario para el dependency review; gratuito en repositorios públicos).

## Lo que ningún control sustituye

Los checks verifican la forma, no el criterio. Que `VALIDATION.md` esté firmado no garantiza que la evidencia sea buena: eso es responsabilidad de la persona que firma.

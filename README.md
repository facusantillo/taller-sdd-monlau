# Taller SDD — Expense Tracker

Repositorio de ejemplo de **Spec-Driven Development (SDD)** con agentes de IA. Lo importante aquí no es la app, sino **cómo se construye** y el **harness** que hace que el desarrollo con IA sea fiable.

> **La tesis.** El vibe coding (pedirle código a la IA y aceptar lo que salga) no sirve para desarrollar software en serio. El AI slop no se evita con más agentes, sino con **estructura**: cada nivel de refinamiento parte del anterior y deja trazabilidad, y un entorno de trabajo hace cumplir las reglas.

## Si vienes del taller

| Quiero… | Abre… |
|---|---|
| Preparar mi equipo con ayuda de mi agente (Windows o Mac) | [`INSTALAR_CON_IA.md`](INSTALAR_CON_IA.md) |
| Entender el método y cómo mejorar un harness | [Guía teórica](docs/guide/teoria.md) (también en [PDF](docs/guide/teoria.pdf)) |
| Montar mi propio proyecto paso a paso | [Guía paso a paso](docs/guide/paso-a-paso.md) (también en [PDF](docs/guide/paso-a-paso.pdf)) |
| Ver la aplicación funcionando con datos de ejemplo | [`docs/demo/`](docs/demo/README.md) (`npm run demo`) |
| Leer lo que pasó de verdad mientras se construía | [La bitácora](docs/bitacora/README.md) |
| Repasar las presentaciones | [`decks/`](decks/): Máster en `decks/master/deck-master.pdf`, CFGS en `decks/dam-daw/deck-dam-daw.pdf` (los `.html` se abren en el navegador) |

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
| Fallos registrados y su prevención, decisiones de arquitectura | [`docs/failures/`](docs/failures/), [`docs/decisions/`](docs/decisions/) |
| La guía, la bitácora y los datos de demostración | [`docs/guide/`](docs/guide/), [`docs/bitacora/`](docs/bitacora/README.md), [`docs/demo/`](docs/demo/README.md) |
| Las presentaciones de los talleres | [`decks/`](decks/) |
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

## El harness evoluciona con el producto

Un harness no se instala y ya. Nace lejos de su versión final y mejora con el código, con las necesidades que van surgiendo y con los errores que el agente comete en el proceso. Cada error que se repite se registra en [`docs/failures/`](docs/failures/) con su prevención: una regla, una plantilla, un hook o un comando. Esa prevención entra en el harness.

Por eso los tags van de dos en dos ([ADR-0001](docs/decisions/ADR-0001-versionado-harness-por-slice.md)): cuando se cierra un slice, su tag marca el producto, y la versión del harness que le sigue recoge lo que ese slice enseñó.

| Tag | Qué marca |
|---|---|
| `harness-v1.0.0` | El harness inicial, antes de la primera línea de producto. |
| `harness-v1.1.0` | Un sub-issue y una PR por change, y el explore opcional. Sigue sin producto: es el punto de partida para tu proyecto. |
| `slice-S-01` | El slice S-01 «Instalar y entrar» cerrado: arranque, instalación y acceso, y cambio de contraseña. |
| `harness-v1.2.0` | Lo que enseñó S-01: ocho fallos registrados, de FAIL-0001 a FAIL-0008, con su prevención, y `npm run e2e:db` para probar con cuentas inventadas. |
| `slice-S-02` | El slice S-02 «Apuntar un gasto y ver los míos» cerrado: alta de gastos, y lista y detalle de los propios. |
| `harness-v1.3.0` | Lo que enseñó S-02: de FAIL-0009 a FAIL-0013. Entre ellos, un fallo de la propia `harness-v1.2.0` (dos reglas que OpenSpec ignoraba), y un check que pregunta a OpenSpec si entiende `config.yaml`. |
| `slice-S-03` | El slice S-03 «Corregir o borrar un gasto Pendiente» cerrado: editar y borrar un gasto Pendiente propio. |
| `harness-v1.4.0` | Lo que enseñó S-03: de FAIL-0014 a FAIL-0016. Una prevención de v1.3.0 que era un procedimiento manual pasa a ser un comando, `npm run stop`. |
| `slice-S-04` | El slice S-04 «Aprobar y rechazar gastos» cerrado, el primero repartido en dos changes: decidir sobre un gasto ajeno, y la lista del equipo con el contador de Pendientes. |
| `harness-v1.5.0` | Lo que enseñó S-04: de FAIL-0017 a FAIL-0019. Un hook bloquea `npx` sin `--no-install`, y hay reglas nuevas para escribir tests, cortar slices en changes y escribir lo provisional en las specs. |

## Cómo recorrer el repo

El historial de git cuenta cómo se construyó: cada pieza del harness llega en su propio commit, con el motivo de por qué existe.

```bash
git log --oneline --reverse
git log --oneline --decorate --simplify-by-decoration   # solo los tags: slices y versiones del harness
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

### MCP de Playwright

Para comprobar la interfaz durante el apply y el verify (por ejemplo, las tareas `[MANUAL]` de pantalla a 360 px y en escritorio), el agente abre la aplicación en un navegador real con el MCP de Playwright, fijado en `package.json`. Se instala con `npm ci` y no descarga navegadores, porque usa el Microsoft Edge del sistema, que ya viene con Windows.

- La ventana es visible, así que ves lo que hace el agente. El perfil vive en memoria, sin tus sesiones ni cookies.
- Solo puede abrir la aplicación local (`localhost`, `127.0.0.1`, `[::1]`). Un hook bloquea los sitios externos, `file://` y la herramienta `browser_run_code_unsafe`, que ejecuta código arbitrario.
- Las capturas van a `.playwright-mcp/`, que no se sube al repositorio.
- Las opciones están en [`scripts/playwright-mcp.mjs`](scripts/playwright-mcp.mjs) y el servidor se registra para los tres agentes.

Con **GitHub Copilot**, el navegador integrado de VS Code ya funciona sin configurar nada. Si usas este MCP con Copilot, desactiva `browser_run_code_unsafe` en el selector de herramientas: `.vscode/mcp.json` no permite excluir una herramienta y el hook no llega a Copilot.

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

## Levantar la app

Necesitas, además de lo anterior, Docker con `docker compose` para la base de datos PostgreSQL.

1. Crea el archivo `.env` en la raíz a partir de `.env.example` y cambia la contraseña (`POSTGRES_PASSWORD` y la misma en `DATABASE_URL`). El `.env` no se sube al repositorio.

   ```bash
   cp .env.example .env
   ```

2. Arranca todo con un solo comando, con Docker Desktop ya arrancado:

   ```bash
   npm run dev
   ```

   - Levanta la base de datos y espera a que esté sana.
   - Genera el cliente de Prisma y aplica las migraciones pendientes. Nunca crea migraciones nuevas.
   - Arranca la API (http://localhost:3000) y la interfaz (http://localhost:5173, que reenvía `/api` a la API), las dos con recarga en caliente. Cada línea de salida lleva el prefijo `[api]` o `[web]`, y un solo Ctrl+C para las dos.
   - Si falta el `.env`, si Docker no está arrancado o si falla una migración, se para y te dice qué hacer.

3. La primera vez, haz la instalación: crea los dos primeros responsables, cada uno con una contraseña temporal que tendrá que cambiar al entrar por primera vez, y fija el mes de inicio. Mientras no la hagas, `npm run dev` te lo recuerda al arrancar, pero no la hace por ti.

   - En tu `.env`, descomenta y rellena las variables `SETUP_*` de `.env.example`: nombre, correo y contraseña temporal (al menos 12 caracteres) de cada responsable y, si quieres, el mes de inicio (`SETUP_START_MONTH`, el mes en curso o el anterior; por defecto, el mes en curso).
   - Ejecuta, con la base de datos levantada:

     ```bash
     npm run setup
     ```

   - Al terminar, borra del `.env` las dos contraseñas temporales. El comando se niega a ejecutarse si ya existe alguna cuenta, así que no se puede repetir por error. `npm run setup -- --check` solo dice si la instalación está hecha.

Para verla con datos de ejemplo (dos responsables, cuatro miembros y gastos en todos los estados), en lugar de los pasos 2 y 3: `npm run demo`. **Borra lo que haya en tu base local.** Las cuentas y un recorrido de cinco minutos están en [`docs/demo/`](docs/demo/README.md).

Si prefieres los pasos por separado, por ejemplo para arrancar solo una de las dos partes:

```bash
npm run db:up         # base de datos
npm run db:generate   # cliente de Prisma
npm run db:migrate    # migraciones pendientes
npm run dev:api       # solo la API
npm run dev:web       # solo la interfaz
```

Para probarla como en producción, la API sirve la interfaz compilada desde el mismo origen:

```bash
npm run build
npm start         # app completa en http://localhost:3000
```

Para probar de punta a punta con cuentas, sin tocar tus datos ni escribir tus contraseñas en el navegador del agente, hay una base de datos desechable dentro del mismo contenedor:

```bash
npm run e2e:db -- up          # crea la base, la migra e instala dos responsables con contraseñas aleatorias
npm run e2e:db -- run dev     # arranca la app contra ella (o run start)
npm run e2e:db -- down        # la borra
```

Si un servidor arrancado en segundo plano se queda escuchando (en Windows, al cerrar el proceso de arriba los hijos siguen vivos):

```bash
npm run stop                  # para los servidores de este repo en 3000 y 5173; nunca los de otra carpeta
```

Pruebas del producto:

```bash
npm test                  # unitarias, de endpoints, de proceso y de componentes (sin base de datos)
npm run test:integration  # contra PostgreSQL; lee DATABASE_URL del .env y usa un esquema propio, sin tocar tus datos
npm run typecheck
```

`GET /api/v1/health` responde `200` si la base de datos contesta y `503` si no.

## Cómo adaptarlo a tu proyecto

El tag `harness-v1.1.0` marca el harness antes de la primera línea de producto. Puedes partir de ahí. Los tags posteriores (`harness-v1.2.0` en adelante) traen un harness más maduro, pero también el producto de ejemplo, que tendrías que borrar.

```bash
git clone --branch harness-v1.1.0 https://github.com/facusantillo/taller-sdd-monlau.git mi-proyecto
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

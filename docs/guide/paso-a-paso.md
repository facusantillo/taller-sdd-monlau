# Guía paso a paso: monta tu propio proyecto

Cómo montar **tu propio proyecto** con el método de este repositorio, desde cero. Cada paso dice qué vas a conseguir, qué hacer exactamente y cómo saber que ha salido bien. Al final hay una chuleta con todos los comandos en una página.

El porqué de cada paso está en la [guía teórica](teoria.md).

## Índice

| Paso | Tiempo aproximado |
|---|---|
| [1. Prepara tu equipo](#1-prepara-tu-equipo) | 30 minutos, la primera vez |
| [2. Crea tu repositorio a partir del harness](#2-crea-tu-repositorio-a-partir-del-harness) | 20 minutos |
| [3. Escribe el brief](#3-escribe-el-brief) | 30 minutos |
| [4. Haz la entrevista y el PRD](#4-haz-la-entrevista-y-el-prd) | 1 hora |
| [5. De la solución a los slices](#5-de-la-solución-a-los-slices) | 1 hora |
| [6. Lleva el backlog a GitHub](#6-lleva-el-backlog-a-github) | 30 minutos |
| [7. Tu primer change](#7-tu-primer-change) | Lo que mida el change |
| [8. Cierra y mejora el harness](#8-cierra-y-mejora-el-harness) | 15 minutos por slice |
| [Chuleta](#chuleta) | — |

## Antes de empezar

### Cómo leer los comandos

Cuando un comando es distinto en Windows y en Mac, aparecen los dos, cada uno con un comentario (`# Windows` o `# Mac`). Cuando solo hay uno, vale para los dos.

Las líneas que empiezan por `/`, como `/grill-me` o `/openspec-propose`, **no van en la terminal**: se escriben en el chat de tu agente (Claude Code, GitHub Copilot u OpenCode).

### Los ejemplos reales

Todo lo que cuenta esta guía pasó de verdad en este repositorio:

| Si quieres ver… | Mira… |
|---|---|
| Un brief, un PRD, una solución y unos slices de verdad | [`docs/initiatives/expense-tracker-mvp/`](../initiatives/expense-tracker-mvp/) |
| Un change terminado, con su validación firmada | [`openspec/changes/archive/`](../../openspec/changes/archive/) |
| La aplicación funcionando con datos de ejemplo | [`docs/demo/`](../demo/README.md) |
| Lo que fue pasando mientras se construía | [`docs/bitacora/`](../bitacora/README.md) |
| Los errores del agente y cómo se evitó que se repitieran | [`docs/failures/`](../failures/README.md) |
| Las presentaciones de los talleres | [`decks/`](../../decks/) |

## 1. Prepara tu equipo

**Qué vas a conseguir:** tener instalado todo lo necesario y comprobado que funciona, con la aplicación del taller arrancada en tu ordenador.

### La forma fácil: que lo haga tu agente

1. Instala **Git** y **VS Code** si no los tienes, y un agente: Claude Code, GitHub Copilot u OpenCode.
2. Clona este repositorio y ábrelo en VS Code:

   ```bash
   git clone https://github.com/facusantillo/taller-sdd-monlau.git
   cd taller-sdd-monlau
   code .
   ```

3. Abre [`INSTALAR_CON_IA.md`](../../INSTALAR_CON_IA.md), copia el prompt que hay dentro y pégalo en el chat de tu agente.
4. Te enseña lo que va a instalar y te pide un solo OK. Después lo hace todo seguido: instala los programas, prepara el proyecto, instala grill-me, carga los datos de ejemplo y comprueba que la aplicación arranca.
5. Solo te para para lo que no puede hacer por ti: crear el archivo `.env` (te da el comando), abrir Docker Desktop la primera vez y, en Mac, instalar Homebrew si no lo tienes.

Al final te enseña una tabla con el estado de todo. Reinicia VS Code para que el agente cargue grill-me.

### Lo que se instala

| Programa | Para qué |
|---|---|
| Node.js 24 | Ejecutar las herramientas y la aplicación |
| Git | Guardar el historial y trabajar con ramas |
| gitleaks | Impedir que subas una contraseña o una clave por error |
| Docker Desktop | La base de datos de la aplicación del taller |
| grill-me | La skill de la entrevista (paso 4) |

OpenSpec, lefthook y codegraph no hay que instalarlos aparte: vienen con el proyecto (`npm ci`), con la versión fijada.

### Cómo sabes que ha ido bien

```bash
npm run check
```

Termina sin errores. Y con `npm run dev`, la aplicación se abre en `http://localhost:5173` con los datos de ejemplo ya cargados: entra como `ana@equipo.test` (la contraseña está en [`docs/demo/`](../demo/README.md)).

### Si algo falla

- **«gitleaks: command not found»** al hacer un commit: falta gitleaks, o has abierto la terminal antes de instalarlo. Ciérrala y ábrela de nuevo.
- **Docker no responde:** abre Docker Desktop y espera a que diga que está en marcha.
- **El agente no reconoce `/grill-me`:** reinicia VS Code después de instalar la skill.

## 2. Crea tu repositorio a partir del harness

**Qué vas a conseguir:** un repositorio nuevo para tu proyecto, con el harness de este taller ya montado y sin el producto de ejemplo.

El punto de partida es el tag `harness-v1.1.0`: el harness completo, antes de la primera línea de producto.

### Pasos

1. **Copia el harness** en una carpeta nueva (cambia `mi-proyecto` por el nombre de tu proyecto):

   ```bash
   git clone --depth 1 --branch harness-v1.1.0 https://github.com/facusantillo/taller-sdd-monlau.git mi-proyecto
   cd mi-proyecto
   ```

2. **Quítale el historial del taller** y empieza el tuyo:

   ```powershell
   # Windows
   Remove-Item -Recurse -Force .git
   git init -b main
   ```

   ```bash
   # Mac
   rm -rf .git
   git init -b main
   ```

3. **Borra la iniciativa de ejemplo**, la del gestor de gastos. Tu proyecto tendrá la suya:

   ```powershell
   # Windows
   Remove-Item -Recurse -Force docs/initiatives/expense-tracker-mvp
   ```

   ```bash
   # Mac
   rm -rf docs/initiatives/expense-tracker-mvp
   ```

4. **Instala las herramientas del proyecto:**

   ```bash
   npm ci
   ```

5. **Pide al agente que lo adapte a tu proyecto.** Abre la carpeta en VS Code y pega esto en el chat, rellenando la primera línea:

   ```text
   Mi proyecto es: <una o dos frases: qué es y para quién>.
   Adapta este harness a mi proyecto, sin tocar las reglas del método:
   - AGENTS.md, apartado «What this repo is»: describe mi proyecto en una frase.
   - openspec/config.yaml, apartado PROJECT: lo mismo. Deja DOMAIN VOCABULARY, el stack y OUT OF SCOPE con un comentario «se completa tras el PRD y la solución».
   - README.md: sustitúyelo por uno corto de mi proyecto.
   - .github/CODEOWNERS: cambia @facusantillo por mi usuario de GitHub, que es <tu-usuario>.
   Enséñame el diff antes de terminar.
   ```

6. **Revisa el diff** y haz el primer commit:

   ```bash
   git add -A
   git commit -m "chore: harness inicial a partir de harness-v1.1.0"
   ```

### Cómo sabes que ha ido bien

- El commit pasa los hooks: verás `gitleaks` y los demás checks en verde.
- `npm run check` termina sin errores.

### Para cuando avances

Este repositorio siguió mejorando el harness después de `harness-v1.1.0`. Cuando te encuentres un problema, mira si ya está resuelto en [`docs/failures/`](../failures/README.md) y copia la prevención: casi siempre es una línea de `AGENTS.md` o de `openspec/config.yaml`, o un script de `scripts/`.

Cuando sepas en qué carpeta vivirá tu código, revisa también `scripts/sdd-gate.config.json`: su lista `productionPaths` dice qué carpetas cuentan como código de producción para el SDD gate.

## 3. Escribe el brief

**Qué vas a conseguir:** el problema de tu proyecto contado en una página, sin ninguna solución. Es la entrada de la entrevista del paso 4.

El brief **lo escribes tú, no el agente**. Es el único documento que tiene que salir de tu cabeza.

### Pasos

1. Elige un nombre corto para tu iniciativa, en minúsculas y con guiones: por ejemplo, `reservas-aulas`.
2. Crea el archivo `docs/initiatives/reservas-aulas/00-brief.md` (con tu nombre de iniciativa).
3. Copia esta plantilla y rellénala:

   ```markdown
   # Brief — <título corto>

   ## El problema
   Qué pasa hoy, contado como lo contaría quien lo sufre.
   Cómo se hace ahora (aunque sea a mano, con hojas de cálculo o por WhatsApp).

   ## Por qué duele
   - Qué se pierde, qué cuesta tiempo, qué sale mal.

   ## Quién lo sufre
   - Cada tipo de persona y qué quiere conseguir.

   ## Qué sería un éxito
   - Cosas que se puedan comprobar: «apuntar X lleva segundos», «nadie pierde Y».

   ## Lo que todavía no sabemos
   Las preguntas abiertas. Este brief no decide nada.
   ```

4. **Repásalo con esta lista:**
   - [ ] No nombro ninguna tecnología (ni React, ni base de datos, ni «una app móvil»).
   - [ ] No describo pantallas ni botones.
   - [ ] Cada «por qué duele» es un problema real, no una funcionalidad disfrazada.
   - [ ] Los criterios de éxito se pueden comprobar.

### Un ejemplo

El brief de este repositorio: [`docs/initiatives/expense-tracker-mvp/00-brief.md`](../initiatives/expense-tracker-mvp/00-brief.md). Son 38 líneas.

### Si algo falla

Si te cuesta no escribir la solución, pregúntate: «¿esto lo diría alguien que sufre el problema, o alguien que ya está programando?». Si es lo segundo, va a la lista de preguntas abiertas.

## 4. Haz la entrevista y el PRD

**Qué vas a conseguir:** un PRD, `01-prd.md`, con las decisiones de tu proyecto, cada una con su motivo y lo que se descartó.

### Pasos

1. **Lanza la entrevista.** En el chat de tu agente (con el repo abierto):

   ```text
   /grill-me Entrevístame sobre docs/initiatives/<tu-iniciativa>/00-brief.md para preparar el PRD. En español, y con tu recomendación en cada pregunta.
   ```

   El agente te hará preguntas por rondas, cada una con su recomendación.

2. **Responde con calma.** Para cada pregunta:
   - Si estás de acuerdo con la recomendación, di que sí.
   - Si no, explica qué quieres y por qué.
   - Si no lo sabes, dilo: es mejor dejarlo como pregunta abierta que inventarlo.

   La entrevista termina cuando el agente ya no tiene preguntas.

3. **Genera el PRD** en la misma conversación:

   ```text
   /create-prd
   ```

   Escribe `docs/initiatives/<tu-iniciativa>/01-prd.md` con tus respuestas convertidas en decisiones `D-01`, `D-02`…

4. **Revisa el PRD.** Para cada decisión, comprueba tres cosas:
   - [ ] Es lo que respondiste, no algo que el agente supuso.
   - [ ] Tiene su motivo.
   - [ ] Tiene alternativas descartadas. Si no las tiene, pídelas: «¿qué otras opciones había en D-07?».

5. **Apruébalo.** Cambia tú el campo «Estado» del documento a «Aprobado». El agente nunca lo hace.

### Un ejemplo

El PRD de este repositorio tiene 27 decisiones: [`docs/initiatives/expense-tracker-mvp/01-prd.md`](../initiatives/expense-tracker-mvp/01-prd.md).

### Si algo falla

- **El agente pregunta demasiado de golpe:** pídele «una pregunta cada vez».
- **El agente responde por ti** o rellena huecos: díselo y que lo convierta en pregunta. Las decisiones son tuyas.
- **No encuentra `/grill-me`:** instálala (ver el paso 1) y reinicia VS Code.

## 5. De la solución a los slices

**Qué vas a conseguir:** la solución de tu proyecto (`02-solution.md`) y el plan de entrega en slices (`03-slices.md`), los dos aprobados por ti.

### Pasos

1. **Genera la solución:**

   ```text
   /create-solution
   ```

   Lee el PRD aprobado y escribe `02-solution.md`: los requisitos funcionales (`RF-01`…), cada uno trazado a sus decisiones, el modelo de datos, el contrato de la API, las reglas para cada change y el gate común (lo que todo change tiene que cumplir).

   Te preguntará por la tecnología si el PRD no la decide. Es buen momento para elegir el stack.

2. **Revisa la solución:**
   - [ ] Cada requisito cita al menos una decisión del PRD.
   - [ ] El gate común se puede comprobar: tests, una prueba a mano, una medida.
   - [ ] No hay nada que no venga del PRD. Si lo hay, o lo añades al PRD o lo quitas.

   Apruébala cambiando tú el «Estado».

3. **Completa el contexto del agente.** Ahora que hay stack y vocabulario, pide:

   ```text
   Completa openspec/config.yaml con lo que dicen el PRD y la solución aprobados: DOMAIN VOCABULARY (del glosario del PRD), el stack, las reglas de arquitectura y OUT OF SCOPE (los no-objetivos del PRD). No cambies las reglas por artefacto (rules) ni la guía de las operaciones. Enséñame el diff.
   ```

4. **Corta en slices:**

   ```text
   /create-slices
   ```

   Escribe `03-slices.md`: los slices en orden, el motivo del orden, los changes previstos de cada uno y su gate.

5. **Revisa los slices:**
   - [ ] El primero es un recorrido de punta a punta, aunque sea mínimo.
   - [ ] Cada slice se puede usar al terminarlo. Si uno solo tiene «la base de datos» o «la API», es horizontal: pide que lo rehaga.
   - [ ] Cada slice tiene al menos una comprobación propia en su gate.

   Apruébalo. Todavía **no** dejes que cree los issues: eso es el paso 6.

### Un ejemplo

[`02-solution.md`](../initiatives/expense-tracker-mvp/02-solution.md) y [`03-slices.md`](../initiatives/expense-tracker-mvp/03-slices.md) de este repositorio.

### Si algo falla

Si al revisar descubres algo que contradice el PRD, no lo arregles solo en la solución: corrige el PRD primero y vuelve a generar. Las fuentes de verdad van en orden.

## 6. Lleva el backlog a GitHub

**Qué vas a conseguir:** tu repositorio en GitHub, protegido para que nada entre sin pasar los checks, y un issue por slice con una sub-issue por change.

### Pasos

1. **Crea el repositorio en GitHub** (vacío, sin README) desde la web, y súbelo:

   ```bash
   git remote add origin https://github.com/<tu-usuario>/<tu-repo>.git
   git push -u origin main
   ```

2. **Protege la rama `main`.** En GitHub: *Settings → Rules → Rulesets → New ruleset → New branch ruleset*.
   - **Target branches:** *Add target → Include default branch*.
   - Marca **Require a pull request before merging**.
   - Marca **Require status checks to pass** y añade, con estos nombres exactos, los jobs del CI: `Harness checks`, `SDD gate` y `Dependency review`.
   - Marca **Block force pushes**.
   - Guarda con **Enforcement status: Active**.

   Cada vez que añadas un job al CI (`.github/workflows/ci.yml`), añádelo también aquí. Si no, se ejecuta pero nadie lo exige.

3. **Conecta el agente con GitHub (MCP).** Depende de tu agente:
   - **GitHub Copilot:** ya está configurado en `.vscode/mcp.json`. La primera vez, VS Code abre el navegador para que autorices.
   - **Claude Code:** necesita un token en una variable de entorno:
     1. En GitHub: *Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token*.
     2. **Repository access:** solo tu repositorio. **Permissions:** *Issues* y *Pull requests* en *Read and write*.
     3. Guárdalo como variable de entorno de tu usuario con el nombre `GITHUB_MCP_PAT`:
        - Windows: busca «variables de entorno de esta cuenta», *Nueva*, nombre `GITHUB_MCP_PAT`.
        - Mac: añade `export GITHUB_MCP_PAT=...` a tu `~/.zshrc`.
     4. Reinicia VS Code.

   **Nunca pegues el token en el chat ni en un archivo del repositorio.**

4. **Crea los issues:**

   ```text
   /create-slices carga el backlog en GitHub
   ```

   Antes de crear nada te enseña la lista de issues y sub-issues y te pide confirmación.

### Cómo sabes que ha ido bien

- En la pestaña *Issues* de GitHub hay un issue por slice, y dentro de cada uno, sus sub-issues.
- `03-slices.md` tiene escritos los números de los issues.

### Si algo falla

- **El MCP responde `400` o `401`:** VS Code se abrió antes de crear la variable. Ciérralo del todo y ábrelo de nuevo.
- **El job `Dependency review` falla en un repositorio privado:** esa comprobación puede necesitar una licencia de GitHub que las cuentas gratuitas no tienen en repositorios privados. Haz el repositorio público, o quita ese job del CI y del ruleset.

## 7. Tu primer change

**Qué vas a conseguir:** el primer slice convertido en código que funciona, con sus pruebas, su validación firmada por ti y una PR que pasa el SDD gate.

Un change va de principio a fin en su propia rama.

### Pasos

1. **Crea la rama**, con el nombre del primer change de tu `03-slices.md`:

   ```bash
   git switch -c feat/<nombre-del-change>
   ```

2. **Propón el change:**

   ```text
   /openspec-propose <nombre-del-change>
   ```

   El agente lee el PRD, la solución y los slices, y **te pregunta** lo que no está decidido. Responde como en la entrevista. Después escribe la propuesta, las specs, el diseño y las tareas en `openspec/changes/<nombre-del-change>/`.

3. **Revisa la propuesta.** Sobre todo:
   - [ ] «Out of scope»: lo que se deja fuera es lo que esperabas.
   - [ ] Lo marcado como «decidido por la persona» lo decidiste tú de verdad.
   - [ ] `tasks.md`: cada comportamiento tiene su test antes que su código.

4. **Implementa:**

   ```text
   /openspec-apply-change
   ```

   El agente programa tarea a tarea y marca cada casilla al terminarla. Si encuentra un hueco en la especificación, **para y te pregunta**: respóndele, no le dejes decidir solo. Las tareas marcadas `[MANUAL]` necesitan que tú hagas o compruebes algo.

5. **Verifica:**

   ```text
   /openspec-verify-change
   ```

   Te dice qué falta o qué no cuadra entre el código y la especificación. Decide qué se corrige y qué se acepta. Lo que aceptes queda escrito en `VALIDATION.md`.

6. **Prueba tú y firma.** Arranca la aplicación, haz lo que dice el change como lo haría una persona usuaria y lee la evidencia que el agente redactó en `openspec/changes/<nombre-del-change>/VALIDATION.md`. Si todo es correcto, rellena tú la última sección, «Firma»: tu nombre, la fecha y la casilla. Guarda el archivo.

7. **Archiva:**

   ```text
   /openspec-archive-change
   ```

   El change pasa a `openspec/changes/archive/` y sus especificaciones a `openspec/specs/`.

8. **Haz el commit y comprueba el gate en local:**

   ```bash
   git add -A
   git commit -m "feat: <qué hace el change>"
   node scripts/sdd_gate.mjs main
   ```

   Debe terminar con `SDD gate passed`.

9. **Sube la rama y abre la PR.** El push lo haces tú, nunca el agente:

   ```bash
   git push -u origin feat/<nombre-del-change>
   ```

   En GitHub, abre la PR. En la descripción escribe `Closes #<número de la sub-issue>` y, si es el último change del slice, también `Closes #<número del issue del slice>`.

10. **Espera a los checks** y fusiona cuando estén todos en verde.

### Cómo sabes que ha ido bien

- La PR tiene todos los checks en verde, incluido `SDD gate`.
- Al fusionarla, la sub-issue se cierra sola.
- `npx --no-install openspec list --specs` enseña las capacidades nuevas.

### Si algo falla

- **El gate dice «Changes production code … without archiving an OpenSpec change»:** falta archivar el change, o lo archivaste sin hacer el commit. El gate compara commits, no lo que tienes sin guardar.
- **El gate dice que `VALIDATION.md` no está firmado:** te falta la sección «Firma», o no guardaste el archivo antes del commit.
- **El commit lo bloquea gitleaks:** has metido una contraseña o una clave en el código. Quítala; si es un dato de prueba inventado, pregúntale al agente cómo declararlo en un solo sitio.

## 8. Cierra y mejora el harness

**Qué vas a conseguir:** que cada slice deje tu harness un poco mejor que antes, con los errores del agente convertidos en reglas que se aplican solas la próxima vez.

La teoría está en el [capítulo 6](teoria.md#6-cómo-se-mejora-un-harness). Aquí va la práctica.

### Durante cada change: apunta

1. Crea una vez el archivo `docs/bitacora/README.md` con esta cabecera:

   ```markdown
   # Bitácora del harness

   Cada entrada: **Qué pasó** (con evidencia: el mensaje, el commit, la tarea) · **Aprendizaje** · **¿Se repite?**
   ```

2. **Al terminar cada change**, pídele al agente que lo apunte:

   ```text
   Repasa este change y añade a docs/bitacora/README.md lo que haya pasado con el harness: reglas que no seguiste, errores que no detectó ningún check, herramientas que te faltaron, preguntas que debiste hacer y no hiciste. Para cada entrada: qué pasó, con su evidencia, y qué enseña. Si algo ya estaba apuntado y ha vuelto a pasar, dilo. No apuntes lo que fue bien sin sorpresas.
   ```

3. **Léelo tú.** Corrige lo que no sea exacto: la bitácora solo sirve si es verdad.

Un ejemplo completo: [`docs/bitacora/`](../bitacora/README.md) de este repositorio.

### Al cerrar cada slice: convierte lo repetido en reglas

1. **Busca lo que se repite** en la bitácora. Una vez es un accidente; dos o tres, un patrón.

2. **Decide qué merece una prevención.** No todo: puede ser el comportamiento correcto que no estaba escrito, un error tuyo o algo que no compensa arreglar.

3. **Regístralo como fallo.** Para cada uno que lo merezca:

   ```text
   Registra este patrón de la bitácora como fallo en docs/failures/ con la plantilla de docs/templates/FAILURE.md: <describe el patrón>. Propón una prevención que exista en el repo (una regla en openspec/config.yaml, una línea en AGENTS.md, un hook, un check o un comando) y aplícala. Enséñame el diff.
   ```

4. **Comprueba la prevención:** que se aplica de verdad. Si es un check, que se pone en rojo cuando debe. Si es una regla de `config.yaml`, ejecuta `npm run check`.

5. **Súbelo en una rama y una PR propias**, separadas del producto:

   ```bash
   git switch -c chore/harness-v1.1.0-a-v1.2.0
   git add -A
   git commit -m "chore: lo que enseñó el slice S-01"
   git push -u origin chore/harness-v1.1.0-a-v1.2.0
   ```

6. **Márcalo con una versión** cuando esté fusionado (opcional, pero cuenta la historia):

   ```bash
   git switch main
   git pull
   git tag -a slice-S-01 <commit del último change del slice> -m "Slice S-01 cerrado"
   git tag -a harness-v1.2.0 -m "Lo que enseñó S-01"
   git push origin slice-S-01 harness-v1.2.0
   ```

### Cómo sabes que ha ido bien

- Los errores que registraste dejan de repetirse en los siguientes slices.
- `git log --oneline --decorate --simplify-by-decoration` cuenta la historia: cada slice, y lo que enseñó al harness.

## Chuleta

### En el chat del agente

| Escribe | Para |
|---|---|
| `/grill-me` | La entrevista sobre el brief |
| `/create-prd` | Escribir el PRD con las respuestas |
| `/create-solution` | Escribir la solución a partir del PRD aprobado |
| `/create-slices` | Cortar en slices, y después crear los issues en GitHub |
| `/openspec-explore` | Pensar un change antes de proponerlo (opcional) |
| `/openspec-propose <nombre>` | Proponer un change: preguntas y cuatro documentos |
| `/openspec-apply-change` | Implementarlo, tarea a tarea |
| `/openspec-verify-change` | Comparar el código con la especificación |
| `/openspec-archive-change` | Archivarlo, después de tu firma |

### En la terminal

| Comando | Para |
|---|---|
| `npm ci` | Instalar las herramientas del proyecto |
| `npm run check` | Los mismos checks que el CI |
| `npx --no-install openspec list` | Qué changes están empezados |
| `npx --no-install openspec list --specs` | Qué hace ya la aplicación |
| `npx --no-install openspec status --change <nombre>` | En qué punto está un change |
| `npx --no-install openspec validate --all` | Que los documentos de OpenSpec son válidos |
| `node scripts/sdd_gate.mjs main` | El SDD gate en local, después del commit |
| `git log --oneline --decorate --simplify-by-decoration` | La historia de slices y versiones del harness |

Solo en este repositorio, con la aplicación del taller:

| Comando | Para |
|---|---|
| `npm run db:up` | Levantar la base de datos (Docker) |
| `npm run demo` | Borrar la base, cargar los datos de ejemplo y arrancar la aplicación |
| `npm run dev` | Arrancar la aplicación sin borrar nada |
| `npm run stop` | Parar lo que se haya quedado escuchando |

### Las reglas que nunca se rompen

1. Ningún código de producción sin un change de OpenSpec.
2. Primero el test, después el código.
3. El agente nunca firma `VALIDATION.md` ni hace `git push`.
4. Si la especificación tiene un hueco, el agente para y pregunta.
5. Nunca se debilita un test o un check para que pase.
6. Ningún secreto en el repositorio: el `.env` no se sube y el agente no lo lee.
7. Dependencias con versión exacta: nunca `^` ni `~`.

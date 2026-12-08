# Design

## Context

El motivo está en `proposal.md` (*Why*) y el comportamiento, en `specs/platform/spec.md`. Aquí se explica cómo se construye.

Hoy el repositorio solo contiene el harness. Las restricciones que dan forma a este diseño son estas:

- **Stack y capas de `openspec/config.yaml`:** Node.js 24, TypeScript estricto y ESM; Express, Zod y Prisma sobre PostgreSQL 16; React 19 con Vite; Vitest. El backend se organiza en las capas `domain`, `application`, `infrastructure` y `api`. Con la estructura que ha fijado la persona (D-42), quedan en `src/backend/domain`, `src/backend/application`, `src/backend/infrastructure` y `src/backend/api`, y la tarea 1.1 actualiza a esas rutas las reglas de `config.yaml` y de `02-solution.md`.
- **Decisiones de `02-solution.md` que aplica este change:**
  - D-29: zona horaria de la instalación por variable de entorno, con `Europe/Madrid` por defecto.
  - D-30: la interfaz y la API en el mismo origen.
  - D-37: formato de error único.
  - Regla 6.5: el reloj y la zona se inyectan.
  - G-03: la comprobación automática de capas la añade el slice de arranque.
  - RK-12: el arranque falla con una zona no válida.
- **Harness existente:**
  - `check:deps` solo lee el `package.json` raíz.
  - El gate SDD considera producción `backend/`, `frontend/`, `src/` y `prisma/`.
  - CI instala con `npm ci --ignore-scripts --omit=optional`.
  - Los hooks impiden al agente leer o escribir `.env`.

Las decisiones de este change continúan la numeración de `02-solution.md`, a partir de D-42.

## Goals / Non-Goals

**Goals:**

- Dejar la estructura, los comandos y los patrones que copiarán los changes siguientes: un endpoint recorre las cuatro capas con un puerto definido en `domain`, y cada capa tiene su punto de test.
- Que CI compile, migre y ejecute los tests de producto sobre un PostgreSQL 16 real.
- Que las reglas de capas se comprueben solas en `npm run check` y no dependan de la revisión.

**Non-Goals:**

- Ningún modelo de Prisma ni migración. El esquema solo declara el generador y la fuente de datos.
- El reloj inyectable (`Clock`). Este change valida la zona y la deja en la configuración, y el puerto del reloj llega con la primera regla que lee «hoy».
- Router de la interfaz, librería de componentes y formularios.
- Despliegue, HTTPS y cabeceras de seguridad.

## Decisions

### D-42: Todo el producto bajo `src/`, en dos paquetes con npm workspaces y un único lockfile

Estructura fijada por la persona:

```text
src/
├─ backend/              paquete npm de la API
│  ├─ package.json, tsconfig.json, prisma.config.ts
│  ├─ prisma/            schema.prisma y migrations/
│  ├─ domain/
│  ├─ application/
│  ├─ infrastructure/
│  ├─ api/
│  ├─ main.ts            raíz de composición
│  └─ test/
└─ frontend/             paquete npm de la interfaz
   ├─ package.json, tsconfig.json, vite.config.ts, index.html
   ├─ app/               main.tsx, App.tsx, api/
   └─ test/
```

El `package.json` raíz declara `"workspaces": ["src/backend", "src/frontend"]` y conserva el harness. Hay un solo `package-lock.json`, en la raíz. Los comandos de un paquete se lanzan desde la raíz con `-w src/backend` o `-w src/frontend`.

- **Motivo:** todo el código de producto queda bajo un único `src/`, que ya era la ruta de producción original del gate SDD. Frontend y backend tienen dependencias, `tsconfig` y entornos de test distintos (jsdom frente a Node), así que cada uno es un paquete. Un solo lockfile mantiene una única fuente de verdad para `check:deps`, `npm audit` y Dependabot, que ya vigila `/`.
- **Alternativas descartadas:**
  - `backend/` y `frontend/` en la raíz: la persona prefiere todo el producto bajo `src/`.
  - Un `src/` dentro de cada paquete (`src/backend/src/domain`): repite `src` sin aportar nada.
  - Un único paquete en la raíz: mezcla las dependencias del navegador con las del servidor y obliga a separar los entornos de Vitest a mano.
  - Dos repositorios: rompe el mismo origen en desarrollo y duplica el harness.
- **Riesgos:**
  - Las rutas de capas de `config.yaml` (`src/domain`…) dejan de coincidir con el código. La tarea 1.1 las actualiza antes de escribir código.
  - `check:deps` no ve los `package.json` de los paquetes. Se amplía para leer los paquetes declarados en `workspaces`, con sus tests (tareas 1.3 y 1.4).

### D-43: El endpoint de salud recorre las cuatro capas con un puerto

```mermaid
sequenceDiagram
    participant UI as frontend (App)
    participant API as api (healthRouter)
    participant APP as application (checkHealth)
    participant DOM as domain (DatabaseHealthProbe)
    participant INF as infrastructure (PrismaDatabaseHealthProbe)
    participant DB as PostgreSQL

    UI->>API: GET /api/v1/health
    API->>APP: checkHealth()
    APP->>DOM: probe.ping() (interfaz)
    DOM-->>INF: implementada por
    INF->>DB: SELECT 1 (timeout 3 s)
    alt responde
        DB-->>INF: 1
        INF-->>APP: ok
        APP-->>API: { status: "ok" }
        API-->>UI: 200 { status: "ok" }
    else no responde o falla
        INF-->>APP: lanza error
        APP-->>API: { status: "unavailable" }
        API-->>UI: 503 DATABASE_UNAVAILABLE
    end
```

Todas las rutas son relativas a `src/backend/`:

- `domain/health.ts` define la interfaz `DatabaseHealthProbe { ping(): Promise<void> }`.
- `application/check-health.ts` exporta `createCheckHealth(probe)`. Devuelve `ok` si `ping` se resuelve y `unavailable` si se rechaza. El error del puerto no sale de la aplicación.
- `infrastructure/prisma/` crea el `PrismaClient` con `@prisma/adapter-pg` (`connectionTimeoutMillis: 3000`) e implementa el puerto con `$queryRaw\`SELECT 1\``.
- `api/app.ts` exporta `createApp({ checkHealth, logger, webDistDir? })`, que no importa nada de infraestructura.
- `main.ts` es la raíz de composición: carga la configuración, construye las piezas y escucha. Es el único fichero de código de producción fuera de las cuatro capas.

- **Motivo:** es el ejemplo más pequeño posible del patrón que exigen las reglas de capas. Los changes siguientes copian la forma (puerto en domain, servicio en application, adaptador en infrastructure, handler en api, cableado en `main.ts`) en lugar de inventarla. Con un `checkHealth` falso, el endpoint se prueba sin base de datos.
- **Alternativas descartadas:**
  - Que el handler llame a Prisma: viola la regla de los handlers y no deja patrón.
  - Un contenedor de inyección de dependencias: es más maquinaria de la que pide un servicio, y la composición manual en `main.ts` basta.
- **Riesgos:** es mucha estructura para un `SELECT 1`. Se acepta, porque el valor está en el patrón. Sin el `connectionTimeoutMillis`, una base de datos colgada dejaría la petición sin respuesta: `pg` no tiene timeout por defecto.

### D-44: Configuración validada con Zod en un único punto, sin dotenv

`src/backend/infrastructure/config/load-config.ts` exporta `loadConfig(env: Record<string, string | undefined>)`, una función pura que devuelve la configuración tipada o lanza `ConfigError` con la lista de variables que fallan.

| Variable | Obligatoria | Por defecto | Validación |
|---|---|---|---|
| `DATABASE_URL` | Sí | — | URL con esquema `postgres:` o `postgresql:` |
| `PORT` | No | `3000` | Entero de 0 a 65535 (0 = puerto libre, para los tests) |
| `APP_TIMEZONE` | No | `Europe/Madrid` | `new Intl.DateTimeFormat("es-ES", { timeZone })` no lanza `RangeError` |
| `NODE_ENV` | No | `development` | `development`, `test` o `production` |
| `WEB_DIST_DIR` | No | `src/frontend/dist` del repositorio, solo si `NODE_ENV=production` | Ruta de un directorio |

- El mensaje de `ConfigError` se construye con el nombre de la variable y un motivo propio en español. Nunca incluye el valor ni el `input` del issue de Zod, que contendría el secreto.
- `main.ts` captura `ConfigError`, lo escribe por `stderr` y termina con código 1 antes de abrir ninguna conexión. Si arranca, escribe `Servidor escuchando en el puerto <p> (zona horaria <tz>)`.
- El fichero `.env` de la raíz se carga con la opción nativa de Node 24, `--env-file-if-exists=../../.env`, en los scripts del backend, que npm ejecuta desde `src/backend/`. `prisma.config.ts` usa `process.loadEnvFile("../../.env")` y tolera solo que el fichero no exista.

- **Motivo:** un único punto lee `process.env`. Así la validación se prueba como función pura y el arranque falla pronto y con claridad (RK-12).
- **Alternativas descartadas:**
  - `dotenv`: Node 24 ya lo hace de forma nativa, y sería una dependencia sin justificación.
  - Leer `process.env` donde haga falta: la validación se dispersa y los errores llegan tarde.
  - Validar la zona con `Intl.supportedValuesOf("timeZone")`: deja fuera alias válidos como `UTC`.
- **Riesgos:** los hooks del agente bloquean comandos que mencionan `.env`. Los scripts de npm lo encapsulan, y el agente nunca crea ni lee `.env`: lo crea la persona a partir de `.env.example` (tarea 6.2).

### D-45: Formato de error y registro en `api`

- `src/backend/api/errors.ts` define el tipo `ErrorCode` (`NOT_FOUND`, `VALIDATION_ERROR`, `INTERNAL_ERROR`, `DATABASE_UNAVAILABLE`, ampliable por los changes siguientes) y `sendError(res, status, code, message, details = [])`.
- Detrás de las rutas de `/api/v1`, un manejador responde `404 NOT_FOUND` a cualquier método y ruta no registrados. Esto incluye `POST /api/v1/health`.
- El manejador de errores de Express traduce el error del analizador JSON (`type === "entity.parse.failed"`) a `400 VALIDATION_ERROR`, y cualquier otro error a `500 INTERNAL_ERROR` con un mensaje genérico. En ese caso llama a `logger.error(err)` con el error completo.
- `logger` es una interfaz mínima (`error`, `info`) inyectada en `createApp`. En producción es `console`, y en los tests, un espía.
- `app.disable("x-powered-by")`.

- **Motivo:** el formato de D-37 se fija desde la primera ruta. Los tests comprueban códigos, no textos, y ningún detalle interno llega al cliente.
- **Alternativas descartadas:**
  - `405 Method Not Allowed` para los métodos no soportados: añade un código que el contrato no tiene y la interfaz no necesita.
  - Una librería de registro (pino): no hay requisito de registro estructurado todavía.
- **Riesgos:** un change futuro podría responder errores sin `sendError`. Se mitiga con el test de formato común sobre rutas reales.

### D-46: Mismo origen: Express entrega la interfaz compilada y Vite hace de proxy en desarrollo

- Si `createApp` recibe `webDistDir`, monta `express.static(webDistDir)` y, para todo `GET` fuera de `/api/` que no sea un fichero, responde con `index.html`. El 404 JSON de `/api/v1` se monta antes, así que la interfaz nunca contesta una ruta de la API.
- En desarrollo, el servidor de Vite reenvía `/api` al backend (`server.proxy`), y el navegador ve un único origen. Las cookies de sesión de `add-installation-and-login` funcionarán igual en desarrollo y en producción.

- **Motivo:** es lo que exige D-30, sin CORS.
- **Alternativas descartadas:**
  - Dos orígenes con CORS: contradice D-30 y complica las cookies `SameSite`.
  - Un servidor web delante (nginx): es otra pieza que mantener, sin despliegue a la vista.
- **Riesgos:** la ruta de respaldo podría tapar errores de la API. Lo cubre el escenario «Una ruta de la API desconocida no devuelve la interfaz».

### D-47: Prisma 7.10.1 con adaptador de PostgreSQL y cliente generado fuera de git

- `src/backend/prisma/schema.prisma` declara el generador `prisma-client` (ESM, salida en `src/backend/infrastructure/prisma/generated/`, ignorada por git) y la fuente `postgresql`. No declara modelos. Se ha comprobado que Prisma 7.10.1 genera el cliente con un esquema sin modelos.
- `src/backend/prisma.config.ts` fija la ruta del esquema, la carpeta `prisma/migrations` y `DATABASE_URL`.
- `npm run db:generate` genera el cliente y CI lo ejecuta antes de compilar.

- **Motivo:** Prisma 7 exige un adaptador de driver y un `prisma.config.ts`. Versionar el cliente generado llenaría los diffs de código que nadie revisa.
- **Alternativas descartadas:**
  - La etiqueta `latest` de npm: apunta a `8.0.0-rc.42`, una versión candidata.
  - Prisma 6 (`prisma-client-js`): está en mantenimiento y obliga a migrar pronto.
  - Usar `pg` directamente para la comprobación de salud: deja Prisma sin probar hasta el change siguiente.
- **Riesgos:**
  - Si se olvida `db:generate`, la compilación falla. Lo documentan `AGENTS.md` y el `README.md`, y CI lo ejecuta siempre.
  - **Detectado en el apply (decidido con la persona):** la CLI `prisma@7.10.1` depende de `@prisma/config@7.10.1`, que fija `effect@3.20.0`. Esa versión tiene un ReDoS de severidad alta ([GHSA-7589-6fvf-x4pw](https://github.com/advisories/GHSA-7589-6fvf-x4pw), afecta a ≤ 3.22.0), así que `npm audit --audit-level=high` falla.
    - Se resuelve con `"overrides": { "effect": "3.22.6" }` en el `package.json` raíz, como el override de `tar` que ya existía para OpenSpec. Es la última 3.x, de la misma major y con licencia MIT.
    - Se descartó bajar a Prisma 6.12, que es lo que propone npm.
    - Se comprobó que la CLI arranca con esa versión. `db:generate` y `db:migrate` lo vuelven a comprobar en la tarea 6.3.
    - Hay que quitar el override cuando Prisma publique una versión que no arrastre `effect` vulnerable.
    - Para que npm aplique el override hubo que resolver el lockfile desde cero: con el lockfile anterior, npm conservaba `effect@3.20.0` aunque el override estuviera declarado. La diferencia con la resolución previa son 5 entradas (`effect` y la elevación de `@types/node`).

**Cambio de esquema y migración:** ninguno. No hay modelos, así que no hay migración. `npm run db:migrate` (`prisma migrate deploy`) se ejecuta en CI sobre la base de datos vacía para dejar el comando probado, y G-08 no aplica a este change.

### D-48: Reglas de capas con un script propio del harness

`scripts/check_layers.mjs`, con sus tests en `scripts/check_layers.test.mjs` (`node:test`, como el resto del harness), recorre `src/backend/**/*.{ts,tsx}` salvo `generated/` y `node_modules/`. Detecta `import … from`, `export … from`, `import "…"` e `import("…")`, incluidos los `import type`, y resuelve los especificadores relativos para saber en qué capa caen.

| Capa del fichero (bajo `src/backend/`) | No puede importar |
|---|---|
| `domain/` | `application/`, `infrastructure/`, `api/`, `express`, `@prisma/*` |
| `application/` | `infrastructure/`, `api/`, `express`, `@prisma/*` |
| `api/` | `infrastructure/`, `@prisma/*` |
| `infrastructure/` | `api/` |

Los ficheros fuera de las cuatro capas (`main.ts`, `test/` y `prisma.config.ts`) no tienen reglas: cablean o prueban las piezas.

Entra en `npm run check` como `check:layers` y en `lefthook.yml` con el glob `src/backend/**`.

- **Motivo:** sigue el patrón del harness (scripts Node sin dependencias, probados con `node:test`, en `check` y en el pre-commit) y convierte G-03 en una comprobación automática.
- **Alternativas descartadas:**
  - dependency-cruiser: una dependencia y una configuración nuevas para cuatro reglas.
  - `no-restricted-imports` de ESLint: el proyecto no usa ESLint, y meterlo solo para esto añade una segunda forma de comprobar el código.
- **Riesgos:** un análisis por expresiones regulares puede no ver una importación muy rebuscada. Los tests cubren las cuatro formas de importar y los alias de tipo, y la revisión de G-03 sigue en `VALIDATION.md`.

### D-49: Interfaz mínima sin librerías de UI ni router

- `src/frontend/app/api/client.ts` es el único punto que llama a la API (`fetch` con rutas relativas `/api/v1/...`). `App.tsx` consulta la salud al montarse y muestra uno de los dos mensajes de la spec.
- CSS propio pensado primero para el móvil (D-39): `meta viewport`, contenedor fluido con `max-width`, sin anchos fijos.

- **Motivo:** con una sola pantalla no hay nada que justifique un router o una librería de componentes. Además, un único cliente HTTP deja el punto donde los changes siguientes interpretarán el formato de error.
- **Alternativas descartadas:**
  - React Router: llegará cuando haya dos pantallas.
  - Tailwind o MUI: son dependencias sin un problema que resolver todavía.
- **Riesgos:** la base visual es muy simple y los changes siguientes tendrán que ampliarla, aunque sin rehacer nada.

### D-50: Ejecución: `tsc` para compilar, `tsx` para desarrollo y tests de proceso

- El backend compila con `tsc` (`module`/`moduleResolution` `NodeNext`) a `src/backend/dist/` (ignorada por git), y `npm start` ejecuta `node dist/main.js` desde `src/backend/`. Además carga `src/backend/production.env`, que solo contiene `NODE_ENV=production` y ningún secreto, con `--env-file`. Así la API sirve la interfaz compilada sin que la persona tenga que definir `NODE_ENV`. El `.env` de la raíz se carga antes con `--env-file-if-exists`. En desarrollo, `tsx watch main.ts`. La compilación incluye las capas y `main.ts`, no `test/`.
- El frontend compila con `vite build`, y `tsc --noEmit` comprueba sus tipos.

- **Motivo:** producción ejecuta JavaScript compilado y comprobado. `tsx` arranca el código fuente sin compilar en desarrollo y en los tests que lanzan el proceso.
- **Alternativas descartadas:** ejecutar `.ts` directamente con Node 24 (eliminación de tipos nativa). Exige extensiones `.ts` en las importaciones y sintaxis solo borrable, y no está comprobado con el cliente generado por Prisma. Se puede revisar en un change posterior.
- **Riesgos:** dos herramientas (tsc y tsx) para lo mismo en contextos distintos. El reparto (compilar frente a ejecutar en desarrollo) es fijo y está documentado.

### D-51: CI añade un job de producto con PostgreSQL 16

Nuevo job `product` en `.github/workflows/ci.yml`, con un servicio `postgres:16-alpine` fijado por el mismo digest que `docker-compose.yml` (D-52) y credenciales de prueba declaradas en el propio workflow, que solo existen dentro del job. Los pasos son:

1. `npm ci --ignore-scripts`, sin `--omit=optional`, porque Vite y esbuild necesitan sus binarios por plataforma, que son dependencias opcionales.
2. `npm run db:generate`.
3. `npm run typecheck`.
4. `npm run build`.
5. `npm run db:migrate`.
6. `npm test`.
7. `npm run test:integration`.

- **Motivo:** cumple S-01-G4 (CI ejecuta los tests de producto) y prueba de verdad el adaptador de Prisma y el comando de migración.
- **Alternativas descartadas:**
  - Ampliar el job `harness`: mezcla tiempos y requisitos (servicio de base de datos, dependencias opcionales).
  - Una base de datos en memoria o un mock en CI: no prueba el adaptador real.
- **Riesgos:** `npm audit --audit-level=high` puede fallar con las dependencias nuevas. Si pasa, se elige otra versión o se consulta a la persona, sin bajar el nivel.

### D-52: Base de datos local con docker-compose

`docker-compose.yml` en la raíz, solo con el servicio `db`:

- La imagen es `postgres:16-alpine` fijada por digest `sha256`. El digest se obtiene en el apply.
- Usuario, contraseña y base salen de `.env` (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`).
- Tiene un volumen con nombre, un `healthcheck` con `pg_isready` y el puerto 5432 publicado solo en `127.0.0.1`.
- Dependabot añade el ecosistema `docker-compose` para proponer las actualizaciones del digest.

- **Motivo:** es lo que fija el stack (docker-compose solo con la base de datos). Fijar por digest sigue la misma regla que las actions fijadas por SHA.
- **Alternativas descartadas:** dejar la etiqueta `16` flotante, que podría cambiar de contenido sin que nadie lo decida.
- **Riesgos:** el digest envejece. Lo cubre Dependabot.

### D-53: MCP de Playwright para que el agente compruebe la interfaz en un navegador real

`@playwright/mcp` 0.0.86 entra como `devDependency` de la raíz, con versión exacta y en `package-lock.json`. Es el servidor MCP oficial de Playwright: deja que el agente abra la interfaz en un navegador, cambie el tamaño de la ventana, lea la página por su árbol de accesibilidad y haga capturas. Lo mantiene Microsoft (repositorio `microsoft/playwright-mcp`), tiene licencia Apache-2.0 y depende de `playwright` y `playwright-core` `1.66.0-alpha-2026-11-18`, que fija el propio paquete. Ninguno de los tres tiene scripts de instalación ni descarga navegadores. Comprobado con `npm view` el 2026-12-08: 0.0.86 es la versión `latest`.

- **Un único punto de entrada:** `scripts/playwright-mcp.mjs`, con el mismo patrón que `scripts/codegraph.mjs`. Ejecuta la copia de `node_modules`, nunca `npx` ni una instalación global, y si no está instalada falla con un mensaje que pide `npm ci`. Las opciones se fijan solo ahí:
  - `--browser msedge`: el Edge del sistema, sin descargar navegadores.
  - `--isolated`: el perfil vive en memoria, sin sesiones ni cookies de la persona.
  - `--allowed-origins`: solo `http://localhost:3000`, `http://127.0.0.1:3000`, `http://localhost:5173` y `http://127.0.0.1:5173` (la API, que en producción sirve también la interfaz, y el servidor de desarrollo de Vite).
  - `--output-dir .playwright-mcp/`, en la raíz del repositorio e ignorado por git.
  - Navegador visible, sin `--headless`, para que la persona vea lo que hace el agente.
- **Registro:** el servidor `playwright` se declara en `.mcp.json` (Claude Code), `.vscode/mcp.json` (GitHub Copilot) y `opencode.jsonc` (OpenCode), siempre a través del script.
- **Barreras:** `--allowed-origins` no es una barrera de seguridad, según su propia documentación: no cubre las redirecciones. Por eso hay además estas:
  - Un hook `PreToolUse` en `.claude/settings.json` para `mcp__playwright__.*` (`scripts/hooks/guard-browser.mjs`). Bloquea cualquier `url` que no sea `http(s)` sobre `localhost`, `127.0.0.1` o `[::1]`, incluidas las de `file://`, y siempre `browser_run_code_unsafe`. Esa herramienta ejecuta JavaScript arbitrario en el proceso Node del servidor y su documentación la describe como equivalente a ejecución remota de código. Para comprobar la interfaz bastan las demás herramientas (navegar, leer la página, pulsar, cambiar el tamaño, capturar y evaluar dentro de la página).
  - En OpenCode, una regla de `permissions` que deniega `playwright_browser_run_code_unsafe` (nombre `<servidor>_<herramienta>`). Su servidor se declara con `codemode: false`, como codegraph, para que las herramientas se expongan una a una y la regla se aplique.
- **Uso:** comprobar la interfaz durante el apply y el verify. Nunca sitios externos.

- **Motivo:** las tareas `[MANUAL]` de interfaz (G-06) necesitan un navegador real. La tarea 8.4 se comprobó primero con `playwright-core` instalado fuera del repositorio: funcionó, pero no quedó en el lockfile ni es reproducible por otra persona. Con el MCP la herramienta queda fijada por hash, con las mismas opciones para todos los agentes, y sus límites se comprueban en tests.
- **Alternativas descartadas:**
  - El navegador integrado de VS Code: sus herramientas de agente son solo de GitHub Copilot, y Claude Code no puede usarlas. Con Copilot sigue siendo una opción que funciona sin configurar nada.
  - Las extensiones de terceros que exponen el navegador integrado como MCP: dependen de APIs *proposed* de VS Code, que pueden cambiar o desaparecer en cualquier versión.
  - Claude in Chrome: usa el Chrome real de la persona, con sus sesiones abiertas.
  - `playwright-core` suelto fuera del repositorio: no queda en el lockfile y cada uno lo instala a su manera.
  - Para Copilot, una lista `tools` sin `browser_run_code_unsafe` en el formato nativo de `.mcp.json` en la raíz. Necesita un ajuste experimental de VS Code (`chat.mcp.workspaceRootConfig.enabled`) y añadiría a ese fichero, que es el de Claude Code, una clave que Claude Code no documenta.
- **Riesgos:**
  - **Copilot:** `.vscode/mcp.json` no tiene ninguna clave para excluir una herramienta de un servidor (comprobado en la documentación de VS Code el 2026-12-08), y el hook solo cubre los nombres de herramienta de Claude Code. Con Copilot, `browser_run_code_unsafe` queda disponible y depende de que la persona la desactive en el selector de herramientas. Lo dicen el comentario de `.vscode/mcp.json` y el `README.md`. `--allowed-origins` y `--isolated` sí se aplican a los tres agentes.
  - **Dependencia alfa:** `playwright` 1.66.0 es una versión alfa, porque así la fija el paquete. Solo la usa el agente, no el producto ni el CI.
  - **CI:** el CI instala unos 19 MB más en disco (sin navegadores).
  - **Evaluar dentro de la página:** `browser_evaluate` ejecuta código dentro de la página. Una navegación que provoque ese código no pasa por el hook, pero sus peticiones siguen limitadas por `--allowed-origins`.

### D-54: `npm run dev` arranca todo el entorno de desarrollo con un script propio

`npm run dev` ejecuta `scripts/dev.mjs`. Ese script solo usa módulos de Node (`node:child_process`, `node:fs`, `node:path` y `node:url`), sin dependencias nuevas. Los pasos van en este orden y se para en el primero que falla, con un mensaje en español que dice qué hacer:

1. **`.env`:** comprueba que existe en la raíz, sin leerlo. Si falta, pide crearlo a partir de `.env.example`.
2. **Docker:** `docker info`. Distingue entre Docker no instalado (no encuentra el ejecutable) y Docker no arrancado (el comando falla).
3. **Base de datos:** `docker compose up -d --wait db`. `--wait` espera a que el healthcheck de `docker-compose.yml` (`pg_isready`) diga que está sana, no un tiempo fijo. Si el contenedor queda `unhealthy`, compose falla. La versión de Compose instalada (v2.15) no tiene `--wait-timeout`, así que el límite lo ponen los reintentos del healthcheck (10 cada 5 s).
4. **Cliente de Prisma:** `npm run db:generate`. Es rápido, y sin él la API no arranca en un clon recién instalado.
5. **Migraciones:** `npm run db:migrate`, es decir, `prisma migrate deploy`. Aplica las migraciones que existen y nunca genera migraciones nuevas ni resetea la base de datos.
6. **Avisos previos al arranque:** un paso vacío. `add-installation-and-login` añadirá aquí el aviso de instalación pendiente (los dos responsables), que no la hace, solo la avisa.
7. **API e interfaz en paralelo:** `npm run dev -w src/backend` (`tsx watch`) y `npm run dev -w src/frontend` (Vite), las dos con recarga en caliente. Cada línea de salida lleva su prefijo, `[api]` o `[web]`.
   - Un solo Ctrl+C para las dos y termina.
   - Si una se para sola, el script para también la otra y termina con error.
   - Para que no queden procesos colgados, en Windows mata el árbol de procesos con `taskkill /T`. En Linux y macOS, cada servicio arranca en su propio grupo de procesos y se mata el grupo.

npm se lanza con el mismo Node y el `npm-cli.js` que ejecutan el script (`npm_execpath`), sin `shell`. Si el script se ejecuta sin npm, pide usar `npm run dev`. `dev:api` y `dev:web` se mantienen para arrancar cada parte por separado. `docker-compose.yml` sigue con solo la base de datos, como fija `config.yaml`.

- **Motivo:** hoy arrancar exige recordar cinco comandos y dos terminales. Un solo comando, que falla pronto y con un mensaje claro, quita esa fricción sin cambiar el stack.
- **Alternativas descartadas:**
  - **Todo en docker-compose** (API e interfaz en contenedores): en Windows, la recarga en caliente sobre volúmenes montados necesita *polling*, y los `node_modules` del contenedor son de Linux. Los binarios por plataforma (esbuild, Prisma) no sirven en los dos lados. Además, `config.yaml` fija que compose solo levanta la base de datos.
  - **`concurrently` o `npm-run-all`:** una dependencia nueva para lo que resuelven unas 200 líneas de `node:child_process` con sus tests.
  - **Esperar un tiempo fijo o sondear el puerto 5432:** que el puerto esté abierto no significa que PostgreSQL acepte conexiones. El healthcheck ya existe y `--wait` lo usa.
  - **`prisma migrate dev`:** puede generar migraciones y ofrecer resetear la base de datos. En el arranque diario solo se aplica lo que ya existe.
  - **Seguir con dos terminales:** funciona, pero cada persona repite los mismos pasos y los errores (Docker parado, `.env` ausente) aparecen tarde y mal explicados.
- **Riesgos:**
  - Matar árboles de procesos depende del sistema operativo. Está cubierto por tests con procesos simulados, y Ctrl+C se comprueba a mano en Windows (tarea `[MANUAL]`).
  - Sin `--wait-timeout`, una base de datos que no llega a sana tarda unos 50 s en dar el error. Es el límite de reintentos del healthcheck.

### Dependencias nuevas

Todas existen en npm con ese nombre exacto y esa versión (comprobado con `npm view` el 2026-12-08). Se instalan con versión exacta (`.npmrc` ya tiene `save-exact=true`). Todas tienen licencia MIT o Apache-2.0, permitidas por el dependency review.

| Paquete | Versión | Paquete npm | Para qué | Alternativa descartada | Mantenimiento | Licencia |
|---|---|---|---|---|---|---|
| `express` | 5.3.0 | backend | Servidor HTTP (stack) | Fastify (fuera del stack) | OpenJS Foundation, activo | MIT |
| `zod` | 4.6.7 | backend | Validar la configuración y, después, las entradas (stack) | Validación a mano | Activo | MIT |
| `@prisma/client` | 7.10.1 | backend | Cliente de base de datos (stack) | Driver `pg` directo (sin migraciones ni tipos) | Prisma, activo | Apache-2.0 |
| `@prisma/adapter-pg` | 7.10.1 | backend | Adaptador de driver que exige Prisma 7 para PostgreSQL | Ninguna en Prisma 7 | Prisma, activo | Apache-2.0 |
| `prisma` | 7.10.1 | backend (dev) | CLI: generar el cliente y migrar | — | Prisma, activo | Apache-2.0 |
| `typescript` | 7.0.2 | backend y frontend (dev) | Compilar y comprobar tipos (stack) | 6.0.3, la última línea en JavaScript: no hace falta la API JS del compilador, porque tsx, Vite y Vitest no la usan | Microsoft, activo | Apache-2.0 |
| `tsx` | 4.23.15 | backend (dev) | Ejecutar TypeScript en desarrollo y en los tests de proceso | `ts-node` (peor soporte de ESM); eliminación de tipos nativa (D-50) | Activo | MIT |
| `vitest` | 5.1.2 | backend y frontend (dev) | Tests (stack) | — | Activo | MIT |
| `supertest` | 7.3.2 | backend (dev) | Tests de endpoint sobre `createApp` sin abrir un puerto público | `fetch` contra un servidor arrancado a mano (más código en cada test) | Activo | MIT |
| `@types/express` | 5.0.6 | backend (dev) | Tipos de Express 5 | — | DefinitelyTyped | MIT |
| `@types/supertest` | 7.2.1 | backend (dev) | Tipos de supertest | — | DefinitelyTyped | MIT |
| `@types/node` | 24.19.4 | backend (dev) | Tipos de Node 24, la versión que se ejecuta | 26.x (tipos de APIs que Node 24 no tiene) | DefinitelyTyped | MIT |
| `react` | 19.3.1 | frontend | Interfaz (stack) | — | Meta, activo | MIT |
| `react-dom` | 19.3.1 | frontend | Renderizado en el navegador (stack) | — | Meta, activo | MIT |
| `vite` | 8.4.2 | frontend (dev) | Servidor de desarrollo, proxy y compilación (stack) | — | Activo | MIT |
| `@vitejs/plugin-react` | 6.3.1 | frontend (dev) | JSX y recarga en caliente en Vite 8 | — | Equipo de Vite | MIT |
| `@types/react` | 19.3.3 | frontend (dev) | Tipos de React | — | DefinitelyTyped | MIT |
| `@types/react-dom` | 19.3.0 | frontend (dev) | Tipos de React DOM | — | DefinitelyTyped | MIT |
| `@testing-library/react` | 16.3.3 | frontend (dev) | Tests de componentes por lo que ve el usuario | Tests de detalles de implementación | Activo | MIT |
| `@testing-library/dom` | 10.4.2 | frontend (dev) | Dependencia par obligatoria de la anterior | — | Activo | MIT |
| `jsdom` | 31.0.1 | frontend (dev) | DOM para Vitest | `happy-dom` (menos fiel al estándar) | Activo | MIT |
| `@playwright/mcp` | 0.0.86 | raíz (dev) | Que el agente compruebe la interfaz en un navegador real (D-53) | Navegador integrado de VS Code, extensiones de terceros, Claude in Chrome, `playwright-core` fuera del repositorio (D-53) | Microsoft, activo | Apache-2.0 |

`react-hook-form` y `@hookform/resolvers` (stack) no entran hasta el primer formulario.

| Override (raíz) | Versión | Motivo | Licencia |
|---|---|---|---|
| `effect` | 3.22.6 | Sustituye `effect@3.20.0`, que fija `@prisma/config` (de la CLI de Prisma) y tiene un ReDoS de severidad alta (ver D-47) | MIT |

### Puntos de test

| Comportamiento (spec) | Punto de test | Cómo se observa |
|---|---|---|
| Comprobación de disponibilidad | Servicio de aplicación `createCheckHealth` con un puerto falso | Devuelve `ok` si `ping` se resuelve y `unavailable` si se rechaza |
| Comprobación de disponibilidad | Endpoint, con supertest sobre `createApp` y un `checkHealth` falso | `200 { status: "ok" }` y `503 DATABASE_UNAVAILABLE`, sin datos internos en el cuerpo |
| Comprobación de disponibilidad | Integración (`npm run test:integration`) con `PrismaDatabaseHealthProbe` | Contra el PostgreSQL de docker o de CI, `ping` se resuelve. Contra un puerto cerrado, se rechaza antes del timeout. Falla, no se salta, si falta `DATABASE_URL` |
| Formato de error común | Endpoint | `404 NOT_FOUND` en una ruta y en un método desconocidos, y `400 VALIDATION_ERROR` con un JSON mal formado |
| Fallos inesperados sin detalles internos | Endpoint, con un `checkHealth` que lanza y un `logger` espía | `500 INTERNAL_ERROR` sin el mensaje original. El espía recibe el error con su traza |
| Interfaz desde el mismo origen | Endpoint, con un `webDistDir` temporal que tiene `index.html` y un recurso | `/` y `/gastos/nuevo` devuelven el HTML, y `/api/v1/pantalla` devuelve el 404 JSON |
| Zona horaria y configuración obligatoria | `loadConfig` (función pura) | Valor por defecto, zona válida, zona no válida, `DATABASE_URL` ausente o mal formada sin su valor en el mensaje, `PORT` no válido |
| Zona horaria y configuración obligatoria | Proceso: lanzar `tsx main.ts` desde `src/backend/` con un entorno controlado | Código de salida 1 y `stderr` con la variable. Con una configuración válida y `PORT=0`, la línea de arranque con la zona |
| Pantalla de disponibilidad | Componente `App` con Testing Library, jsdom y `fetch` simulado | Los dos mensajes, para `200`, `503` y un error de red |
| Pantalla en móvil y escritorio | `[MANUAL]` | Se comprueba a 360 px y en escritorio. Lo hace la persona, o el agente con el MCP de Playwright (D-53) si la persona lo autoriza; la evidencia queda en `VALIDATION.md` |
| `npm run dev` (D-54) | Tests del harness: `scripts/dev.test.mjs`, con comprobaciones de existencia y procesos simulados | Orden de los pasos, mensajes de error (`.env`, Docker no instalado o no arrancado, base de datos no sana, migración fallida), `--wait`, `migrate deploy` (nunca `migrate dev`), prefijos por línea, parar uno para el otro y Ctrl+C para los dos. Además, la ejecución real del comando y una tarea `[MANUAL]` para Ctrl+C |
| Límites del MCP de Playwright (D-53) | Tests del harness: `scripts/hooks/hooks.test.mjs` y `scripts/playwright-mcp.test.mjs` | El hook bloquea las URL no locales, `file://` y `browser_run_code_unsafe`, y `settings.json` lo aplica a `mcp__playwright__.*`. El script fija `msedge`, `--isolated`, orígenes locales y la carpeta de salida, sin `--headless`. Los tres agentes registran el servidor a través del script, y OpenCode deniega `browser_run_code_unsafe` |

**Permisos (regla 6.6 y G-04).** `GET /api/v1/health` es pública por diseño. La spec incluye el escenario sin sesión, y no hay rol ni autor que restringir. Las comprobaciones de `401` y `403` empiezan con la sesión, en `add-installation-and-login`.

**Determinismo.** Ningún test de este change lee el reloj. Los tests unitarios y de endpoint no usan red externa, porque supertest escucha en `localhost`. Los de proceso no conectan con la base de datos, porque la configuración se valida antes.

### Comandos de producto

Todos se ejecutan desde la raíz y se documentan en `AGENTS.md` (*Commands*) y en el `README.md`.

| Comando | Qué hace |
|---|---|
| `npm run dev` | La forma normal de arrancar en desarrollo (D-54): base de datos sana, cliente de Prisma, migraciones pendientes, y la API y la interfaz en paralelo con recarga en caliente |
| `npm run db:up` | Arranca PostgreSQL con docker-compose |
| `npm run db:generate` | Genera el cliente de Prisma |
| `npm run db:migrate` | Aplica las migraciones (`prisma migrate deploy`) |
| `npm run db:migrate:dev -- --name <nombre>` | Crea una migración nueva (`prisma migrate dev`) |
| `npm run dev:api` / `npm run dev:web` | Backend y frontend en desarrollo (dos terminales) |
| `npm run build` | Compila los dos paquetes |
| `npm start` | Arranca en producción: la API sirve la interfaz compilada |
| `npm run typecheck` | Comprueba los tipos de los dos paquetes |
| `npm test` | Tests unitarios, de endpoint, de proceso y de componentes (sin base de datos) |
| `npm run test:integration` | Tests contra PostgreSQL (necesita `DATABASE_URL`) |

## Risks / Trade-offs

- [El cambio toca el harness (CI, `check:deps`, gate y lefthook) en una PR de producto] → Son rutas de `CODEOWNERS`. Cada cambio de harness tiene sus tests en `scripts/` y se describe en la PR.
- [La etiqueta `latest` de Prisma es una versión candidata] → Se fija 7.10.1. Dependabot no propone versiones previas mientras la actual sea estable.
- [Los tests de proceso son más lentos y pueden ser frágiles] → Usan `PORT=0`, esperan a la línea de arranque con un timeout generoso y matan el proceso al terminar.
- [Una ruta de respaldo de la interfaz mal colocada tapa los 404 de la API] → Escenario específico en la spec y test de endpoint.
- [Las credenciales de prueba de CI en el workflow parecen secretos] → Solo existen dentro del job y no dan acceso a nada fuera de él. Si gitleaks las marca, se documentan con su motivo en la allowlist en lugar de esconderlas.
- [La instalación sin `--omit=optional` en el job de producto descarga más] → Es necesaria para los binarios de Vite y esbuild. El job `harness` no cambia.
- [Con GitHub Copilot, `browser_run_code_unsafe` del MCP de Playwright queda disponible] → No hay forma de excluirla desde el repositorio (D-53). La persona la desactiva en el selector de herramientas; lo dicen el `README.md` y el comentario de `.vscode/mcp.json`.

## Migration Plan

No hay datos ni despliegue previos. La vuelta atrás es revertir la PR.

## Open Questions

Ninguna. Los tres huecos de las fuentes se resolvieron con la persona antes de la propuesta: la capacidad `platform`, `GET /api/v1/health` en el contrato y la rama desde `main`.

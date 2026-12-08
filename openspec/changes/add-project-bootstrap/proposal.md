# Proposal

## Why

Avanza el slice **S-01: Instalar y entrar** (issue #8) de [`03-slices.md`](../../../docs/initiatives/expense-tracker-mvp/03-slices.md). Su sub-issue es #19.

Hoy el repositorio solo tiene el harness: no hay aplicación que arrancar, ni base de datos, ni pantalla que abrir en el móvil. Ningún change de producto puede empezar, porque todos necesitan un servidor que responda, una interfaz que lo muestre y una forma única de arrancar, testear y migrar. Este change monta esa base con el flujo más fino de punta a punta: quien abre la aplicación, desde el ordenador o desde el móvil, ve si el servicio está disponible. Si la instalación está mal configurada (por ejemplo, con una zona horaria que no existe), la aplicación no arranca, en lugar de calcular mal las fechas en silencio (RK-12). Así, los changes siguientes del slice (`add-installation-and-login`, `add-password-change`) solo añaden comportamiento.

## What Changes

- **Proyecto de producto** con todo el código bajo `src/`, en dos paquetes: `src/backend/` (API Express con las capas `domain`, `application`, `infrastructure` y `api` directamente dentro) y `src/frontend/` (React con Vite). Incluye una base de datos PostgreSQL 16 local con docker-compose y la configuración leída de variables de entorno, con un `.env.example` sin valores reales.
- **Comprobación de disponibilidad:** una ruta pública que dice si el servicio y su base de datos responden, y una primera pantalla que lo muestra y se usa igual en un móvil de 360 px y en el escritorio.
- **Formato de error común (D-37)** para toda la API: una ruta desconocida, un cuerpo JSON mal formado o un fallo inesperado responden con `{ error: { code, message, details } }`, mensajes en español y sin revelar detalles internos.
- **Mismo origen (D-30):** en producción, el propio servidor entrega la interfaz y la API.
- **Arranque seguro (D-29, RK-12):** la zona horaria de la instalación se configura por variable de entorno y vale `Europe/Madrid` por defecto. Si falta una variable obligatoria o la zona no es válida, la aplicación no arranca y dice qué variable falla, sin imprimir ningún secreto.
- **Comandos de producto** para arrancar, testear y migrar, documentados en `AGENTS.md` y en el `README.md`. El comando de instalación llega en `add-installation-and-login`.
- **Un único comando de desarrollo, `npm run dev` (D-54)**, la forma normal de arrancar:
  - Levanta la base de datos y espera a que su healthcheck diga que está sana.
  - Aplica las migraciones que existan, sin crear ninguna.
  - Arranca la API y la interfaz en paralelo, con recarga en caliente y la salida de cada una con su prefijo, y un solo Ctrl+C para las dos.
  - Si falta el `.env`, si Docker no está arrancado o si falla una migración, se para con un mensaje claro.
  - `docker-compose.yml` sigue levantando solo la base de datos.
- **CI** añade un job de producto: compila, aplica las migraciones sobre un PostgreSQL 16 y ejecuta los tests de producto.
- **Harness adaptado a la estructura de producto:**
  - Una comprobación automática de las reglas de capas (G-03) dentro de `npm run check`.
  - `check:deps` también revisa `src/backend/package.json` y `src/frontend/package.json`.
  - Las rutas de producción del gate SDD pasan a ser `src/`.
  - **MCP de Playwright** (D-53), fijado en el lockfile, para que el agente compruebe la interfaz en un navegador real (Edge, visible) durante el apply y el verify. Se registra en los tres agentes y solo puede abrir orígenes locales: lo garantiza un hook, que también bloquea la herramienta que ejecuta código arbitrario.
- **Documentos de la iniciativa** (aprobado por la persona antes de esta propuesta):
  - `02-solution.md`, sección 4.1: se añaden `GET /api/v1/health` y los errores comunes `404 NOT_FOUND`, `500 INTERNAL_ERROR` y `503 DATABASE_UNAVAILABLE`.
  - `02-solution.md`, regla 6.4: se añade la capacidad `platform`.
- **Rutas de las capas en las fuentes de verdad** (decidido por la persona al fijar la estructura): las reglas de arquitectura de `openspec/config.yaml`, el diagrama de la sección 1 y G-03 de `02-solution.md` pasan de `src/domain`… a `src/backend/domain`…

### Endpoints `/api/v1`

| Método | Ruta | Cambio | Quién puede llamarla |
|---|---|---|---|
| GET | `/api/v1/health` | Nuevo. `200` si el servicio y la base de datos responden, `503 DATABASE_UNAVAILABLE` si la base de datos no responde. | Cualquiera, sin sesión. No devuelve datos del equipo. |
| (cualquiera) | Ruta desconocida bajo `/api/v1` | Nuevo comportamiento común: `404 NOT_FOUND` con el formato de D-37. | Cualquiera. |

## Capabilities

### New Capabilities

- `platform`: lo transversal a toda la aplicación y ajeno al dominio de gastos. Es decir, la comprobación de disponibilidad, el formato de error común, la validación de la configuración al arrancar y la entrega de la interfaz desde el mismo origen que la API.

### Modified Capabilities

Ninguna. `openspec/specs/` está vacío.

## Out of scope

- El comando de instalación, las cuentas, el inicio de sesión y la cookie de sesión: van en `add-installation-and-login`.
- El cambio de contraseña y la contraseña temporal: van en `add-password-change`.
- Cualquier modelo de datos (`User`, `Session`, `Installation`…) y, por tanto, cualquier migración: llegan con el primer change que los usa.
- El reloj inyectable y las reglas de fecha: llegan con la primera regla que lee «hoy» (el mes de inicio, en `add-installation-and-login`). Este change solo valida y deja disponible la zona horaria configurada.
- Despliegue a un entorno real, HTTPS y cabeceras de seguridad (CSP y similares).
- Formularios (react-hook-form y su resolver de Zod): entran con el primer formulario.
- El aviso de `npm run dev` cuando la instalación (los dos responsables) aún no está hecha: entra en `add-installation-and-login`, con el comando y las tablas que permiten comprobarlo. Este change deja el sitio preparado en `scripts/dev.mjs` (D-54).

## Impact

- **Código nuevo:** `src/backend/`, `src/frontend/`, `docker-compose.yml` y `.env.example`. El `package.json` raíz declara los dos paquetes y los comandos de producto.
- **Dependencias nuevas** (versión exacta, justificadas en `design.md`): Express, Zod, Prisma con su cliente y su adaptador de PostgreSQL, React, Vite, Vitest, Testing Library, jsdom, supertest, tsx, TypeScript y sus tipos, y en la raíz `@playwright/mcp` (solo para el agente).
- **Harness:** `.github/workflows/ci.yml`, `scripts/check_pinned_deps.mjs` y sus tests, un script nuevo de reglas de capas con sus tests, `scripts/sdd-gate.config.json`, `lefthook.yml` y `package.json`. Para el MCP de Playwright: `scripts/playwright-mcp.mjs` con sus tests, un hook nuevo (`scripts/hooks/guard-browser.mjs`) con sus tests en `scripts/hooks/hooks.test.mjs`, `.claude/settings.json`, `.mcp.json`, `.vscode/mcp.json`, `opencode.jsonc` y `.gitignore`. Para `npm run dev`: `scripts/dev.mjs` con sus tests en `scripts/dev.test.mjs`. Todos son rutas de `CODEOWNERS`.
- **Documentación y fuentes de verdad:** `AGENTS.md` (sección *Commands*), `README.md` (cómo levantar la app), `openspec/config.yaml` (rutas de las capas), `02-solution.md` (secciones 1, 4.1, 6.4 y G-03) y, al archivar, la tabla de progreso de `03-slices.md`.
- **Base de datos:** ningún cambio de esquema ni migración.

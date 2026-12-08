# Tasks

## 1. Contrato y estructura de paquetes

- [x] 1.1 Actualizar las fuentes de verdad con lo aprobado por la persona, antes de escribir código (regla 6.7):
  - `docs/initiatives/expense-tracker-mvp/02-solution.md`, sección 4.1: añadir la tabla «Plataforma» con `GET /api/v1/health` y los errores comunes `404 NOT_FOUND`, `500 INTERNAL_ERROR` y `503 DATABASE_UNAVAILABLE`.
  - Regla 6.4: añadir la capacidad `platform`.
  - Diagrama de la sección 1 y G-03: las capas pasan a `src/backend/api`, `src/backend/application`, `src/backend/domain` y `src/backend/infrastructure`.
  - `openspec/config.yaml`, *ARCHITECTURE RULES*: las rutas `src/domain`, `src/application`, `src/infrastructure` y `src/api` pasan a `src/backend/…` (D-42).

  Verificar: el diff solo toca esas secciones y `npm run check` pasa.
- [x] 1.2 Crear el esqueleto de paquetes con la estructura de D-42:
  - `"workspaces": ["src/backend", "src/frontend"]` en el `package.json` raíz.
  - `src/backend/package.json` y `src/frontend/package.json` (`"type": "module"`, `"private": true`, sin dependencias todavía).
  - Un `tsconfig.json` estricto en cada paquete.
  - `src/backend/infrastructure/prisma/generated/` en `.gitignore` (`dist/` ya está ignorado).

  Verificar: `npm install` termina sin errores y `package-lock.json` lista los dos paquetes.
- [x] 1.3 RED: añadir a `scripts/check_pinned_deps.test.mjs` los casos de los paquetes. Un rango `^` en `src/backend/package.json` o en `src/frontend/package.json` se detecta, y un paquete declarado en `workspaces` sin `package.json` se informa. Verificar: `npm run test:harness` falla en los casos nuevos.
- [x] 1.4 GREEN: ampliar `scripts/check_pinned_deps.mjs` para que lea los `package.json` de los paquetes declarados en `workspaces`. Verificar: `npm run test:harness` y `npm run check:deps` pasan.
- [x] 1.5 Instalar las dependencias de la tabla de `design.md` con versión exacta en su paquete (`npm install -w src/backend …`, `npm install -w src/frontend …`). Verificar: `npm run check:deps` pasa, `npm audit --audit-level=high` no informa de nada y ningún `package.json` tiene `^` ni `~`.
- [x] 1.6 Cambiar `productionPaths` de `scripts/sdd-gate.config.json` a `["src/"]` y actualizar su `$comment`. Verificar: `npm run test:harness` pasa.

## 2. Reglas de capas en el harness

- [x] 2.1 RED: escribir `scripts/check_layers.test.mjs` (`node:test`). Debe cubrir:
  - Las cuatro formas de importar: `import … from`, `export … from`, `import "…"` e `import("…")`, más `import type`.
  - Cada fila prohibida de la tabla de D-48 y los casos permitidos: infrastructure importa domain, api importa application, y `main.ts` y `test/` importan todo.
  - Que se ignoran `generated/` y `node_modules/`.

  Verificar: los tests fallan porque el script no existe.
- [x] 2.2 GREEN: escribir `scripts/check_layers.mjs`, añadir `check:layers` a `package.json` y a `npm run check`, y una entrada en `lefthook.yml` con el glob `src/backend/**`. Verificar: `npm run test:harness` y `npm run check` pasan.

## 3. Comprobación de disponibilidad (domain, application, api)

Las rutas de los grupos 3 a 7 son relativas a `src/backend/`, y sus tests van en `src/backend/test/`.

- [x] 3.1 RED: tests de `createCheckHealth` con un puerto falso: devuelve `ok` si `ping` se resuelve y `unavailable` si se rechaza, sin propagar el error. Verificar: `npm test -w src/backend` falla.
- [x] 3.2 GREEN: escribir la interfaz `DatabaseHealthProbe` en `domain/health.ts` y `createCheckHealth` en `application/check-health.ts`. Verificar: los tests de 3.1 pasan y `npm run check:layers` pasa.
- [x] 3.3 RED: tests de endpoint con supertest sobre `createApp({ checkHealth, logger })`, para los escenarios «Servicio y base de datos disponibles» y «Base de datos caída». Comprueban el cuerpo exacto de `200`, el `503 DATABASE_UNAVAILABLE` con el formato común y que no aparece ningún dato interno. Verificar: los tests fallan.
- [x] 3.4 GREEN: escribir `api/app.ts` (`createApp`), `api/errors.ts` (`ErrorCode`, `sendError`) y la ruta `GET /api/v1/health`. Verificar: los tests de 3.3 pasan.

## 4. Formato de error común y fallos inesperados

- [x] 4.1 RED: tests de endpoint para estos escenarios:
  - «Ruta desconocida».
  - «Método no soportado en una ruta existente».
  - «Cuerpo JSON mal formado».
  - «Error no previsto en una ruta», con un `checkHealth` que lanza un error que contiene `postgres://usuario:clave@db`.
  - «El detalle queda en el registro del servidor», con un `logger` espía.

  Verificar: los tests fallan.
- [x] 4.2 GREEN: añadir a `createApp` el manejador de 404 de `/api/v1`, el manejador de errores (`entity.parse.failed` a `400`, el resto a `500` con `logger.error`), la interfaz `Logger` y `app.disable("x-powered-by")`. Verificar: los tests de 4.1 y de 3.3 pasan.
- [x] 4.3 REFACTOR: revisar `createApp` y `errors.ts` (nombres, duplicación, mensajes en español) sin cambiar el comportamiento. Verificar: `npm test -w src/backend` y `npm run check:layers` siguen en verde.

## 5. Configuración y arranque

- [x] 5.1 RED: tests unitarios de `loadConfig`. Cubren:
  - Zona horaria: sin `APP_TIMEZONE` devuelve `Europe/Madrid`, con `Atlantic/Canary` se acepta y con `Europa/Madriz` se rechaza nombrando `APP_TIMEZONE`.
  - `DATABASE_URL` ausente.
  - `DATABASE_URL=clave-secreta-123` rechazada sin el valor en el mensaje.
  - `PORT=ochenta` rechazado.
  - `PORT=0` aceptado.
  - `WEB_DIST_DIR` por defecto solo con `NODE_ENV=production`.

  Verificar: los tests fallan.
- [x] 5.2 GREEN: escribir `infrastructure/config/load-config.ts` con Zod y `ConfigError`, con mensajes en español que nunca incluyen valores (D-44). Verificar: los tests de 5.1 pasan.
- [x] 5.3 RED: tests de proceso que lanzan `tsx main.ts` con un entorno controlado y sin `.env`. Cubren:
  - Zona no válida, `DATABASE_URL` ausente, `DATABASE_URL` mal formada y `PORT` no válido: código de salida 1, la variable en `stderr` y ningún valor secreto.
  - Configuración válida con `PORT=0`, con y sin `APP_TIMEZONE=Atlantic/Canary`: la línea de arranque con la zona. Después se mata el proceso.

  Verificar: los tests fallan.
- [x] 5.4 GREEN: escribir `main.ts` como raíz de composición. Carga la configuración, escribe `ConfigError` por `stderr` y sale con 1, construye `createApp` y escucha con la línea de arranque. Añadir a `src/backend/package.json` los scripts `dev` (`tsx watch` con `--env-file-if-exists=../../.env`), `build` (`tsc`, sin `test/`), `start` y `test`. De momento, `main.ts` usa un `checkHealth` que siempre devuelve `unavailable`, hasta el grupo 6. Verificar: los tests de 5.3 pasan y `npm run build -w src/backend` compila sin errores en `src/backend/dist/`.

## 6. Prisma y base de datos local

- [x] 6.1 Añadir lo necesario para la base de datos local:
  - `docker-compose.yml` con el servicio `db` (D-52). Imagen `postgres:16-alpine` fijada por digest; el digest se obtiene con `docker buildx imagetools inspect postgres:16-alpine`.
  - `.env.example`, solo con claves y valores de ejemplo no secretos: `DATABASE_URL`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `PORT`, `APP_TIMEZONE`.
  - El ecosistema `docker-compose` en `.github/dependabot.yml`.

  Verificar: `docker compose --env-file .env.example config` no da errores.
- [x] 6.2 [MANUAL] La persona crea `.env` en la raíz a partir de `.env.example`, con su propia contraseña, y ejecuta `docker compose up -d db`. El agente nunca lee ni escribe `.env`. Verificar: `docker compose ps` muestra `db` como `healthy`.
- [x] 6.3 Escribir `prisma/schema.prisma` (generador `prisma-client` ESM con salida en `infrastructure/prisma/generated/` y fuente `postgresql`, sin modelos) y `prisma.config.ts` (D-47). Añadir los scripts `db:generate`, `db:migrate` (`prisma migrate deploy`) y `db:migrate:dev` en `src/backend/package.json`. Verificar: `npm run db:generate -w src/backend` genera el cliente, `git status` no lo muestra y `npm run db:migrate -w src/backend` termina sin errores contra la base de datos local.
- [x] 6.4 RED: test de integración de `PrismaDatabaseHealthProbe` en un proyecto de Vitest aparte (`test:integration`):
  - Contra `DATABASE_URL`, `ping` se resuelve.
  - Contra `postgresql://x:y@127.0.0.1:1/z`, se rechaza en menos de 5 s.
  - Si falta `DATABASE_URL`, el test falla, no se salta.

  Verificar: `npm run test:integration -w src/backend` falla porque el adaptador no existe.
- [x] 6.5 GREEN: escribir `infrastructure/prisma/` (cliente con `@prisma/adapter-pg` y `connectionTimeoutMillis: 3000`, y `PrismaDatabaseHealthProbe`) y cablearlo en `main.ts` en lugar del `checkHealth` provisional. Verificar: `npm run test:integration -w src/backend` pasa, `npm test -w src/backend` sigue en verde y `npm run check:layers` pasa.

## 7. Interfaz desde el mismo origen

- [x] 7.1 RED: tests de endpoint con un `webDistDir` temporal que contiene `index.html` y `assets/app.js`. Cubren los escenarios «Abrir la aplicación», «Recargar una pantalla de la interfaz» y «Una ruta de la API desconocida no devuelve la interfaz», y además que `assets/app.js` se sirve tal cual. Verificar: los tests fallan.
- [x] 7.2 GREEN: si recibe `webDistDir`, `createApp` monta `express.static` y la respuesta con `index.html` para los `GET` fuera de `/api/`, después del 404 de `/api/v1` (D-46). `main.ts` le pasa `config.webDistDir`. Verificar: los tests de 7.1 y todos los de `src/backend` pasan.

## 8. Pantalla de disponibilidad (frontend)

Las rutas de este grupo son relativas a `src/frontend/`, y sus tests van en `src/frontend/test/`.

- [x] 8.1 Montar el frontend con Vite:
  - `index.html` con `meta viewport`, que carga `app/main.tsx`.
  - `vite.config.ts` con `@vitejs/plugin-react`, el proxy de `/api` a `http://localhost:3000` y Vitest con entorno `jsdom`.
  - `app/main.tsx` y los scripts `dev`, `build`, `typecheck` y `test` en `src/frontend/package.json`.

  Verificar: `npm run build -w src/frontend` genera `src/frontend/dist/index.html`.
- [x] 8.2 RED: tests de `App` con Testing Library y `fetch` simulado. Cubren los escenarios «Servicio disponible» (`200`), «Servicio no disponible» (`503`) y «Sin respuesta del servidor» (`fetch` rechaza), con los textos exactos de la spec. Verificar: `npm test -w src/frontend` falla.
- [x] 8.3 GREEN: escribir `app/api/client.ts` (único punto de llamada a la API), `app/App.tsx` y el CSS pensado primero para el móvil, sin anchos fijos (D-49). Verificar: los tests de 8.2 pasan y `npm run typecheck -w src/frontend` no da errores.
- [x] 8.4 [MANUAL] La persona comprueba la pantalla con la aplicación arrancada. Con `npm run build` y `npm start` y la base de datos levantada, ve «El servicio está disponible» en un navegador a 360 px y en escritorio, sin desplazamiento horizontal. Con la base de datos parada (`docker compose stop db`), al recargar ve el mensaje de no disponible. También abre `/gastos/nuevo` y obtiene la misma página. Verificar: lo comprobado en cada dispositivo queda anotado para `VALIDATION.md`.

## 9. Comandos, CI y documentación

- [x] 9.1 Añadir al `package.json` raíz los comandos de producto de la tabla de `design.md`, que delegan en los paquetes con `-w`:
  - `db:up`, `db:generate`, `db:migrate`, `db:migrate:dev`.
  - `dev:api`, `dev:web`.
  - `build`, `start`, `typecheck`.
  - `test`, `test:integration`.

  Verificar: cada comando se ejecuta desde la raíz con el resultado esperado.
- [ ] 9.2 Añadir el job `product` a `.github/workflows/ci.yml` (D-51):
  - Servicio `postgres:16` con credenciales de prueba declaradas en el job.
  - `npm ci --ignore-scripts` y, después, `db:generate`, `typecheck`, `build`, `db:migrate`, `test` y `test:integration`.
  - Mismas actions fijadas por SHA y `permissions: contents: read`.

  Verificar: el YAML es válido, gitleaks no marca el workflow en el pre-commit y el job queda en verde en la PR.
- [x] 9.3 Documentar los comandos de producto en `AGENTS.md` (sección *Commands*, en inglés, en lugar de la frase «There is no product code yet») y en `README.md` (cómo levantar la app, en español: crear `.env` desde `.env.example`, `db:up`, `db:generate`, `db:migrate`, `dev:api` y `dev:web`). Verificar: los comandos documentados se ejecutan tal como están escritos.

## 10. MCP de Playwright para comprobar la interfaz (D-53)

- [x] 10.1 RED: tests del hook en `scripts/hooks/hooks.test.mjs`, con las formas de payload de Claude Code y de Copilot:
  - Bloquea `browser_navigate` a `https://example.com`, a `file:///…`, a `http://localhost@evil.example`, a `http://localhost.evil.example` y a `javascript:`, y `browser_tabs` con una `url` externa.
  - Bloquea `browser_run_code_unsafe` siempre, aunque solo toque `localhost`.
  - Permite `http://localhost:3000/`, `http://127.0.0.1:5173/gastos/nuevo`, `http://[::1]:3000/`, `about:blank` y las herramientas sin `url` (`browser_snapshot`, `browser_resize`).
  - Test de `settings.json`: `guard-browser.mjs` se ejecuta para `mcp__playwright__browser_navigate`, `mcp__playwright__browser_tabs` y `mcp__playwright__browser_run_code_unsafe`.

  Verificar: `npm run test:harness` falla en los casos nuevos.
- [x] 10.2 GREEN: escribir `scripts/hooks/guard-browser.mjs` y añadir a `.claude/settings.json` la entrada `PreToolUse` con el matcher `mcp__playwright__.*`. Verificar: `npm run test:harness` pasa.
- [x] 10.3 Instalar `@playwright/mcp` 0.0.86 como `devDependency` de la raíz, con versión exacta. Verificar: `npm run check:deps` pasa, `npm audit --audit-level=high` no informa de nada y `package-lock.json` fija `@playwright/mcp`, `playwright` y `playwright-core`.
- [x] 10.4 RED: `scripts/playwright-mcp.test.mjs` (`node:test`). Comprueba:
  - Que las opciones del servidor llevan `--browser msedge`, `--isolated`, `--output-dir` hacia `.playwright-mcp` y un `--allowed-origins` con solo orígenes `http` locales, sin `--headless`.
  - Que `.mcp.json`, `.vscode/mcp.json` y `opencode.jsonc` registran `playwright` a través de `scripts/playwright-mcp.mjs`, sin `npx` ni el paquete directo.
  - Que `opencode.jsonc` deniega `playwright_browser_run_code_unsafe`.
  - Que `.gitignore` ignora `.playwright-mcp/`.

  Verificar: los tests fallan.
- [x] 10.5 GREEN: escribir `scripts/playwright-mcp.mjs` con el patrón de `scripts/codegraph.mjs`. Registrar el servidor en los tres ficheros de MCP, con un comentario en `.vscode/mcp.json` que avise del riesgo con Copilot, y añadir `.playwright-mcp/` a `.gitignore`. Verificar: los tests de 10.4 pasan y `node scripts/playwright-mcp.mjs --help` muestra la ayuda de la versión fijada.
- [x] 10.6 Documentar el MCP en `AGENTS.md` (cuándo usarlo: comprobar la interfaz durante el apply y el verify, nunca sitios externos) y en la sección *Requisitos* del `README.md` (qué hace, que con GitHub Copilot el navegador integrado de VS Code ya funciona sin configurar nada y que con Copilot hay que desactivar `browser_run_code_unsafe` en el selector de herramientas). Verificar: `npm run check` pasa.
- [x] 10.7 Con el servidor cargado, repetir con el MCP el recorrido de la tarea 8.4 en móvil (360 px) y escritorio, con la base de datos levantada y parada, en `/` y `/gastos/nuevo`. Actualizar `VALIDATION.md` con lo que de verdad se ejecutó y quitar la mención a `playwright-core` externo. Verificar: el recorrido no da fallos y `VALIDATION.md` lo refleja.

## 11. Comando único de desarrollo: `npm run dev` (D-54)

- [x] 11.1 RED: `scripts/dev.test.mjs` (`node:test`), con comprobaciones de existencia y procesos simulados. Comprueba:
  - Sin `.env`, se para con un mensaje que nombra `.env` y `.env.example` antes de llamar a Docker, y nunca lee el archivo.
  - Si `docker` no existe, avisa de que Docker no está instalado. Si `docker info` falla, avisa de que no está arrancado.
  - La base de datos se levanta con `docker compose up -d --wait db`, sin esperas fijas. Si falla, da un mensaje que remite al healthcheck y a `docker compose logs db`, y no arranca nada más.
  - Después ejecuta `db:generate` y `db:migrate`. Si falla una migración, da un mensaje claro y no arranca los servidores. `db:migrate` del backend es `prisma migrate deploy`, y `dev.mjs` nunca llama a `db:migrate:dev`.
  - La API y la interfaz arrancan en paralelo, y cada línea lleva el prefijo `[api]` o `[web]`, también cuando una línea llega partida en dos trozos.
  - Si un servicio se para, se para el otro y el código de salida es distinto de cero. Un SIGINT (Ctrl+C) para los dos y sale con 0.
  - `dev.mjs` solo importa módulos `node:`, el `package.json` raíz tiene `"dev": "node scripts/dev.mjs"` y `docker-compose.yml` solo declara el servicio `db`.
  - Sin `npm_execpath` (ejecutado sin npm), pide usar `npm run dev` y sale con 1 (test de proceso).

  Verificar: `npm run test:harness` falla en los casos nuevos.
- [x] 11.2 GREEN: escribir `scripts/dev.mjs` y añadir `"dev"` al `package.json` raíz. Dejar el paso vacío de avisos previos al arranque, con un comentario que remite a `add-installation-and-login`. Verificar: `npm run test:harness` pasa.
- [x] 11.3 Ejecutar `npm run dev` de verdad, con la base de datos de la persona. Comprobar:
  - Que espera a que la base de datos esté sana y aplica las migraciones.
  - Que aparecen `[api]` y `[web]`.
  - Que `GET http://localhost:5173/api/v1/health` responde `200` a través del proxy.
  - Que al tocar un fichero del backend y otro de la interfaz se recargan.
  - Que, si se para la API, el script para la interfaz y termina, sin dejar procesos en los puertos 3000 y 5173.

  Verificar: lo observado queda anotado para `VALIDATION.md`.
- [x] 11.4 Documentar `npm run dev` en `AGENTS.md` (*Commands*) y en el `README.md` como la forma normal de arrancar, manteniendo los pasos por separado como alternativa. Verificar: `npm run check` pasa.
- [x] 11.5 [MANUAL] La persona ejecuta `npm run dev` en su terminal y lo para con un solo Ctrl+C. Verificar: las dos partes se paran y no queda nada escuchando en los puertos 3000 ni 5173.
- [x] 11.6 Añadir al cuerpo del sub-issue de `add-installation-and-login`, a través del MCP de GitHub, que ese change incluye el aviso de instalación pendiente en `npm run dev` (D-54). Verificar: el sub-issue lo menciona.

## 12. Validación

- [x] 12.1 Ejecutar la suite completa y guardar la salida para `VALIDATION.md`: `npm run check`, `npm run typecheck`, `npm run build`, `npm test`, `npm run test:integration` y `openspec validate add-project-bootstrap --strict`. Revisar el diff contra G-03. Verificar: todo en verde y una fila por escenario de `specs/platform/spec.md`, con su test.
- [x] 12.2 Redactar `openspec/changes/add-project-bootstrap/VALIDATION.md` a partir de `docs/templates/VALIDATION.md`, con las secciones 1 a 8 rellenas solo con lo que de verdad se ejecutó. Incluye los escenarios, el gate común aplicable (G-01, G-02, G-03, G-06; G-04 y G-08 no aplican, con su motivo) y la parte de S-01-G4 que cubre este change (arrancar, testear y migrar; el comando de instalación llega en `add-installation-and-login`). La sección 9 (firma) queda vacía.
- [x] [MANUAL] Validación registrada en VALIDATION.md y firmada por la persona responsable

## Workflow follow-up

- Archivar el change cuando `VALIDATION.md` esté firmado y comprobar que `openspec/specs/platform/spec.md` queda sincronizado.
- Al archivar, actualizar la fila de S-01 en la tabla de progreso de `03-slices.md`. El slice sigue abierto, porque quedan `add-installation-and-login` y `add-password-change`.
- La PR dice `Closes #19`. No cierra #8, porque no es el último change del slice.

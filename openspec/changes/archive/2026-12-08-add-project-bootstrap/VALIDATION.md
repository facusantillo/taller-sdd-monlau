# Validación: `add-project-bootstrap`

Registro descriptivo de lo que se ejecutó para validar el change. Las secciones 1 a 8 las redactó el agente solo con lo que de verdad ejecutó. La sección 9 es de la persona.

## 1. Qué se ejecutó

- **Commit validado:** `950c272` en `feat/add-project-bootstrap`, sobre `be6bf61`. Es el árbol de trabajo validado tal cual: la suite completa se ejecutó justo antes del commit, sin cambios de código entre medias, y gitleaks no encuentra secretos en él. Desde entonces solo han cambiado `tasks.md`, este archivo y tres frases de `design.md` tras el verify, sin cambios de código. Esas frases documentan `production.env` en D-50, la imagen `postgres:16-alpine` en D-51 y el tamaño de `scripts/dev.mjs` en D-54.
- **Entorno:** equipo local Windows 11, Node 24. PostgreSQL 16 en un contenedor Docker desechable (`postgres:16-alpine` con el mismo digest que `docker-compose.yml` y el CI), con credenciales de prueba en `127.0.0.1:55432`, sin datos. El servidor de producción (`npm run build` y `npm start`) se probó con `curl`. Después, con la base de datos local de la persona (servicio `db` de `docker compose`, levantado por ella en la tarea 6.2), se repitieron `db:migrate` y `test:integration` y se recorrió la pantalla en el navegador. El navegador fue el MCP de Playwright del propio change (D-53): `@playwright/mcp` 0.0.86, fijado en `package-lock.json` y arrancado con `scripts/playwright-mcp.mjs`. Usa Microsoft Edge visible, con el perfil en memoria y solo los orígenes locales permitidos. El agente no leyó el `.env`: lo cargan el propio `docker compose`, Prisma y Node. No se imprimió ningún secreto.
- **Ejecutado por:** agente (Claude Code), el 2026-12-08 entre las 16:00 y las 20:15, y entre las 20:35 y las 21:00 la parte del navegador con el MCP, `npm run dev` y la suite final (hora peninsular). La firma está en la sección 9.

## 2. Criterios de aceptación recorridos

«Observado» se refiere al servidor de producción arrancado con `npm start`, contra el contenedor desechable (`curl`) o contra la base de datos local de la persona (navegador).

### `platform`

| Requisito | Escenario | Resultado | Evidencia (tests y lo observado) |
|---|---|---|---|
| Comprobación de disponibilidad | Servicio y base de datos disponibles | Pasa | `health.test.ts` › «Servicio y base de datos disponibles: 200 con { status: ok } y nada más, sin sesión»; `prisma-health-probe.test.ts` › «ping se resuelve contra la base de datos de DATABASE_URL». Observado: `GET /api/v1/health` → `200 {"status":"ok"}`. |
| Comprobación de disponibilidad | Base de datos caída | Pasa | `health.test.ts` › «Base de datos caída: 503 DATABASE_UNAVAILABLE…»; `prisma-health-probe.test.ts` › «ping se rechaza en menos de 5 s si nadie escucha en el puerto». Observado: con el contenedor parado, `GET /api/v1/health` → `503` con `{"error":{"code":"DATABASE_UNAVAILABLE","message":"El servicio no está disponible: la base de datos no responde.","details":[]}}` en 6 ms. |
| Formato de error común | Ruta desconocida | Pasa | `errors.test.ts` › «Ruta desconocida: 404 NOT_FOUND con el formato común y mensaje en español». Observado: `GET /api/v1/nope` → `404 NOT_FOUND`, «La ruta solicitada no existe.». |
| Formato de error común | Método no soportado en una ruta existente | Pasa | `errors.test.ts` › «Método no soportado en una ruta existente: 404 NOT_FOUND». Observado: `DELETE /api/v1/health` → `404 NOT_FOUND`. |
| Formato de error común | Cuerpo JSON mal formado | Pasa | `errors.test.ts` › «Cuerpo JSON mal formado: 400 VALIDATION_ERROR sin el texto del analizador». Observado: `POST /api/v1/health` con `{mal` → `400 VALIDATION_ERROR`, «El cuerpo de la petición no es un JSON válido.». |
| Fallos inesperados sin detalles internos | Error no previsto en una ruta | Pasa (solo tests) | `errors.test.ts` › «Error no previsto en una ruta: 500 INTERNAL_ERROR con mensaje genérico, sin el mensaje original ni la traza». No hay forma de provocar un error no previsto en el servidor real sin inyectarlo; el test lo inyecta con un `checkHealth` que lanza un error con `postgres://usuario:clave@db`. |
| Fallos inesperados sin detalles internos | El detalle queda en el registro del servidor | Pasa (solo tests) | `errors.test.ts` › «El detalle queda en el registro del servidor: mensaje original y traza», con un `logger` espía. Mismo motivo que el anterior. |
| Interfaz servida desde el mismo origen | Abrir la aplicación | Pasa | `web.test.ts` › «Abrir la aplicación: / responde 200 con la página HTML de la interfaz». Observado: `GET /` → `200`. |
| Interfaz servida desde el mismo origen | Recargar una pantalla de la interfaz | Pasa | `web.test.ts` › «Recargar una pantalla de la interfaz: /gastos/nuevo responde la misma página HTML». Observado: `GET /gastos/nuevo` → `200 text/html`. |
| Interfaz servida desde el mismo origen | Una ruta de la API desconocida no devuelve la interfaz | Pasa (desviación) | `web.test.ts` › «Una ruta de la API desconocida no devuelve la interfaz: 404 NOT_FOUND en JSON». Observado: `GET /api/v1/nope` con la interfaz montada → `404` en JSON. Desviación de TDD: este test nació en verde (ver sección 6). |
| Zona horaria de la instalación | Sin zona horaria configurada | Pasa | `load-config.test.ts` › «Sin zona horaria configurada: Europe/Madrid»; `startup.test.ts` › «Sin zona horaria configurada: arranca e indica Europe/Madrid». Observado: `npm start` sin `APP_TIMEZONE` escribe «Servidor escuchando en el puerto 3456 (zona horaria Europe/Madrid)». |
| Zona horaria de la instalación | Zona horaria configurada | Pasa (solo tests) | `load-config.test.ts` › «Zona horaria configurada: se acepta Atlantic/Canary»; `startup.test.ts` › «Zona horaria configurada: arranca e indica Atlantic/Canary». El test de proceso arranca el `main.ts` real; no se repitió a mano. |
| Zona horaria de la instalación | Zona horaria no válida | Pasa (solo tests) | `load-config.test.ts` › «Zona horaria no válida: se rechaza nombrando APP_TIMEZONE»; `startup.test.ts` › «Zona horaria no válida: no arranca, sale con código distinto de cero y nombra APP_TIMEZONE». Mismo motivo. |
| Configuración obligatoria al arrancar | Falta la cadena de conexión | Pasa (solo tests) | `load-config.test.ts` › «Falta la cadena de conexión: se rechaza nombrando DATABASE_URL»; `startup.test.ts` › «Falta la cadena de conexión: no arranca y nombra DATABASE_URL». Mismo motivo. |
| Configuración obligatoria al arrancar | Valor mal formado sin revelar el secreto | Pasa (solo tests) | `load-config.test.ts` › «Valor mal formado sin revelar el secreto» y «una URL que no es de PostgreSQL se rechaza sin mostrar su valor»; `startup.test.ts` › «Valor mal formado sin revelar el secreto». Mismo motivo. |
| Configuración obligatoria al arrancar | Puerto no válido | Pasa (solo tests) | `load-config.test.ts` › «Puerto no válido: se rechaza nombrando PORT»; `startup.test.ts` › «Puerto no válido: no arranca y nombra PORT». Mismo motivo. |
| Pantalla de disponibilidad | Servicio disponible | Pasa | `App.test.tsx` › «Servicio disponible: GET /api/v1/health responde 200». Observado en el navegador con la base de datos levantada: `/` y `/gastos/nuevo` muestran «Gastos del equipo» y, en la zona `role="status"`, «El servicio está disponible». |
| Pantalla de disponibilidad | Servicio no disponible | Pasa | `App.test.tsx` › «Servicio no disponible: GET /api/v1/health responde 503». Observado en el navegador después de `docker compose stop db`: al recargar `/` y `/gastos/nuevo` aparece «El servicio no está disponible. Inténtalo de nuevo en unos minutos.». |
| Pantalla de disponibilidad | Sin respuesta del servidor | Pasa (solo tests) | `App.test.tsx` › «Sin respuesta del servidor: la petición falla por red». En el navegador no se probó con el servidor caído, porque entonces la página tampoco se carga. |
| Pantalla de disponibilidad | Móvil y escritorio | Pasa (desviación) | Comprobado por el agente con el MCP de Playwright, no a mano (sección 1). Con `browser_resize` se probaron 360 × 740 (móvil) y 1280 × 800 (escritorio), en los dos estados y en `/` y `/gastos/nuevo`. En los 8 casos, `browser_snapshot` y `browser_evaluate` dieron el título, el texto de `role="status"` esperado y un `scrollWidth` igual a `clientWidth` (360 y 1280), así que no hay desplazamiento horizontal. En las 4 capturas (`.playwright-mcp/`), a 360 px el mensaje largo se parte en dos líneas dentro de su caja y en escritorio el contenido queda en una columna centrada. La persona autorizó que el agente hiciera esta comprobación en lugar de hacerla ella a mano (tarea `[MANUAL]` 8.4). |

## 3. Gate del slice

Gate común de `02-solution.md` y la parte de S-01 que cubre este change.

| Id | Comprobación | Resultado | Evidencia |
|---|---|---|---|
| G-01 | `npm run check` pasa en local y en CI. | Pasa | En local, `npm run check` en verde: 171 tests del harness, skills sincronizados, dependencias fijadas, capas y OpenSpec válido. En CI, PR #33 (ejecución 48149025108, commit `32224aa`): «Harness checks» y «Dependency review» en verde. |
| G-02 | Cada escenario tiene un test que primero falló y después pasó. | Pasa, con una desviación y un escenario manual. | Tabla de la sección 2. Excepciones: «Una ruta de la API desconocida no devuelve la interfaz» nació en verde (sección 6); «Móvil y escritorio» es manual (8.4). |
| G-03 | Reglas de capas. | Pasa | Automático: `npm run check:layers` en verde (28 tests del script). Revisión del diff: `domain/health.ts` no importa nada; `application/check-health.ts` solo importa `domain`; `api/` importa `express` y `application`, nunca `infrastructure` ni `@prisma`; `infrastructure/` importa `domain` y Prisma; `main.ts` es la raíz de composición. |
| G-04 | Permisos de cada endpoint nuevo. | No aplica | El único endpoint nuevo, `GET /api/v1/health`, es público por la spec y todavía no existen sesiones ni roles (llegan en `add-installation-and-login`). |
| G-05 | Reglas de fecha con el reloj fijado. | No aplica | Este change solo lee y valida `APP_TIMEZONE`; no implementa ninguna regla de fecha. |
| G-06 | Prueba a mano en móvil (o 360 px) y escritorio. | Pasa (desviación) | Con la autorización de la persona, el agente hizo el recorrido de la tarea `[MANUAL]` 8.4 con el MCP de Playwright (Edge visible), sin fallos, en lugar de la prueba a mano (fila «Móvil y escritorio» de la sección 2). Es equivalente para lo que pide el gate: se usan los mismos viewports (360 px y escritorio), los mismos estados y las mismas rutas, y además se mide el desplazamiento horizontal. No sustituye a una prueba en un móvil físico. |
| G-07 | Historial y conflictos `409`. | No aplica | El change no escribe historial ni transiciones. |
| G-08 | Migraciones generadas y aplicadas desde cero. | No aplica | El esquema no tiene modelos, así que no hay ninguna migración. `npm run db:migrate` contra la base vacía responde «No pending migrations to apply.». |
| G-09 | `VALIDATION.md` firmado. | Pendiente de la persona | Sección 9. |
| S-01-G4 (parcial) | Comandos de producto (arrancar, testear, migrar) que existen, están documentados en `AGENTS.md`, y CI ejecuta los tests de producto. | Arrancar, testear y migrar: pasa en local y en CI. Instalar: fuera de este change. | Comandos en el `package.json` raíz, ejecutados desde la raíz tal como están escritos (`dev`, `db:generate`, `db:migrate`, `typecheck`, `build`, `start`, `test`, `test:integration`; `dev:api` y `dev:web` en la tarea 9.1). `npm run dev` arranca todo con un solo comando (D-54; sección 5). Documentados en `AGENTS.md` (*Commands*) y `README.md` (*Levantar la app*). Job `product` («Product build and tests») en verde en la PR #33 (ejecución 48149025108, 42 s): `db:generate`, `typecheck`, `build`, `db:migrate`, `test` y `test:integration` contra el PostgreSQL 16 del job. El comando de instalación llega en `add-installation-and-login`. |

## 4. Hallazgos

- **Corregido durante el apply:**
  - `check:deps` fallaba con los workspaces, porque sus entradas en `package-lock.json` (`src/backend`, `src/frontend`) son enlaces sin `integrity`. El check ahora salta las entradas cuya ruta no está bajo `node_modules/`, con su test en `check_pinned_deps.test.mjs`. No se debilitó la comprobación de los paquetes descargados.
  - `npm audit` informaba de una vulnerabilidad alta en `effect@3.20.0`, una dependencia transitiva de Prisma. Se decidió con la persona fijarla con `"overrides": { "effect": "3.22.6" }`; el riesgo queda anotado en D-47 de `design.md`. Después `npm audit --audit-level=high` no informa de nada.
  - `npm start` no fijaba `NODE_ENV=production`, así que no se servía la interfaz. Se añadió `src/backend/production.env` (solo `NODE_ENV=production`, sin secretos), que carga `--env-file`.
  - `WEB_DIST_DIR` por defecto se resuelve desde el directorio de trabajo del proceso (`src/backend` cuando se arranca con npm) hacia `../frontend/dist`. Test: `load-config.test.ts` › «en producción, por defecto es src/frontend/dist del repositorio».
  - Errores de tipos en los tests (los mocks de Vitest y el import de CSS en el frontend), que se corrigieron con `Mock<LogFn>` y con `types: ["vite/client"]`. No hubo cambio de comportamiento.
  - El MCP de Playwright expone por defecto `browser_run_code_unsafe`, que ejecuta código arbitrario en el proceso del servidor. Se decidió con la persona:
    - Claude Code: la bloquea siempre el hook `guard-browser.mjs`.
    - OpenCode: la deniega una regla de `permissions`.
    - Copilot: se deja anotada como riesgo, porque `.vscode/mcp.json` no permite excluir una herramienta (D-53).

    Tests: `hooks.test.mjs` › «always blocks browser_run_code_unsafe…» y `playwright-mcp.test.mjs` › «opencode.jsonc denies browser_run_code_unsafe…».
- **Corregido durante la validación:** ningún defecto encontrado.
- **Observaciones previas, no introducidas por este change:** ninguna.
- **Observación sobre `npm run dev`:** en Windows, Vite pinta colores aunque su salida vaya por una tubería, porque `picocolors` los activa siempre en `win32`. En una terminal se ven bien. Si se redirige la salida a un fichero, quedan los códigos ANSI. No se considera defecto.

## 5. Pruebas exploratorias

| Pregunta | Resultado |
|---|---|
| ¿Cuánto tarda `/health` en responder `503` si la base de datos está parada? | Con el puerto cerrado, 6 ms en el servidor real. Si el host no responde, el cliente corta a los 3 s (`connectionTimeoutMillis`); el test de integración comprueba que el rechazo llega en menos de 5 s. |
| ¿Anuncia el servidor el framework que usa? | No: `errors.test.ts` › «no anuncia el framework del servidor» (sin `X-Powered-By`). |
| ¿Aparece la cadena de conexión en la línea de arranque? | No: `startup.test.ts` › «el mensaje de arranque no muestra la cadena de conexión». |
| ¿Una variable vacía en el entorno cuenta como definida? | No, cuenta como no definida: `load-config.test.ts` › «una variable vacía cuenta como no definida». |
| ¿Si fallan varias variables a la vez, se nombran todas? | Sí: `load-config.test.ts` › «nombra todas las variables que fallan a la vez». |
| ¿Se sirven tal cual los ficheros compilados de la interfaz, y sigue funcionando la API con la interfaz montada? | Sí: `web.test.ts` › «los ficheros de la interfaz se sirven tal cual» y «la API sigue funcionando con la interfaz montada». |
| ¿Qué pasa con `npm run db:up` sin `.env`? | Falla con un mensaje claro de `docker compose` que pide definir `POSTGRES_USER` en `.env`. |
| ¿Da errores de JavaScript la pantalla en el navegador? | No. Con la base de datos parada, `browser_console_messages` solo muestra el aviso del propio navegador de que `/api/v1/health` respondió `503`. |
| ¿Arranca el MCP con las opciones fijadas, y qué herramientas expone? | Arranca: un `initialize` y un `tools/list` por stdio contra `scripts/playwright-mcp.mjs` responden con `Playwright 1.66.0-alpha-2026-11-18` y 25 herramientas, entre ellas `browser_run_code_unsafe`. Esa herramienta la bloquea el hook (tests del harness); no se intentó usarla en vivo. |
| ¿Quedan fuera de git las salidas del MCP? | Sí: capturas, instantáneas y registros de consola van a `.playwright-mcp/`, y `git status` no lo muestra. |
| ¿Arranca `npm run dev` todo el entorno con un solo comando? | Sí, ejecutado de verdad con la base de datos de la persona:<ul><li>Escribe «Comprobando Docker…».</li><li>`docker compose up -d --wait db` muestra `Waiting` y después `Healthy`.</li><li>`prisma generate`.</li><li>`prisma migrate deploy` responde «No migration found» y «No pending migrations to apply.».</li><li>Arrancan `[api] … Servidor escuchando en el puerto 3000 (zona horaria Europe/Madrid)` y `[web] VITE v8.4.2 ready … Local: http://localhost:5173/`.</li><li>`GET http://localhost:5173/api/v1/health` a través del proxy responde `200 {"status":"ok"}`.</li></ul> |
| ¿Funciona la recarga en caliente con `npm run dev`? | Sí. Al cambiar la fecha de modificación de `src/backend/api/health.ts` y de `src/frontend/app/App.tsx`, sin cambiar su contenido, aparecen `[api] [tsx] change in ./api\health.ts Restarting...` seguido de la línea de arranque, y `[web] [vite] (client) hmr update /app/App.tsx`. |
| ¿Qué pasa si la API se cae con `npm run dev` en marcha? | Se terminó el árbol de `tsx watch` con `taskkill /T /F`. El script escribe «La API se ha parado (1). Paro también lo demás.», para la interfaz y sale con código 1. No queda nada escuchando en los puertos 3000 ni 5173. Se probó dos veces. |
| ¿Queda el cliente de Prisma generado fuera de git? | Sí: después de `npm run db:generate`, `git status` no muestra `infrastructure/prisma/generated/`. |

## 6. Suite completa

| Ejecución | Resultado |
|---|---|
| Línea base (antes del change) | En `be6bf61`: 90 tests del harness en verde. Todavía no existía código de producto. |
| Build | `npm run build` sin errores (backend con `tsc` y frontend con Vite). `npm run typecheck` sin errores en los dos paquetes. |
| Tests (después del change) | Harness: 171 tests, 0 fallos (los del MCP de Playwright y los de `npm run dev` incluidos). Backend (`npm test`): 36 tests en 6 ficheros, 0 fallos. Frontend: 3 tests, 0 fallos. Integración (`npm run test:integration`, contra el contenedor desechable): 3 tests, 0 fallos. |
| Harness | `npm run check` en verde; `npm audit --audit-level=high`: «found 0 vulnerabilities»; `openspec validate add-project-bootstrap --strict`: «Change 'add-project-bootstrap' is valid». |
| TDD | Qué falló primero en cada grupo: <ul><li>Harness (1.3 y 2.1): aserciones de los casos nuevos de `check_pinned_deps`, y `check_layers.test.mjs` porque el script no existía.</li><li>3.1 y 3.3: los módulos no existían.</li><li>4.1: los 6 tests de `errors.test.ts`, por aserción (Express devolvía su 404 en HTML y su 500 por defecto).</li><li>5.1: el módulo no existía.</li><li>5.3: los 7 tests de proceso.</li><li>6.4: «ping se resuelve…» y «necesita DATABASE_URL…».</li><li>7.1: 4 de los 6 tests de `web.test.ts`.</li><li>8.2: el componente no existía.</li><li>10.1: los 21 tests nuevos del hook (el script no existía).</li><li>10.4: `playwright-mcp.test.mjs`, porque `scripts/playwright-mcp.mjs` no existía.</li><li>11.1: `dev.test.mjs`, porque `scripts/dev.mjs` no existía.</li></ul>Nacieron en verde: <ul><li>En 6.4, «ping se rechaza en menos de 5 s…»: un rechazo se cumple también sin el adaptador real. Su valor está en comprobar el tiempo de corte del adaptador de 6.5.</li><li>En 7.1, «Una ruta de la API desconocida no devuelve la interfaz» y «la API sigue funcionando con la interfaz montada». Ese comportamiento ya existía desde el grupo 4. Su valor es de regresión: comprueban que montar `express.static` y la respuesta con `index.html` no tapa la API.</li></ul> |

## 7. Limitaciones conocidas

- Durante el apply, lo que depende de la base de datos (6.3 a 6.5, 9.1 y las comprobaciones con `curl`) se verificó contra el contenedor desechable. Cuando la persona levantó su base de datos (tarea 6.2), se repitieron contra ella `npm run db:migrate` («No pending migrations to apply.») y `npm run test:integration` (3 tests, 0 fallos), y se hizo el recorrido en el navegador.
- El agente solo ejecutó `npm run db:up` en su camino de error (sin `.env`). El camino feliz lo hizo la persona en la tarea 6.2, con `docker compose up -d db`, que es lo que ejecuta ese comando.
- La pantalla en móvil y escritorio se comprobó con el MCP de Playwright a 360 px y a 1280 px, no en un móvil real ni a mano. `browser_resize` solo cambia el tamaño de la ventana: no emula el tacto ni la densidad de píxeles de un móvil.
- El hook del navegador se comprobó con los tests del harness, no en vivo: no se intentó abrir ningún sitio externo ni usar `browser_run_code_unsafe` con el MCP cargado.
- Con GitHub Copilot, `browser_run_code_unsafe` queda disponible hasta que la persona la desactive en el selector de herramientas (riesgo de D-53).
- `npm run dev`:
  - El agente no puede pulsar Ctrl+C en una terminal. Parar con Ctrl+C está cubierto por el test con procesos simulados, y lo comprobó la persona en su terminal (tarea `[MANUAL]` 11.5, marcada por ella).
  - Los caminos de error (sin `.env`, Docker no instalado o no arrancado, base de datos que no llega a sana, migración fallida) solo están cubiertos por tests. Reproducirlos en vivo exigía quitar el `.env` de la persona o parar Docker. El caso de ejecutarlo sin npm sí se ejecutó de verdad (test de proceso).
- El job «SDD gate» falló en la primera ejecución de la PR #33, como estaba previsto: el change aún no estaba archivado. Debe pasar con el push que incluye el archivo.
- Los dos escenarios de fallos inesperados solo están cubiertos por tests, porque el servidor real no tiene forma de provocar un error no previsto.

## 8. Estado en que queda el entorno

- El contenedor desechable `expense-test-db` está parado y eliminado (se arrancó con `--rm`). No quedan datos de prueba.
- Los servidores que arrancó el agente (puertos 3456, 3457 y 3000) están detenidos.
- Para la prueba del navegador, el agente paró el servicio `db` de la persona (`docker compose stop db`) y lo volvió a arrancar (`docker compose start db`). Queda `healthy` y `/api/v1/health` respondía `200` antes de parar el servidor. No se crearon datos.
- Las dos ejecuciones de `npm run dev` terminaron (código 1, por la caída simulada de la API) y no dejaron nada escuchando en los puertos 3000 ni 5173. El servicio `db` de la persona sigue arrancado y `healthy`.
- Las salidas del MCP de Playwright (4 capturas, instantáneas de página y registros de consola) quedan en `.playwright-mcp/`, ignorado por git. El navegador se cerró con `browser_close`.
- En el árbol de trabajo quedan, ignorados por git, el cliente de Prisma generado y las carpetas `dist/` del build.

## 9. Firma

Solo una persona rellena esta sección. Al firmar, responde de la evidencia de este registro.

- Firmado por: facundo santillo alarcon
- Fecha: 2026-12-08
- [x] Confirmo que he revisado la evidencia y que el comportamiento es correcto.

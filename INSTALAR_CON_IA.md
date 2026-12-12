# Instalar con IA

Este archivo tiene un prompt para que tu agente (Claude Code, GitHub Copilot u OpenCode) te prepare el equipo para trabajar con este repositorio, en **Windows o Mac**, casi sin intervención: comprueba qué tienes, instala lo que falta, configura el proyecto y comprueba que todo funciona.

## Cómo usarlo

1. Instala **Git**, **VS Code** y tu agente, si aún no los tienes.
2. Clona el repositorio y ábrelo en VS Code:

   ```bash
   git clone https://github.com/facusantillo/taller-sdd-monlau.git
   cd taller-sdd-monlau
   code .
   ```

3. Abre el chat de tu agente, copia **todo** el bloque de abajo y pégalo.
4. El agente te enseña lo que va a hacer y te pide **un solo OK**. Después lo hace todo seguido.

Solo te parará para lo que no puede hacer por ti:

- **Crear el archivo `.env`**, con un comando que te da hecho. Un guardarraíl del repositorio impide que los agentes lo toquen, porque ahí van las contraseñas.
- **Abrir Docker Desktop** la primera vez, y aceptar sus condiciones.
- **En Mac, instalar Homebrew** si no lo tienes, porque pide la contraseña de tu ordenador.
- **Decirle tu nombre y tu correo para Git**, si no los tienes configurados.

Si tu agente te pide permiso para ejecutar comandos, es su configuración de seguridad: acéptalos. Instalar programas puede pedir además confirmación del sistema (en Windows, una ventana de «¿Quieres permitir…?»).

## El prompt

````text
Prepara mi equipo para trabajar con este repositorio, de principio a fin y sin preguntarme más de lo necesario. Habla en español, con frases cortas.

CÓMO TRABAJAS
- Primero compruebas (pasos 1 y 2) y me enseñas un plan con todo lo que vas a instalar y ejecutar. Te digo OK una vez y, desde ahí, lo haces todo seguido sin volver a pedir permiso.
- Solo me paras para las tareas marcadas [PERSONA], o si algo falla y no está en este prompt cómo arreglarlo. Entonces me explicas qué ha pasado y qué propones, sin improvisar.
- Nunca leas, crees ni modifiques el archivo .env (un hook del repositorio te lo bloquea).
- Nunca me pidas una contraseña o un token en el chat.
- Nunca uses npx sin --no-install (o --no).
- No hagas commits ni git push.
- Usa los comandos de mi sistema. Después de instalar un programa, si la terminal no lo encuentra, recarga el PATH (en Windows: $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')) antes de dar el paso por fallido.

PASO 1. Detecta el sistema
Windows o macOS (y en Mac, Apple Silicon o Intel). Y qué agente eres tú: Claude Code, GitHub Copilot u OpenCode (lo necesitas en el paso 6).

PASO 2. Comprueba lo que hay
- Node.js 24 o superior: node --version
- Git: git --version, git config --global user.name, git config --global user.email
- gitleaks: gitleaks version
- Docker: docker --version, docker compose version y docker info (dice si está en marcha)
- Windows: winget --version
- macOS: brew --version, y si existe /Applications/Microsoft Edge.app
Enséñame una tabla (programa, versión, vale o falta) y, debajo, el plan: lo que vas a instalar y los pasos 4 a 7. Espera mi OK.

PASO 3. Instala lo que falte
Windows (winget, con --accept-source-agreements --accept-package-agreements: mi OK al plan incluye aceptar las licencias de estos paquetes):
- Node.js: winget install -e --id OpenJS.NodeJS.LTS
- Git: winget install -e --id Git.Git
- gitleaks: winget install -e --id Gitleaks.Gitleaks
- Docker Desktop: winget install -e --id Docker.DockerDesktop. Si pide WSL 2 o reiniciar, avísame y dime cómo seguir después.
macOS (Homebrew):
- [PERSONA] Si no hay Homebrew: dime que lo instale siguiendo https://brew.sh (pide la contraseña del Mac) y que te avise. No lo instales tú.
- Node.js: brew install node@24 y brew link --overwrite --force node@24
- Git: brew install git
- gitleaks: brew install gitleaks
- Docker Desktop: brew install --cask docker-desktop
- Microsoft Edge, si falta (lo usa el navegador del agente para probar la interfaz): brew install --cask microsoft-edge
Después:
- [PERSONA] Si falta el nombre o el correo de Git, pregúntamelos en una sola pregunta y configúralos con git config --global.
- [PERSONA] Si docker info falla, dime que abra Docker Desktop (la primera vez, que acepte sus condiciones) y espera a que te avise. Vuelve a ejecutar docker info.
Comprueba de nuevo todas las versiones.

PASO 4. Instala el proyecto
Desde la raíz del repositorio, en orden: npm ci, npm run db:generate, npm run check, npm test.

PASO 5. [PERSONA] El archivo .env
Dime que ejecute en la terminal de VS Code este comando, ya listo para copiar:
- Windows: Copy-Item .env.example .env
- macOS: cp .env.example .env
Y que, si quiere, cambie CAMBIA_ESTA_CLAVE por una contraseña suya en las dos líneas donde aparece (la misma en las dos); para probar en local puede dejarla así. Espera a que me diga que está. No abras el archivo para comprobarlo: el paso 7 lo comprueba.

PASO 6. La skill grill-me
Instálala tú, sin preguntas interactivas, para el agente que eres (claude-code, github-copilot u opencode):
- Windows: $env:DO_NOT_TRACK = "1"; npx --no skills add mattpocock/skills --skill grill-me grilling -g -a <agente> -y
- macOS: DO_NOT_TRACK=1 npx --no skills add mattpocock/skills --skill grill-me grilling -g -a <agente> -y
Comprueba que aparece con: npx --no skills ls -g

PASO 7. Base de datos y aplicación
1. npm run db:up y después npm run db:migrate. Si fallan por el .env, dime qué revisar sin abrirlo.
2. npm run setup -- --check. Si sale con código 0, ya hay una instalación con datos: pregúntame antes de seguir, porque el siguiente comando la borra. Si sale con 3, sigue.
3. npm run demo en segundo plano: borra la base local, carga los datos de ejemplo de docs/demo/README.md y arranca la aplicación.
4. Cuando arranque, comprueba que http://localhost:3000/api/v1/health responde y que http://localhost:5173 devuelve la página.
5. Para la tarea que lanzaste y después ejecuta npm run stop, que libera los puertos.

PASO 8. Resumen final
Enséñame una tabla con cada comprobación (programas, npm ci, check, test, base de datos, aplicación, grill-me) y su estado: listo o con error, y qué hacer en cada error. Después dime, en este orden:
1. Que reinicie VS Code para que el agente cargue grill-me.
2. Que para usar la aplicación ejecute npm run dev, abra http://localhost:5173 y entre con ana@equipo.test y la contraseña de docs/demo/README.md. Los datos ya están cargados.
3. Que, cuando quiera llevar un backlog a GitHub, siga la sección «MCP de GitHub» del README (con Copilot no hay que hacer nada; con Claude Code hace falta un token que crea él).
4. Que la guía está en docs/guide/: paso-a-paso.md para empezar su propio proyecto y teoria.md para entender el método (cada una también en PDF, como libro).
````

## Si algo sale mal

| Síntoma | Qué hacer |
|---|---|
| Un programa recién instalado «no se encuentra» | Cierra VS Code, ábrelo de nuevo y pídele al agente que siga desde el paso que falló. |
| `docker info` da error | Abre Docker Desktop y espera a que diga que está en marcha. En Windows, la primera vez puede pedir reiniciar. |
| El commit falla con «gitleaks: command not found» | gitleaks no está instalado o la terminal se abrió antes. Reinicia VS Code. |
| `npm run db:up` falla con el puerto 5432 ocupado | Tienes otro PostgreSQL en marcha. Páralo, o pregúntale al agente cómo cambiar el puerto. |
| El agente dice que falta el `.env` | El archivo tiene que llamarse exactamente `.env` y estar en la raíz del repositorio. |
| El agente no reconoce `/grill-me` | Reinicia VS Code. |

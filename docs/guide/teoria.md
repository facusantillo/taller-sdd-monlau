# Guía teórica: desarrollar con agentes de IA sin perder el control

Por qué se trabaja así en este repositorio: el método, el harness y cómo hacer que mejore. Cada capítulo se apoya en algo que pasó de verdad mientras se construía, con el enlace para comprobarlo, y termina con un resumen de tres líneas. Si solo tienes diez minutos, lee los resúmenes.

Para hacerlo en tu propio proyecto, con los comandos exactos, está la [guía paso a paso](paso-a-paso.md).

## Las tres ideas que tienes que llevarte

1. **La IA es un coeficiente.** Multiplica lo que tú sabes pedir y comprobar. Si lo que pones es poco, el resultado es poco, aunque parezca profesional.
2. **Antes de escribir código, se decide.** Un problema bien contado, unas decisiones escritas con lo que se descartó y un orden de entrega. El agente ayuda a preguntar; las respuestas las da una persona.
3. **El harness se cultiva.** Las reglas, los checks y los guardarraíles que rodean al agente no se escriben una vez y ya: crecen con cada error que el agente comete.

## Índice

- [1. Por qué hace falta un método](#1-por-qué-hace-falta-un-método)
- [2. Tres niveles antes de una línea de código](#2-tres-niveles-antes-de-una-línea-de-código)
- [3. El ciclo de un change](#3-el-ciclo-de-un-change)
- [4. El harness](#4-el-harness)
- [5. Dónde entra la persona](#5-dónde-entra-la-persona)
- [6. Cómo se mejora un harness](#6-cómo-se-mejora-un-harness)

## 1. Por qué hace falta un método

### El vibe coding

*Vibe coding* es pedirle código a la IA y aceptar lo que salga. Funciona para un prototipo de una tarde. Para algo que alguien va a usar, mantener y defender, no.

El problema no es que el código salga mal. El problema es que **nadie sabe si está bien**: no hay nada escrito sobre qué tenía que hacer, no hay pruebas que lo demuestren y no hay una persona que haya decidido qué entra y qué no.

### Lo que solemos encontrar

Es fácil caer en él, porque al principio todo va muy rápido. Lo que solemos encontrar cuando un proyecto se lleva a base de vibe coding es casi siempre lo mismo:

- **El código crece mucho más deprisa que lo que se entiende de él.** No es raro ver una aplicación que pasa de unos pocos miles de líneas a varias decenas de miles en un par de semanas, y que nadie podría explicar qué hace cada archivo ni por qué está ahí.
- **No hay tests.** Cero, o unos que escribió la IA sin que nadie comprobara qué prueban. Cada cambio es una apuesta.
- **El alcance se desborda.** Lo que empezó como una web sencilla acaba con área de clientes, una app móvil y funciones que nadie decidió hacer, porque pedirlas era gratis. A menudo, justo lo que al principio se había dicho que no se haría.
- **Los cambios van directos a producción**, cientos de commits sin revisión y sin una persona que responda por ellos.
- **Nadie ha pensado en lo que no se ve**: datos personales o sensibles guardados sin una política de privacidad, permisos, secretos, qué pasa si algo falla.

Lo engañoso es que el código, leído línea a línea, puede no estar mal escrito. **Parece bien hecho, pero nadie puede demostrarlo.** Un código feo te pone en alerta; uno que parece profesional se da por bueno sin mirarlo.

### La IA es un coeficiente

> **Lo que sabes × IA = lo que entregas**

Un coeficiente no suma: multiplica lo que hay.

- **Si sabes qué pedir**, te multiplica: llegas más lejos y antes.
- **Si lo pides a medias**, multiplica los huecos: los rellena con suposiciones que suenan bien.
- **Si no sabes comprobarlo**, no te avisa: lo que está mal tiene el mismo aspecto que lo que está bien.

La IA sabe muchas cosas que tú no. El límite es otro: si no conoces el tema, no distingues cuándo acierta y cuándo se lo inventa, ni echas de menos lo que falta. Es la versión moderna de *garbage in, garbage out*: si entra basura, sale basura, y con la IA sale bien presentada.

### Entonces, ¿qué hacemos?

Mejorar lo que entra y comprobar lo que sale:

1. **Antes de programar, decidir por escrito** qué problema resolvemos y qué no (capítulo 2).
2. **Programar en cambios pequeños**, cada uno con su especificación y sus pruebas (capítulo 3).
3. **Rodear al agente de reglas y comprobaciones** que no dependan de su memoria (capítulo 4).
4. **Que una persona pruebe y firme** antes de dar nada por terminado (capítulo 5).

Esto se llama **Spec-Driven Development (SDD)**: el desarrollo guiado por especificaciones.

### Resumen

- El vibe coding no falla por el código, sino porque nadie puede demostrar que está bien.
- La IA multiplica lo que sabes; no rellena lo que no sabes.
- El método consiste en mejorar lo que entra (decisiones escritas) y comprobar lo que sale (pruebas y firma).

## 2. Tres niveles antes de una línea de código

Antes de pedirle al agente una sola línea de código, el problema pasa por varios documentos. Cada uno responde a una pregunta distinta, y cada uno parte del anterior.

| Paso | Pregunta que responde | Archivo | Quién lo escribe |
|---|---|---|---|
| 1. Brief | ¿Qué duele, y a quién? | `00-brief.md` | Una persona |
| 2. Entrevista | ¿Qué no habíamos pensado? | (las respuestas) | El agente pregunta, la persona responde |
| 3. PRD | ¿Qué decidimos, y qué descartamos? | `01-prd.md` | El agente, con las respuestas |
| 4. Solución | ¿Qué se construye y cómo se comprueba? | `02-solution.md` | El agente, a partir del PRD |
| 5. Slices | ¿Qué parte útil entregamos primero? | `03-slices.md` | El agente, y la persona lo aprueba |

Todos viven en `docs/initiatives/<nombre-de-la-iniciativa>/`. Mira los de este repo en [`docs/initiatives/expense-tracker-mvp/`](../initiatives/expense-tracker-mvp/).

### 1. El brief: el problema, sin la solución

Lo escribe una persona, la que conoce el problema. Cuenta qué pasa hoy, por qué duele, quién lo sufre y qué sería un éxito. **No propone pantallas, ni tecnología, ni funcionalidades**: cualquier solución que aparezca aquí se colaría en todo lo demás sin que nadie la haya decidido.

El de este repo tiene 38 líneas y termina con una frase que resume la idea: «Este brief no decide nada».

### 2. La entrevista: lo que no habías pensado

El brief es la entrada de una entrevista. La skill **grill-me** hace que el agente te interrogue pregunta a pregunta, con opciones y una recomendación, hasta que no queda ninguna duda importante. Las respuestas las das tú.

Sin entrevista no hay buen PRD: el agente rellenaría los huecos del brief con suposiciones. **Las decisiones tienen que salir de tus respuestas, no de lo que el agente supone.**

### 3. El PRD: decisiones con lo que se descarta

El PRD (*Product Requirements Document*) convierte cada respuesta en una decisión numerada, `D-01`, `D-02`… Cada decisión lleva tres cosas:

| Decisión | Por qué | Qué se descartó |
|---|---|---|
| D-12: un gasto nace Pendiente; no hay borrador | Apuntar es enviar: «apuntarlo y olvidarse» | Un estado Borrador, con el riesgo de borradores olvidados |

La columna de lo descartado es la que separa **decidir** de **desear**. Si una decisión no tiene alternativas, nadie la ha pensado de verdad.

### 4. La solución: qué se construye y cómo se comprueba

A partir del PRD aprobado, la solución baja a tierra: los requisitos funcionales (`RF-01`…), cada uno con las decisiones que lo justifican; el modelo de datos; el contrato de la API; las reglas que debe seguir cada cambio y la lista de comprobaciones que todo cambio tiene que pasar (el **gate**).

Es la fuente de verdad que consulta el agente mientras programa. No será perfecta, y no hace falta: cuando el agente encuentra un hueco, la regla es que **pare y pregunte**, y la corrección se escribe en la propia solución.

### 5. Los slices: entregar valor en orden

Un **slice** es la parte más pequeña que una persona usuaria puede notar: «instalar y entrar», «apuntar un gasto y ver los míos». Es **vertical**: atraviesa la base de datos, la API y la pantalla, y al terminarlo se puede usar.

El contraejemplo es el backlog horizontal: un ticket para la base de datos, otro para la API, otro para la pantalla. Hasta el último, nadie puede usar nada.

Cada slice se convierte en un issue de GitHub, y cada uno de sus cambios en una sub-issue.

### El vocabulario de una empresa

| Término | Qué es | En este repo |
|---|---|---|
| PRD | El problema y las decisiones tomadas | 27 decisiones sobre los gastos de un equipo |
| Épica | Un objetivo grande que agrupa trabajo | La primera versión del gestor de gastos |
| Backlog | La lista ordenada de lo que falta | 9 slices, del #8 al #16 en GitHub |
| Ticket o historia | Algo útil que se puede entregar solo | Un slice |
| Tarea técnica | Una parte del trabajo de un ticket | Un change, con su rama y su PR |
| Deuda técnica | Algo que se deja a sabiendas para después | Una dependencia corregida a mano, con la nota de cuándo quitarla |

### Resumen

- El brief cuenta el problema sin solución; la entrevista saca lo que no habías pensado.
- El PRD decide, y deja escrito lo que descarta; la solución dice qué se construye y cómo se comprueba.
- Los slices son verticales: cada uno se puede usar al terminarlo.

## 3. El ciclo de un change

Cada slice se entrega con uno o más **changes**. Un change es un cambio pequeño en el código, con su especificación, su diseño, sus tareas y su validación. Aquí se gestionan con **OpenSpec**, una herramienta que guarda todo eso como archivos de texto junto al código.

### Cuatro documentos, una pregunta cada uno

Cuando le pides al agente un change, escribe cuatro documentos en `openspec/changes/<nombre>/`:

| Documento | Pregunta | Qué lleva |
|---|---|---|
| `proposal.md` | ¿Por qué? | El problema, el alcance, lo que se deja fuera y qué cambia en los documentos de la iniciativa |
| `specs/` | ¿Qué? | El comportamiento, con ejemplos: «DADO… CUANDO… ENTONCES…» |
| `design.md` | ¿Cómo? | Las decisiones técnicas, con sus alternativas y riesgos |
| `tasks.md` | ¿En qué orden? | Tareas pequeñas, con el test antes que el código |

Un ejemplo completo: [`openspec/changes/archive/2026-12-09-add-expense-decisions/`](../../openspec/changes/archive/2026-12-09-add-expense-decisions/).

### El ciclo

```
propose → apply → verify → firma de una persona → archive → PR
```

1. **propose** (`/openspec-propose`): el agente lee las fuentes, **te hace las preguntas** que las fuentes no responden y escribe los cuatro documentos. Tú los revisas.
2. **apply** (`/openspec-apply-change`): el agente programa siguiendo `tasks.md`, en orden y marcando cada casilla al terminarla. Lanzar el apply es aprobar la propuesta.
3. **verify** (`/openspec-verify-change`): el agente compara lo construido con la especificación y te dice qué falta o qué no cuadra.
4. **La firma**: una persona prueba el comportamiento de verdad y firma el archivo `VALIDATION.md`. El agente redacta la evidencia; **nunca firma**.
5. **archive** (`/openspec-archive-change`): el change se guarda en `openspec/changes/archive/` y sus especificaciones pasan a las vivas, en `openspec/specs/`.
6. **PR**: el código entra en `main` junto con su change archivado y firmado.

Hay un paso previo opcional, **explore** (`/openspec-explore`), para cuando todavía quedan dudas que las fuentes no resuelven.

### Primero el test: RED, GREEN, REFACTOR

Cada comportamiento se programa en tres pasos:

1. **RED**: un test que falla, porque lo que prueba todavía no existe.
2. **GREEN**: el código mínimo para que pase.
3. **REFACTOR**: limpiar sin cambiar el comportamiento.

Ojo: RED no es «el test falla», sino «falla **por la ausencia de lo que voy a escribir**». En este repo, un test esperaba que un comando saliera con error, y ya pasaba antes de escribir nada… porque el archivo del comando no existía. Hubo que comprobar también el mensaje de error para que el test probara algo.

### Saber qué falta, sin preguntárselo a la IA

El estado del proyecto está escrito en archivos. Si para saber qué te falta tienes que preguntarle al agente, el estado vive en su memoria, y se pierde al cerrar la sesión.

| Quiero saber… | Miro… |
|---|---|
| Qué está empezado | `npx --no-install openspec list` |
| Qué tareas quedan | Las casillas de `tasks.md` |
| Qué funcionalidades están cerradas | La tabla de `03-slices.md` y los issues de GitHub |
| Qué hace ya la aplicación | `npx --no-install openspec list --specs` |
| Qué ha cambiado | `git log` y `git diff` |

### Resumen

- Un change son cuatro documentos: por qué, qué, cómo y en qué orden.
- El agente propone, programa y comprueba; una persona prueba y firma antes de archivar.
- El estado del trabajo está en archivos, no en el chat.

## 4. El harness

El **harness** es todo lo que rodea al agente para que trabaje de forma fiable: las instrucciones que lee, las reglas que no puede romper, las comprobaciones que le avisan de un error, la memoria de los fallos pasados, las pruebas y el registro de por qué las cosas son como son.

La idea de fondo: **el agente nunca es la red de detección**. Se equivoca, y no siempre lo nota. La red es lo que hay alrededor.

### Seis superficies

| Superficie | Para qué sirve | Dónde está en este repo |
|---|---|---|
| **Instrucciones** | Lo que el agente lee en cada petición | [`AGENTS.md`](../../AGENTS.md); `CLAUDE.md` y `.github/copilot-instructions.md` solo apuntan a él |
| **Restricciones** | Las reglas que no puede romper | [`openspec/config.yaml`](../../openspec/config.yaml) y los hooks de `scripts/hooks/` |
| **Feedback** | Lo que le avisa de que ha roto algo | Los checks de `scripts/`, los hooks de git (`lefthook.yml`), el CI y el SDD gate |
| **Memoria** | Lo que evita repetir un fallo | [`docs/failures/`](../failures/README.md), la bitácora y la memoria del propio agente |
| **Evaluación** | Lo que prueba que el comportamiento es real | Los tests, el verify y el `VALIDATION.md` firmado |
| **Gobernanza** | Por qué las cosas son como son | [`docs/decisions/`](../decisions/README.md) y los changes archivados |

### Pedir frente a impedir

Hay dos formas de poner una regla:

- **Una instrucción**, escrita en `AGENTS.md`: «No leas `.env`». Es probabilística: el agente la sigue casi siempre.
- **Un guardarraíl**, como un hook que bloquea la herramienta antes de que se ejecute. Es determinista: no depende de que el agente se acuerde.

Lo importante va dos veces: escrito, para que el agente lo sepa, y en un guardarraíl, para cuando lo olvide. Si las dos capas dicen cosas distintas, tienes un fallo en el harness (en este repo pasó: [FAIL-0010](../failures/FAIL-0010-push-permitido-y-bloqueado.md)).

Un guardarraíl tiene que cubrir **todas** las herramientas. El hook que bloqueaba `git push` solo vigilaba la terminal Bash, y el agente ejecutó `git push --dry-run` desde PowerShell sin que nada lo parara. Un hook que no cubre todas las herramientas es una regla aspiracional.

### El SDD gate: la última puerta

Los hooks del agente y los de git se pueden saltar. Por eso hay una comprobación en el CI que no se salta: el **SDD gate** ([`scripts/sdd_gate.mjs`](../../scripts/sdd_gate.mjs)). Rechaza cualquier PR que toque código de producción sin traer, en la misma PR, un change archivado con todas sus tareas marcadas y su `VALIDATION.md` firmado.

No juzga si el código es bueno. Comprueba algo más simple y más difícil de esquivar: que el código entra junto con su especificación validada por una persona.

Ojo: un check del CI solo protege si GitHub lo **exige** para fusionar. En este repo, el CI tenía cuatro comprobaciones y la protección de `main` solo exigía dos ([FAIL-0007](../failures/FAIL-0007-job-ci-no-exigido.md)).

### Cada cosa se carga cuando hace falta

El contexto del agente es limitado, y cada palabra cuenta:

| Cuándo | Qué | Cómo es |
|---|---|---|
| Siempre | `AGENTS.md` | Corto: reglas y comandos |
| Al invocarlas | Las skills (`/create-prd`, `/openspec-propose`…) | Pueden ser largas: solo se cargan cuando se usan |
| Por consulta | Herramientas como codegraph, un índice del código | Devuelven en una llamada lo que costaría varias lecturas |

### Cada herramienta, atada

Darle una herramienta al agente es darle poder. Antes de añadirla, revisa todo lo que expone:

| Herramienta | Cómo se ata en este repo |
|---|---|
| MCP de GitHub | Un token con permisos mínimos (solo issues y PR), leído de una variable de entorno |
| MCP de Playwright (un navegador) | Versión fijada, solo puede abrir `localhost` y una herramienta que ejecuta código, bloqueada siempre |
| codegraph | Versión fijada y sin telemetría |
| OpenSpec | Versión fijada, siempre con `npx --no-install` para no usar una instalación global de otra versión |

Y lo mismo con las dependencias: **versión exacta**, nunca `^` ni `~`, y comprobar que el paquete existe con ese nombre.

### Resumen

- El harness es la red que detecta los errores del agente; el agente no lo es.
- Lo importante va escrito y, además, en un guardarraíl que cubre todas las herramientas.
- Cada herramienta y cada dependencia, con la versión fijada y el mínimo permiso.

## 5. Dónde entra la persona

**El agente trabaja entre los gates. Los gates son de la persona.**

Un gate es un punto en el que algo no avanza hasta que alguien lo aprueba. El agente prepara, propone, programa y comprueba. La persona decide, prueba y firma.

### Lo que hace la persona

| Momento | Qué hace |
|---|---|
| El brief | Cuenta el problema |
| La entrevista | Responde, y a veces elige contra la recomendación del agente |
| La propuesta | Revisa los cuatro documentos y resuelve los huecos que el agente encuentra |
| El verify | Decide qué hallazgos se corrigen y cuáles se aceptan a sabiendas |
| La validación | Prueba el comportamiento de verdad y **firma** `VALIDATION.md` |
| La PR | Revisa el diff y hace el push: el agente nunca lo hace |
| El harness | Decide qué errores merecen una regla nueva (capítulo 6) |

### Verify en verde no significa que funcione

Hay dos comprobaciones distintas:

- **Coherencia (Tier 1)**: el verify comprueba que el código cumple la especificación. Lo hace el agente.
- **Comportamiento real (Tier 2)**: una persona usa la aplicación y comprueba que hace lo que tiene que hacer. Firma, y responde por lo que firma.

La firma es un hecho del archivo, no de la conversación. En este repo, la persona pidió un commit «para actualizar el validation» con la firma todavía sin escribir. El agente miró el archivo antes de hacer nada, vio la sección de la firma vacía y lo dijo.

### ¿Sigue haciendo falta saber programar?

Sí, y más que antes, porque el trabajo cambia de sitio. Escribes menos código y lees, decides y compruebas más. Tres ejemplos de este repo:

- **Leer un test y ver que no prueba nada**: un test pasaba porque esperaba un error, y el error era que el programa aún no existía.
- **Entender un mensaje del compilador**: `Property 'toBeInTheDocument' does not exist` decía que el agente había usado una librería que el proyecto no tenía.
- **Decidir qué no se hace**: el alcance de una aplicación no lo pone la IA; si nadie dice «esto no», crece solo.

Con modelos pequeños o gratuitos, el método importa todavía más: se pierden en cambios largos, así que hay que trabajar con changes pequeños y bien especificados.

### Resumen

- El agente prepara y comprueba; la persona decide, prueba y firma.
- La coherencia con la especificación no demuestra que funcione: eso lo comprueba una persona.
- Saber programar es lo que te permite juzgar lo que hace el agente.

## 6. Cómo se mejora un harness

**No hay harness perfecto. El harness bueno es el que evoluciona con el código.**

Este repositorio empezó con un harness completo, antes de escribir una línea de producto (el tag `harness-v1.0.0`). Cuatro slices después iba por la versión `harness-v1.5.0`, y por el camino se registraron 19 fallos del agente, cada uno con su prevención.

### La cadena

```
algo pasa en un change → bitácora → docs/failures/FAIL-NNNN → PR del harness → versión nueva
```

1. **Apunta lo que pasa.** Mientras trabajas con el agente, anota lo que te sorprende: una regla que no siguió, un error que no vio, una herramienta que no tenía. Con fecha y evidencia. Este repo lo hizo en una [bitácora](../bitacora/README.md).
2. **Busca el patrón.** Algo que pasa una vez es un accidente; lo que pasa cuatro veces, un patrón. En este repo, los procesos que se quedaban colgados al parar la aplicación salieron en un change tras otro hasta que se convirtieron en un comando.
3. **Regístralo como fallo.** Un archivo en `docs/failures/` con el síntoma, la causa raíz, la corrección y, sobre todo, la **prevención**. El check `check_failures` rechaza un registro sin prevención.
4. **Convierte la prevención en algo del repo**: una regla en `config.yaml`, una instrucción en `AGENTS.md`, un hook, un check o un comando.
5. **Súbelo en una PR propia** y márcalo con una versión. En este repo, cada slice cerrado lleva su tag, y la versión del harness que le sigue recoge lo que ese slice enseñó ([ADR-0001](../decisions/ADR-0001-versionado-harness-por-slice.md)).

### Principios

#### Una prevención es algo que existe en el repo

«Tener más cuidado» no es una prevención. Una prevención es una regla, un check, un hook o un comando que alguien puede leer y que se aplica la próxima vez.

| Tipo de prevención | Cuándo usarla | Ejemplo de este repo |
|---|---|---|
| Regla en `config.yaml` | Cómo se escribe un documento o una tarea | «Un cambio de contrato es una pregunta, nunca una nota» ([FAIL-0002](../failures/FAIL-0002-contrato-sin-preguntar.md)) |
| Instrucción en `AGENTS.md` | Cómo usar una herramienta | «OpenSpec siempre con `npx --no-install`» ([FAIL-0001](../failures/FAIL-0001-openspec-global.md)) |
| Hook | Algo que no puede pasar nunca | Bloquear `npx` sin `--no-install` ([FAIL-0017](../failures/FAIL-0017-npx-descarga-herramientas.md)) |
| Check | Algo que se puede comprobar automáticamente | Preguntarle a OpenSpec si entiende la configuración ([FAIL-0009](../failures/FAIL-0009-guia-de-openspec-ignorada.md)) |
| Comando | Un procedimiento que se repite | `npm run stop` en lugar de cuatro pasos a mano ([FAIL-0016](../failures/FAIL-0016-parar-servidores-era-un-procedimiento.md)) |

#### Si el síntoma sigue, la prevención no era un arreglo

Una prevención también se evalúa. En este repo, la primera prevención de los procesos colgados fue escribir en `AGENTS.md` cómo limpiarlos. El síntoma siguió; solo cambió que ahora había instrucciones. La segunda versión lo convirtió en un comando, y desde entonces es una línea.

#### El harness también tiene fallos

La mejora que convertía fallos en prevenciones metió dos reglas que OpenSpec ignoraba por un detalle de formato: un `: ` sin comillas en un YAML. Los checks pasaban, porque comprobaban el archivo, no que su consumidor lo entendiera. Se corrigió igual que el resto: con su registro, su prevención y una versión nueva. **Comprueba tus reglas con quien las va a leer.**

#### Un check que no puede fallar no sirve

Antes de añadir un check, comprueba que se pone en rojo cuando debe. Y **nunca debilites un check para que pase**: si salta, se arregla lo que ha detectado. En este repo, el audit de dependencias cazó una librería vulnerable; se corrigió la dependencia, no el umbral del audit.

#### La persona filtra

No todo lo que apuntas es un fallo del harness. Puede ser el comportamiento correcto que no estaba escrito, un error humano o un problema que no compensa arreglar. Al preparar `harness-v1.5.0` se propusieron cinco prevenciones y entraron tres. El harness no mejora acumulando reglas, sino decidiendo cuáles merecen existir.

#### Tres memorias, tres alcances

| Memoria | Qué guarda | Alcance |
|---|---|---|
| La del agente (por ejemplo, su `MEMORY.md`) | Lo que aprende de ti en cada sesión | Solo tu máquina; no se versiona y se desfasa |
| La bitácora | Lo que pasó, con su evidencia | Donde se descubren los patrones |
| `docs/failures/` | Lo que se convirtió en regla | Versionada, revisada en PR y vigilada por un check: la única que comparte todo el equipo |

Lo que solo está en la memoria del agente no lo ve nadie más. Un aprendizaje se queda cuando llega a `docs/failures/`.

### Señales de un harness vivo, y de uno que decae

| Vivo | Decae |
|---|---|
| Las prevenciones se usan y se nota: los mismos fallos dejan de repetirse | Checks que nunca se han puesto en rojo |
| Una prevención anterior vigila a la siguiente | Un `AGENTS.md` que contradice a un hook |
| Las reglas escritas se convierten en comandos y checks | Instrucciones que nombran comandos que ya no existen |
| El harness corrige sus propios fallos | Avisos que se repiten y nadie lee |

En este repo, los fallos nuevos por slice fueron 8, 5, 3 y 3. La curva no baja porque el agente mejore solo, sino porque cada error convertido en prevención deja de repetirse.

### Resumen

- Apunta lo que pasa, busca el patrón y conviértelo en una prevención que exista en el repo.
- Comprueba tus reglas con quien las lee, y nunca debilites un check para que pase.
- La persona decide qué hallazgos merecen una regla: el harness no crece por acumulación.

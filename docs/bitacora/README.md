# Bitácora del harness

> **Por qué está aquí.** Es la bitácora real que se escribió mientras se construía este repositorio, del 8 al 9 de diciembre de 2026, tal como quedó. Se publica como ejemplo de lo que la [guía](../guide/teoria.md#6-cómo-se-mejora-un-harness) recomienda: apuntar lo que pasa al trabajar con agentes para descubrir los patrones y convertirlos en mejoras del harness. Cada entrada que acabó en una prevención enlaza con su registro en [`docs/failures/`](../failures/README.md).
>
> Dos cosas que vienen de su uso original, la preparación de los talleres: la columna y las líneas **«Para el deck»** dicen en qué sesión se contó cada entrada (A, Máster; B, CFGS), y los **números de principio** remiten a unas notas de trabajo que no están en el repositorio. Las ideas de esos principios están explicadas en la [guía teórica](../guide/teoria.md).

Lo que pasa de verdad mientras se construye el repo del taller, contado como material para las sesiones. Cada entrada recoge qué pasó, qué enseña y dónde encaja. La tesis que atraviesa todas: **el harness es un organismo vivo**. No se instala y ya: evoluciona con lo que el proyecto va descubriendo.

Formato: **Qué pasó** (hecho, con evidencia) · **Aprendizaje** · **Para el deck** (A = Máster, B = CFGS).

---

## Cómo se escribe

- **Una entrada va en el archivo del slice donde pasó** (`S-XX.md`). Lo que pasó antes del producto está en [S-00.md](S-00.md). Las entradas de un slice cerrado no se tocan.
- **Si algo ya contado vuelve a pasar** (o su prevención se usa por primera vez), es una entrada nueva y corta en el slice actual: `## AAAA-MM-DD · Continúa: <título de la entrada original>`, con un enlace a la original y su evidencia. No se añaden párrafos a entradas de otros slices.
- **Antes de escribir:** leer este índice y el archivo del slice actual, no la bitácora entera.
- **Al escribir:** añadir la fila de cada entrada nueva a este índice. Si continúa una entrada, añadir el slice a su columna «Dónde».

## Índice

| Entrada | Dónde | Fallo | Deck | Principios |
|---|---|---|---|---|
| 2026-12-08 · El harness evoluciona al trabajar el backlog (→ `harness-v1.1.0`) | [S-00](S-00.md) | — | A y B | 7, 8 |
| 2026-12-08 · Un hook que no cubre todas las herramientas es una regla aspiracional | [S-00](S-00.md) | — | A | 18, 23 |
| 2026-12-08 · Una instrucción escrita para una herramienta rompe otra | [S-00](S-00.md) | — | A y B | — |
| 2026-12-08 · La configuración del agente también falla, y falla en silencio | [S-00](S-00.md), [S-04](S-04.md) | — | B | — |
| 2026-12-08 · No sobrevender las herramientas | [S-00](S-00.md) | — | A | — |
| 2026-12-08 · El agente no lo controla todo, y no hace falta | [S-00](S-00.md) | — | A | — |
| 2026-12-08 · Las fuentes aprobadas tienen huecos que solo aparecen al bajar al change | [S-01](S-01.md), [S-03](S-03.md), [S-04](S-04.md) | — | A y B | — |
| 2026-12-08 · Fijar la versión de una herramienta no sirve si el agente llama a la global | [S-01](S-01.md) | FAIL-0001 | A y B | — |
| 2026-12-08 · `latest` no significa estable | [S-01](S-01.md) | — | A | — |
| 2026-12-08 · Si el harness no da la herramienta, el agente se la improvisa | [S-01](S-01.md), [S-04](S-04.md) | FAIL-0017 | A | — |
| 2026-12-08 · Lo que el agente preguntó y lo que decidió sin preguntar | [S-01](S-01.md) | FAIL-0002 | A y B | 3, 13 |
| 2026-12-08 · Una fuente aprobada se modifica a través del change, y deja rastro | [S-01](S-01.md), [S-02](S-02.md), [S-03](S-03.md), [S-04](S-04.md) | — | A | 9, 25 |
| 2026-12-08 · Un servidor MCP trae más herramientas de las que pides | [S-01](S-01.md) | — | A | 23, 32 |
| 2026-12-08 · Un solo comando para arrancar, sin meter todo en contenedores | [S-01](S-01.md) | — | A y B | 6 |
| 2026-12-08 · La versión fijada arrastra una dependencia vulnerable, y el audit la caza | [S-01](S-01.md) | — | A | 20, 29 |
| 2026-12-08 · El verify encuentra lo que el diseño dejó de contar | [S-01](S-01.md) | — | A y B | 14, 41 |
| 2026-12-08 · El SDD gate con el primer change real: rojo previsto, verde al archivar | [S-01](S-01.md) | — | A y B | 11, 18, 29 |
| 2026-12-08 · `add-installation-and-login`: lo que el agente preguntó y lo que supuso sin preguntar | [S-01](S-01.md), [S-02](S-02.md), [S-03](S-03.md), [S-04](S-04.md) | FAIL-0002, FAIL-0014 | A y B | 3, 13 |
| 2026-12-08 · Cuando la fuente delega en el change, el change le devuelve el dato | [S-01](S-01.md) | — | A | 25 |
| 2026-12-08 · El navegador del agente ve más de lo que debe y puede menos de lo que hace falta | [S-01](S-01.md), [S-02](S-02.md), [S-03](S-03.md), [S-04](S-04.md) | FAIL-0006, FAIL-0013 | A | 23, 32 |
| 2026-12-08 · El punto de enganche de `npm run dev` se usó, y el orden de las pruebas importa | [S-01](S-01.md), [S-02](S-02.md), [S-03](S-03.md), [S-04](S-04.md) | FAIL-0005, FAIL-0011, FAIL-0016 | A y B | 6 |
| 2026-12-08 · El escáner de secretos ve el diff que nadie más miró | [S-01](S-01.md), [S-02](S-02.md), [S-03](S-03.md) | FAIL-0003 | A | 18, 29 |
| 2026-12-08 · Dos herramientas sobre el mismo archivo: una deshizo el trabajo de la otra sin avisar | [S-01](S-01.md), [S-02](S-02.md), [S-03](S-03.md) | — | A y B | 41 |
| 2026-12-08 · Un hook que mira el texto, no la intención | [S-01](S-01.md), [S-02](S-02.md) | — | A | 23 |
| 2026-12-08 · Un test en rojo por el motivo equivocado no es un RED | [S-01](S-01.md), [S-02](S-02.md), [S-03](S-03.md), [S-04](S-04.md) | FAIL-0018 | A y B | 41 |
| 2026-12-08 · El verify encuentra menos, y lo que encuentra se archiva a sabiendas | [S-01](S-01.md), [S-02](S-02.md), [S-03](S-03.md), [S-04](S-04.md) | FAIL-0004, FAIL-0015 | A | 9, 14 |
| 2026-12-08 · El SDD gate con el segundo change: verde a la primera porque se archivó antes de abrir la PR | [S-01](S-01.md), [S-02](S-02.md), [S-03](S-03.md), [S-04](S-04.md) | FAIL-0012 | A y B | 11, 18 |
| 2026-12-08 · Un MODIFIED no puede borrar un escenario en silencio | [S-01](S-01.md), [S-04](S-04.md) | FAIL-0019 | A y B | 5, 9 |
| 2026-12-08 · Probar de punta a punta sin los secretos de la persona | [S-01](S-01.md), [S-02](S-02.md) | FAIL-0008 | A | 16, 17, 32, 37 |
| 2026-12-08 · «Firmado» en el chat, sin firma en el archivo | [S-01](S-01.md), [S-03](S-03.md) | — | A y B | 13, 15, 45 |
| 2026-12-08 · El CI tiene cuatro jobs, pero la protección de `main` solo exige dos | [S-01](S-01.md) | FAIL-0007 | A | 11, 18 |
| 2026-12-09 · Un slice cierra y el harness sube de versión: el versionado cuenta la historia | [S-01](S-01.md), [S-02](S-02.md), [S-03](S-03.md), [S-04](S-04.md) | FAIL-0001 a FAIL-0019 (las prevenciones de v1.2.0 a v1.5.0) | A y B | 30, 34 |
| 2026-12-09 · Dos puntos de una regla nueva dejaron sin efecto toda la guía de dos operaciones | [S-02](S-02.md), [S-03](S-03.md) | FAIL-0009 | A | 23, 41 |
| 2026-12-09 · `AGENTS.md` permite el push si se pide; el hook no lo permite nunca | [S-02](S-02.md) | FAIL-0010 | A | 23, 25 |
| 2026-12-09 · Un slice partido en dos changes: el primero no se puede recorrer en la interfaz | [S-04](S-04.md) | FAIL-0019 | A y B | — |

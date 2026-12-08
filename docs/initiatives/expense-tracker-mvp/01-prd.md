# PRD: Gastos menores de equipo (MVP)

| Campo | Valor |
|---|---|
| Estado | Aprobado |
| Fecha | 2026-12-08 (actualizado 2026-12-08: D-26, D-27 y R-15, huecos detectados al preparar la solución) |
| Brief | [00-brief.md](00-brief.md) |
| Ejes cerrados | A. Alcance, B. Datos, C. Reglas de negocio, D. Usuarios y permisos, E. Objetivo |
| Ejes abiertos | Ninguno |

## 1. Resumen

Los equipos pequeños (de 5 a 30 personas) gestionan sus gastos menores con hojas de cálculo sueltas, aprobaciones por correo o de palabra y un cierre de mes manual. Por eso no queda rastro de las decisiones, el cierre cuesta horas y algunos gastos se pierden. Afecta a quien hace el gasto, a quien lo aprueba y a quien cierra el mes, que a menudo son la misma persona. La primera versión cubre el ciclo completo en su forma mínima: una aplicación web que se usa desde el ordenador o el móvil para apuntar un gasto en segundos, aprobarlo o rechazarlo dejando constancia, y cerrar el mes con una exportación lista para contabilidad, sin que ningún gasto llegue al cierre sin un estado claro.

## 2. Contexto y problema

### 2.1 Situación actual

```mermaid
sequenceDiagram
    actor P as Quien gasta
    actor R as Quien aprueba
    actor C as Quien cierra el mes
    participant H as Hoja compartida
    participant K as Contabilidad

    P->>P: Apunta el gasto en su hoja o en papel
    P->>R: Pide aprobación por correo o de palabra
    R-->>P: Aprueba o rechaza (sin registro común)
    Note over P,C: Final de mes
    C->>P: Pide los gastos de cada persona
    P-->>C: Envía su hoja
    C->>H: Junta los gastos a mano
    C->>R: Comprueba qué se aprobó
    C->>K: Copia y pega a la hoja de contabilidad
```

### 2.2 Problemas

| Problema | A quién afecta | Consecuencia |
|---|---|---|
| Las aprobaciones se piden por correo o de palabra, sin registro común. | Quien aprueba y quien cierra el mes. | Semanas después nadie sabe quién aprobó qué ni cuándo. |
| Cada persona apunta sus gastos en su propia hoja o en papel. | Quien cierra el mes. | El cierre exige reconstruir información dispersa y cuesta horas que nadie tenía previstas. |
| No hay un sitio único con los datos. | Quien aprueba y quien cierra el mes. | Preguntas sencillas («¿cuánto se gastó este mes en dietas?») obligan a rehacer el cálculo cada vez. |
| Nada obliga a decidir cada gasto antes del cierre. | Quien gasta y quien cierra el mes. | Hay gastos que llegan al cierre sin decidir o sin apuntar, y se pierden. |
| El paso a contabilidad se hace copiando y pegando. | Quien cierra el mes. | Trabajo manual repetido cada mes y riesgo de errores de transcripción. |

## 3. Objetivo y no-objetivos

**Objetivo.** Apuntar un gasto lleva menos de 30 segundos, tanto desde el ordenador como desde el móvil; cerrar un mes y exportarlo para contabilidad lleva menos de 15 minutos en un equipo de 30 personas; y el 100 % de los gastos de un mes cerrado tiene un estado final y una decisión rastreable (D-24).

**No-objetivos.**

| No-objetivo | Motivo |
|---|---|
| Adjuntar justificantes (foto o PDF del ticket). | Exige gestionar ficheros (almacenamiento, tamaño, privacidad) y el brief no lo señala como dolor (D-02). |
| Gastos en otras monedas o conversión de divisas. | Una sola moneda mantiene los totales y la exportación como sumas directas (D-08). |
| Varios equipos aislados en una misma instalación. | Aislar datos entre equipos es complejidad que un MVP de 5 a 30 personas no necesita (D-03). |
| App móvil nativa y uso sin conexión. | Basta una aplicación web que funcione en el navegador del ordenador y del móvil (D-25). |
| Avisos por correo o notificaciones fuera de la aplicación. | El estado se consulta dentro de la aplicación; se evita depender del envío de correo (D-05). |
| Recuperación de contraseña por correo e inicio de sesión con proveedores externos. | Los responsables restablecen contraseñas; se evita el envío de correo y la dependencia de terceros (D-22). |
| Gestionar categorías (crear, renombrar o desactivar). | La lista es fija y cerrada; ampliarla será un cambio posterior (D-07). |
| Imputar gastos a proyectos o clientes, y registrar proveedor o número de factura. | Alarga el registro y choca con «apuntarlo en segundos» (D-06). |
| Topes de importe por categoría u otras políticas de gasto. | Es política de gastos que el brief no pide; solo se fija una antigüedad máxima (D-09). |
| Borradores y seguimiento del pago o reembolso. | Apuntar es enviar; el pago lo gestiona contabilidad fuera del sistema (D-12). |
| Reabrir un mes cerrado. | Los gastos tardíos se imputan al primer mes abierto (D-10, D-15). |
| Historial de cada edición de un gasto Pendiente. | El brief pide rastrear decisiones, no ediciones (D-16). |
| Integración con un programa contable concreto. | El brief no nombra ninguno; un CSV lo abre cualquier hoja de cálculo (D-17). |

## 4. Usuarios

| Perfil | Rol en el sistema | Qué necesita |
|---|---|---|
| Quien hace el gasto | Miembro (o responsable) | Apuntarlo en el momento, desde el ordenador o el móvil, y olvidarse; saber en qué estado está. |
| Quien lo aprueba | Responsable | Decidir rápido, dejar constancia y ver cuántos gastos esperan decisión. |
| Quien cierra el mes | Responsable | Saber que no queda nada pendiente, cerrar el mes y entregar a contabilidad un fichero sin trabajo manual. |

Las tres figuras pueden coincidir en una persona: un responsable también apunta sus propios gastos. Lo que no puede hacer es decidir sobre ellos (D-20), así que el equipo necesita al menos dos responsables activos.

## 5. Evidencia y supuestos

**Lo que sabemos (fuente: [00-brief.md](00-brief.md)).**

- Los equipos objetivo tienen entre 5 y 30 personas.
- Hoy los gastos se apuntan en hojas propias o en papel, se aprueban por correo o de palabra y se consolidan a mano a final de mes.
- Los dolores declarados son: no hay rastro de las aprobaciones, el cierre cuesta horas, las preguntas sencillas no tienen respuesta rápida y hay gastos que se pierden.
- Los gastos típicos son dietas, desplazamientos, material de oficina y comidas con clientes.

**Supuestos.**

- **[SUPUESTO]** Contabilidad acepta un CSV como formato de entrega.
- **[SUPUESTO]** Apuntar un gasto en menos de 30 segundos y cerrar el mes en menos de 15 minutos son cifras alcanzables y suficientes para el equipo. Están sin medir con usuarios.
- **[SUPUESTO]** 90 días de antigüedad máxima cubren los tickets que aparecen tarde sin aceptar gastos demasiado viejos.
- **[SUPUESTO]** Las cinco categorías fijas (las cuatro del brief más «Otros») cubren la mayoría de los gastos.
- **[SUPUESTO]** Los equipos trabajan en euros.
- **[SUPUESTO]** Todo equipo tiene al menos dos personas dispuestas a ser responsables.

## 6. Decisiones

### A. Alcance

| Id | Decisión | Motivo | Alternativas descartadas |
|---|---|---|---|
| D-01 | La primera versión cubre el ciclo completo en su forma mínima: apuntar, aprobar o rechazar, cerrar el mes y exportar para contabilidad. | Los cuatro criterios de éxito del brief dependen de los tres pasos del ciclo. | Solo apuntar y aprobar (deja sin resolver el cierre de mes). Solo apuntar (deja sin resolver casi todo el brief). |
| D-02 | Los justificantes (foto o PDF del ticket) quedan fuera del MVP. | Gestionar ficheros añade almacenamiento, límites y privacidad, y el brief no lo señala como dolor. | Justificante opcional (mismo coste técnico). Justificante obligatorio (rompe «apuntarlo en segundos»). |
| D-03 | Una instalación sirve a un solo equipo. | Aislar datos entre equipos es complejidad que un MVP de 5 a 30 personas no necesita. | Varios equipos aislados en la misma instalación. |
| D-04 | **Sustituida por D-25.** Una sola aplicación web que funciona bien en el navegador del móvil para apuntar y consultar. Aprobar, cerrar y exportar pueden estar pensados para escritorio. | «Apuntarlo en el momento» exige poder hacerlo desde el móvil. | Solo escritorio (obliga a apuntar más tarde). App móvil nativa (otro producto que construir y publicar). |
| D-25 | Es una sola aplicación web, sin nada que instalar, que se usa desde el navegador del ordenador o del móvil. **Todas las funciones están disponibles en los dos**: apuntar, consultar, aprobar, rechazar, revertir, cerrar el mes, exportar y gestionar cuentas. | Un criterio único y sin ambigüedad. «Apuntarlo en el momento» exige el móvil, y un responsable también puede decidir fuera de la oficina. | Apuntar y consultar en los dos, y el resto solo en el ordenador (un responsable no puede aprobar fuera de la oficina). Solo ordenador (va contra «apuntarlo en el momento»). App móvil nativa (otro producto que construir y publicar). |
| D-05 | No hay avisos fuera de la aplicación. Dentro de ella, los responsables ven cuántos gastos esperan decisión y cada persona ve el estado de los suyos. | Evita depender del envío de correo, coherente con D-22. | Correo al aprobarse o rechazarse un gasto. Recordatorio de cierre por correo a los responsables. |

### B. Datos

| Id | Decisión | Motivo | Alternativas descartadas |
|---|---|---|---|
| D-06 | Un gasto tiene cuatro campos obligatorios: fecha, importe, categoría y concepto. Quien lo apunta queda registrado automáticamente. | Es lo mínimo para responder «cuánto se gastó en dietas» y para que contabilidad lo entienda, sin alargar el registro. | Añadir proyecto o cliente. Añadir proveedor y número de factura. Solo importe y concepto (sin informes por tipo). |
| D-07 | Las categorías son una lista fija y cerrada: Dietas, Desplazamientos, Material de oficina, Comidas con clientes y Otros. | Hace fiables los totales por categoría sin pantalla de gestión. | Categorías gestionadas por los responsables. Texto libre (los informes dejan de ser fiables). |
| D-08 | Los importes se apuntan solo en euros, con dos decimales. Un gasto en otra moneda se apunta ya convertido. | Los totales y la exportación son sumas directas. | Multimoneda con conversión. Moneda configurable por equipo. |
| D-09 | Al apuntar un gasto se rechaza una fecha posterior a hoy, un importe de cero o negativo y una fecha con más de 90 días de antigüedad (valor fijo), contados desde la fecha del gasto hasta el día en que se apunta. | Evita datos imposibles y tickets demasiado viejos; el resto lo decide el responsable al aprobar. | Sin antigüedad máxima. Límite de importe por categoría. 30 o 60 días. Antigüedad configurable por los responsables. |
| D-10 | Un gasto tiene una fecha real y un periodo contable, que pueden ser distintos. Un gasto con fecha en un mes ya cerrado se imputa a un periodo abierto y conserva su fecha real. | Ningún gasto se pierde por llegar tarde y nunca hace falta reabrir un mes ya entregado. | Que un responsable reabra el mes. No permitir apuntarlo (reproduce «los gastos se pierden»). |
| D-11 | El periodo contable lo asigna el sistema, nunca el usuario: es el mes de la fecha si ese mes está abierto y, si no, el primer mes abierto. Al editar un gasto Pendiente se vuelve a calcular con la misma regla y se vuelven a aplicar las validaciones de D-09, contadas desde el día de la edición. | Una regla única y predecible; un error de fecha corregido no deja el gasto en un periodo que no le corresponde. | Siempre el mes en curso (un gasto del día 30 apuntado el día 2 cambia de mes sin necesidad). Que lo elija quien apunta. Fijar el periodo al apuntar y no recalcularlo. |

### C. Reglas de negocio

| Id | Decisión | Motivo | Alternativas descartadas |
|---|---|---|---|
| D-12 | Un gasto nace Pendiente al apuntarlo y un responsable lo pasa a Aprobado o a Rechazado. Rechazar exige un motivo. No hay borrador. | Apuntar es enviar: «apuntarlo y olvidarse». | Estado Borrador previo (riesgo de borradores olvidados al cierre). Estado Pagado o Reembolsado (el pago se gestiona fuera). |
| D-13 | Quien apuntó un gasto puede editarlo o borrarlo solo mientras está Pendiente. Aprobado y Rechazado no se editan; si un rechazo era corregible, se apunta un gasto nuevo. | Ninguna decisión se reescribe. | Que un gasto rechazado se corrija y vuelva a Pendiente. Que nunca se edite (solo borrar y volver a apuntar). |
| D-14 | Un responsable puede devolver un gasto Aprobado o Rechazado a Pendiente, con motivo obligatorio, mientras su periodo esté abierto. Nadie puede revertir decisiones sobre sus propios gastos. | Corrige un error de decisión antes de que llegue a contabilidad, sin borrar el rastro. | No permitir deshacer nunca. Cambiar directamente de Aprobado a Rechazado (mezcla corregir con decidir). |
| D-15 | Los meses se cierran en orden, del más antiguo al más reciente. Un responsable solo puede cerrar un mes si no queda ningún gasto Pendiente cuyo periodo sea ese mes. Un mes cerrado no se reabre: sus gastos no se editan, borran, deciden ni revierten, y no se le asigna ningún gasto nuevo. | Garantiza que ningún gasto llegue al cierre sin estado claro y que lo entregado a contabilidad no cambie. | Arrastrar los pendientes al mes siguiente (un gasto puede saltar de mes sin decidirse). Sin cierre formal (los datos entregados pueden cambiar). |
| D-16 | Cada gasto guarda quién lo apuntó y cuándo, y quién tomó cada decisión o reversión, cuándo y con qué motivo. Las ediciones mientras está Pendiente no se registran. | Es lo que pide el brief: rastrear cualquier decisión. | Historial completo de cada edición (más coste; el brief no lo pide). |
| D-17 | La entrega a contabilidad es un fichero CSV que cualquier hoja de cálculo puede abrir. Solo se puede exportar un mes cerrado. Tiene una fila por cada gasto aprobado cuyo periodo es ese mes, con fecha, periodo, persona, categoría, concepto, importe, quién lo aprobó y cuándo. Los rechazados no se exportan. | Elimina el copiar y pegar; exportar solo meses cerrados garantiza que el fichero no cambie. La columna de periodo explica por qué aparece un gasto con fecha de otro mes. | CSV más un resumen de totales (lo calcula cualquier hoja de cálculo). Formato de un programa contable concreto (el brief no nombra ninguno). CSV sin columna de periodo (los gastos tardíos parecerían errores). |
| D-18 | Dentro de la aplicación, los responsables ven para cualquier periodo los totales por categoría y por persona, con lo aprobado y lo pendiente por separado. Cada miembro ve el total de sus propios gastos. | Responde las preguntas sencillas sin rehacer cálculos. | Solo totales por categoría. Solo un listado filtrable sin totales. Ninguna consulta: usar el CSV. |
| D-26 | Solo se puede cerrar un mes que ya ha terminado (diciembre, a partir del 1 de enero). Completa D-15. | El periodo de un gasto coincide con el mes de su fecha salvo en los gastos tardíos, que es lo que pretende D-10. | Permitir cerrar también el mes en curso (los gastos de los días restantes contarían en el mes siguiente aunque su fecha sea de este). |

### D. Usuarios y permisos

| Id | Decisión | Motivo | Alternativas descartadas |
|---|---|---|---|
| D-19 | Hay dos roles: miembro y responsable. Todo el mundo apunta sus gastos; los responsables, además, aprueban o rechazan, cierran meses, exportan y gestionan cuentas. | Cubre las tres figuras del brief con la mínima configuración. | Tres roles independientes (miembro, aprobador y gestor de cierre). Un aprobador asignado a cada persona (jerarquía). Sin roles (debilita la trazabilidad). |
| D-20 | Nadie aprueba, rechaza ni revierte decisiones sobre sus propios gastos. Por eso el equipo debe tener en todo momento al menos dos responsables activos. | Evita el conflicto de interés y garantiza que los gastos de un responsable siempre tengan quién los decida. | Permitir la autoaprobación dejándola marcada. Permitirla solo cuando haya un único responsable. |
| D-21 | Un miembro solo ve sus propios gastos; los responsables ven todos. | Respeta la privacidad entre compañeros sin restar control. | Que todo el equipo vea todos los gastos. |
| D-22 | Se accede con correo y contraseña. No hay registro abierto: un responsable crea las cuentas, asigna el rol y restablece contraseñas. Los dos primeros responsables se crean al instalar. | Control de quién entra sin depender del envío de correo ni de proveedores externos. | Recuperación de contraseña por correo. Inicio de sesión con Google o Microsoft. |
| D-23 | Una cuenta nunca se borra: un responsable la desactiva y deja de poder entrar, pero sus gastos y las decisiones que tomó siguen intactos. Sus gastos Pendientes siguen su curso normal. No se puede desactivar ni cambiar de rol a un responsable si quedarían menos de dos responsables activos. | La trazabilidad no se rompe con las bajas y se mantiene D-20. | Borrar la cuenta con sus gastos (destruye el rastro). Dejar las bajas fuera del MVP (cambiar la contraseña no es una baja seria). |
| D-27 | Al crear una cuenta o restablecer su contraseña, el responsable fija una contraseña temporal, y la persona está obligada a cambiarla en su siguiente acceso antes de hacer nada más. Además, cualquiera puede cambiar su propia contraseña cuando quiera. Completa D-22. | El responsable nunca conoce la contraseña definitiva de nadie, así que no puede actuar en nombre de otro y la trazabilidad se mantiene. | Permitir solo el cambio voluntario (si no se cambia, el responsable la sigue conociendo). No permitir el cambio propio (el responsable conoce la contraseña de todos). |

### E. Objetivo

| Id | Decisión | Motivo | Alternativas descartadas |
|---|---|---|---|
| D-24 | Criterios de éxito: apuntar un gasto en menos de 30 segundos, tanto desde el ordenador como desde el móvil; cerrar un mes y exportarlo en menos de 15 minutos para un equipo de 30 personas; el 100 % de los gastos de un mes cerrado tiene estado final y decisión rastreable. Las dos primeras cifras son **[SUPUESTO]** hasta medirlas con usuarios. | Hace verificable el éxito que el brief describe solo en cualitativo. | Cifras más ambiciosas (15 segundos y 5 minutos). Mantener solo criterios cualitativos (sin objetivo verificable). |

### Ciclo de vida de un gasto

```mermaid
stateDiagram-v2
    [*] --> Pendiente: apuntar (se asigna el periodo)
    Pendiente --> Pendiente: editar (se recalcula el periodo)
    Pendiente --> [*]: borrar (quien lo apuntó)
    Pendiente --> Aprobado: aprobar (otro responsable)
    Pendiente --> Rechazado: rechazar con motivo (otro responsable)
    Aprobado --> Pendiente: revertir con motivo (periodo abierto)
    Rechazado --> Pendiente: revertir con motivo (periodo abierto)
    Aprobado --> [*]: cierre del periodo (exportable)
    Rechazado --> [*]: cierre del periodo (no se exporta)
```

### Asignación del periodo contable

```mermaid
flowchart TD
    A[Apuntar o editar un gasto] --> B{¿Fecha futura, importe ≤ 0<br/>o más de 90 días?}
    B -- Sí --> X[Se rechaza]
    B -- No --> C{¿El mes de la fecha<br/>está abierto?}
    C -- Sí --> D[Periodo = mes de la fecha]
    C -- No --> E[Periodo = primer mes abierto]
```

## 7. Requisitos de alto nivel

| Id | Requisito | Decisiones |
|---|---|---|
| R-01 | Cualquier persona con cuenta activa puede apuntar un gasto propio con fecha, importe en euros, categoría de la lista fija y concepto. El gasto queda Pendiente. | D-01, D-06, D-07, D-08, D-12 |
| R-02 | El sistema rechaza un gasto con fecha futura, importe de cero o negativo, o fecha con más de 90 días de antigüedad. | D-09 |
| R-03 | El sistema asigna a cada gasto su periodo contable con la regla única de asignación, al apuntarlo y al editarlo. | D-10, D-11 |
| R-04 | Quien apuntó un gasto puede editarlo o borrarlo mientras está Pendiente y su periodo está abierto. | D-13, D-15 |
| R-05 | Un responsable puede aprobar o rechazar, con motivo obligatorio al rechazar, los gastos Pendientes de otras personas. | D-12, D-19, D-20 |
| R-06 | Un responsable puede devolver a Pendiente, con motivo, un gasto Aprobado o Rechazado de otra persona mientras su periodo está abierto. | D-14, D-20 |
| R-07 | Cada gasto muestra quién lo apuntó y cuándo, y quién tomó cada decisión o reversión, cuándo y con qué motivo. | D-16 |
| R-08 | Cada miembro ve sus propios gastos con su estado; los responsables ven todos los gastos y cuántos esperan decisión. | D-05, D-21 |
| R-09 | Un responsable puede cerrar el mes abierto más antiguo si ya ha terminado y no tiene gastos Pendientes; a partir de entonces, ningún gasto de ese periodo cambia. | D-15, D-26 |
| R-10 | Un responsable puede exportar en CSV los gastos aprobados de un mes cerrado, con fecha, periodo, persona, categoría, concepto, importe, quién lo aprobó y cuándo. | D-17 |
| R-11 | Los responsables pueden consultar, para cualquier periodo, los totales por categoría y por persona, separando lo aprobado de lo pendiente; cada miembro puede consultar el total de sus propios gastos. | D-18, D-21 |
| R-12 | Solo se entra con correo y contraseña de una cuenta activa. | D-22, D-23 |
| R-13 | Un responsable puede crear cuentas, asignar el rol, restablecer contraseñas (fijando una temporal) y desactivar cuentas, sin dejar nunca menos de dos responsables activos. | D-19, D-20, D-22, D-23, D-27 |
| R-14 | Todo lo que permiten R-01 a R-13 y R-15 se puede hacer desde el navegador del ordenador y desde el del móvil, sin instalar nada. | D-25 |
| R-15 | Cada persona puede cambiar su propia contraseña; con una contraseña temporal, está obligada a cambiarla antes de poder hacer nada más. | D-27 |

## 8. Riesgos

| Id | Riesgo | Mitigación |
|---|---|---|
| RK-01 | Un gasto con fecha de un mes y periodo de otro confunde a contabilidad o a los responsables. | La exportación incluye fecha y periodo (D-17); el glosario define ambos términos. |
| RK-02 | Un equipo muy pequeño no tiene dos personas dispuestas a ser responsables y la regla de D-20 le resulta una barrera. | Se exigen dos responsables desde la instalación (D-22) y no se permite bajar de dos (D-23); revisar la regla si aparece en uso real. |
| RK-03 | Un gasto Pendiente olvidado bloquea el cierre del mes. | Los responsables ven cuántos gastos esperan decisión (D-05) y, al haber al menos dos, siempre hay quién decida, también los gastos de un responsable (D-20). |
| RK-04 | Un error detectado después del cierre (por ejemplo, un gasto aprobado por error) ya no se puede corregir en el sistema. | La reversión antes del cierre (D-14) cubre el caso habitual; lo demás se corrige en contabilidad. Revisar la reapertura si aparece en uso real. |
| RK-05 | Sin recuperación de contraseña por correo, quien la olvida depende de un responsable. | Siempre hay al menos dos responsables activos que pueden restablecerla (D-20, D-22). |
| RK-06 | Sin justificante, se aprueban gastos sin evidencia. | El responsable puede rechazar con motivo (D-12); el justificante es candidato para la siguiente versión (D-02). |
| RK-07 | Las cifras del objetivo (30 segundos y 15 minutos) no se cumplen o no son las adecuadas. | Medirlas con usuarios al validar los slices de registro y de cierre (D-24). |

## 9. Preguntas abiertas

Ninguna.

## Anexo A. Glosario

| Término | Significado en esta iniciativa |
|---|---|
| Gasto | Un desembolso menor hecho por una persona del equipo: fecha, importe en euros, categoría y concepto. |
| Fecha del gasto | El día real en que se hizo el gasto. La escribe quien lo apunta. |
| Periodo contable | El mes en que cuenta un gasto para el cierre y la exportación. Lo asigna el sistema: el mes de la fecha si está abierto y, si no, el primer mes abierto. |
| Categoría | Una de las cinco de la lista fija: Dietas, Desplazamientos, Material de oficina, Comidas con clientes, Otros. |
| Miembro | Persona del equipo que apunta y consulta sus propios gastos. |
| Responsable | Persona del equipo que, además de apuntar sus gastos, decide sobre los de los demás, cierra meses, exporta y gestiona cuentas. |
| Pendiente | Estado de un gasto apuntado sobre el que nadie ha decidido todavía. |
| Aprobado | Estado de un gasto que un responsable ha aceptado. Es el único que se exporta. |
| Rechazado | Estado de un gasto que un responsable no ha aceptado, siempre con motivo. |
| Decisión | Aprobar o rechazar un gasto. Queda registrado quién, cuándo y, al rechazar, el motivo. |
| Reversión | Devolver un gasto Aprobado o Rechazado a Pendiente, con motivo, mientras su periodo está abierto. |
| Cierre de mes | Acción de un responsable que deja un periodo cerrado; solo es posible si el mes ya ha terminado, no tiene gastos Pendientes y es el más antiguo abierto. |
| Periodo cerrado | Mes ya cerrado: sus gastos no cambian y no recibe gastos nuevos. |
| Exportación | Fichero CSV con los gastos aprobados de un periodo cerrado, para entregar a contabilidad. |
| Cuenta desactivada | Cuenta que ya no puede entrar, pero cuyos gastos y decisiones se conservan. |
| Contraseña temporal | Contraseña que fija un responsable al crear una cuenta o restablecerla; su titular está obligado a cambiarla en el siguiente acceso. |

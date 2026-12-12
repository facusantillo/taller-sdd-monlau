# Datos de demostración

Un conjunto de datos inventados para ver la aplicación funcionando con todo lo que hace hoy: cuentas de los dos roles, gastos en todos los estados, historial de decisiones y gastos de más de un mes. Lo carga [`scripts/demo-seed.mts`](../../scripts/demo-seed.mts).

## Cómo cargarlos

Con Docker Desktop abierto, desde la raíz del repo:

```bash
npm run db:up
npm run demo
```

`npm run demo` aplica las migraciones, **borra todo lo que haya en tu base local** (cuentas, sesiones, gastos e instalación), carga los datos de la demo y arranca la API y la interfaz, como `npm run dev`. Abre `http://localhost:5173`. Para pararlo, Ctrl+C, y si queda algo escuchando, `npm run stop`.

- Los datos se quedan en la base: la próxima vez basta con `npm run dev`. Si vuelves a ejecutar `npm run demo`, empiezas de cero.
- Para ver los datos sin tocar la base: `node scripts/demo-seed.mts --dry-run`.
- Para volver a una instalación normal, con tus propios responsables: ejecuta `npm run setup` (con tu `.env`) sobre una base vacía.

## Cuentas

**Contraseña de todas: `Demo-Monlau-2026`.** Ninguna pide cambiar la contraseña al entrar.

| Persona | Correo | Rol |
|---|---|---|
| Ana García | `ana@equipo.test` | Responsable |
| Luis Martín | `luis@equipo.test` | Responsable |
| Marta Ruiz | `marta@equipo.test` | Miembro |
| Javier López | `javier@equipo.test` | Miembro |
| Lucía Fernández | `lucia@equipo.test` | Miembro |
| Pablo Sánchez | `pablo@equipo.test` | Miembro |

Mes de inicio de la instalación: **noviembre de 2026**.

## Gastos (16)

| Periodo | Fecha | Importe | Estado | Quién | Concepto | Detalle |
|---|---|---|---|---|---|---|
| 2026-11 | 28/10 | 23,40 € | Aprobado | Marta | Tren a Girona para visitar a un cliente | **Fecha de octubre, periodo de noviembre** (D-10). Aprobó Ana |
| 2026-11 | 05/11 | 86,50 € | Aprobado | Javier | Comida con un cliente | Aprobó Luis |
| 2026-11 | 07/11 | 18,90 € | Aprobado | Lucía | Cuadernos y rotuladores para la formación | Aprobó Ana |
| 2026-11 | 12/11 | 32,00 € | Aprobado | Pablo | Dieta del viaje a Valencia | Aprobó Luis |
| 2026-11 | 14/11 | 41,20 € | Rechazado | Marta | Taxi al aeropuerto | Luis: «Falta el ticket» |
| 2026-11 | 18/11 | 15,00 € | Aprobado | Ana | Parking de la reunión trimestral | Gasto de una responsable, aprobado por el otro |
| 2026-11 | 20/11 | 12,75 € | Rechazado | Javier | Mensajería urgente de documentación | Ana: «Lo paga el cliente: no es un gasto del equipo» |
| 2026-11 | 25/11 | 9,60 € | **Pendiente** | Lucía | Café con una clienta potencial | **Pendiente de un mes anterior**: sale en «Pendientes de todos los meses» |
| 2026-11 | 27/11 | 27,99 € | Aprobado | Luis | Ratón y alfombrilla | Aprobó Ana |
| 2026-12 | 01/12 | 25,00 € | **Pendiente** | Marta | Dieta de la jornada de formación | |
| 2026-12 | 02/12 | 16,64 € | **Pendiente** | Pablo | Kilometraje a un proveedor (64 km) | |
| 2026-12 | 03/12 | 112,30 € | **Pendiente** | Javier | Comida de cierre de proyecto | Buen candidato para rechazarlo en la demo |
| 2026-12 | 04/12 | 64,90 € | Aprobado | Lucía | Tóner de la impresora | Aprobó Luis |
| 2026-12 | 05/12 | 38,00 € | **Pendiente** | Ana | Dieta del viaje a Madrid | **Propio de Ana**: «Tuyo»; en su detalle solo puede Editar o Borrar, no decidir. Luis sí puede |
| 2026-12 | 09/12 | 19,80 € | **Pendiente** | Luis | Taxi a la reunión con proveedores | Propio de Luis |
| 2026-12 | 09/12 | 14,99 € | Rechazado | Marta | Suscripción mensual a una herramienta de diseño | Ana: «Va en el presupuesto de software, no en gastos menores» |

**Contador de Pendientes:** Ana ve **5** (no cuenta su dieta de Madrid) y Luis ve **5** (no cuenta su taxi).

## Un recorrido de cinco minutos

1. **Entra como Marta** (miembro). En «Mis gastos»:
   - noviembre: el tren a Girona, con fecha de octubre pero en noviembre (el mes de inicio de la instalación), y el taxi rechazado con su motivo;
   - diciembre: la dieta pendiente y la suscripción rechazada.
2. **Apunta un gasto nuevo como Marta**, por ejemplo «Taxi a la estación», 12,50 €, Desplazamientos, con la fecha de hoy. Sale como Pendiente.
3. **Sal y entra como Ana** (responsable):
   - el inicio dice «**6** gastos esperan tu decisión» (los 5 de antes más el de Marta);
   - «Gastos del equipo» abre en «Pendientes de todos los meses», con el café de Lucía de noviembre y un filtro por persona;
   - su dieta de Madrid lleva la marca «Tuyo»: en su detalle solo puede Editar o Borrar, no Aprobar ni Rechazar.
4. **Decide como Ana:** aprueba el taxi nuevo de Marta y rechaza la comida de cierre de Javier con un motivo. Abre el detalle: el historial dice quién decidió, cuándo y por qué.
5. **Entra como Luis** y comprueba que él sí puede aprobar la dieta de Ana: nadie decide sobre sus propios gastos.

# FAIL-0005: Una prueba manual perdió el estado «antes» porque el paso irreversible se hizo primero

- Fecha: 2026-12-09
- Detectado en: `add-installation-and-login` (S-01), en la validación manual
- Registra: Facundo Santillo Alarcon

## Síntoma

`npm run dev` tenía que avisar de que la instalación estaba pendiente cuando la base de datos no tiene cuentas. La persona ejecutó `npm run setup` (salió con 0) antes de que nadie lanzara `npm run dev` contra la base vacía. El aviso real no llegó a verse. Quedó en `VALIDATION.md` §7 como limitación, cubierto solo por `dev.test.mjs` y por el `--check` que dio 3 antes de instalar.

## Causa raíz

La tarea `[MANUAL]` enumeraba lo que había que comprobar, pero no en qué orden. Una instalación no se deshace, así que todo lo que se observa «antes» tiene que ir antes del paso irreversible. Ninguna regla de `openspec/config.yaml` lo pedía.

## Corrección

Ninguna en el change: se aceptó como limitación conocida. Para verlo habría que vaciar la base de datos.

## Prevención

`openspec/config.yaml`, `rules.tasks`: una tarea `[MANUAL]` que observa un estado antes y después de un paso irreversible (instalar, migrar, borrar, cerrar un periodo) lista sus comprobaciones en orden y nombra el paso irreversible. Para repetir el «antes» sin tocar los datos de la persona está `npm run e2e:db` (ver FAIL-0008).

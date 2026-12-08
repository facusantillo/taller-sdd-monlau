# Proposal

## Why

Completa el slice **S-01: Instalar y entrar** (issue #8) de [`03-slices.md`](../../../docs/initiatives/expense-tracker-mvp/03-slices.md). Su sub-issue es #21 y es el último change del slice. Cubre RF-19 y la parte de RF-24 de la pantalla de cambio de contraseña.

Hoy un responsable recién instalado entra con la contraseña temporal que eligió quien instaló, y se queda con ella para siempre: la pantalla de inicio le avisa de que es temporal, pero no puede cambiarla. Mientras tanto, quien instaló conoce su contraseña y puede actuar en su nombre, justo lo que D-27 quiere impedir. Nadie puede cambiar tampoco su contraseña por voluntad propia, ni siquiera si cree que alguien la ha visto o si ha dejado una sesión abierta en un móvil ajeno (RK-11). Sin esto, S-01 no se puede cerrar y los slices siguientes nacerían sin la protección de la contraseña temporal.

## What Changes

- **Cambio de la propia contraseña** (RF-19, D-27, D-40): cualquier persona con sesión cambia su contraseña indicando la actual y la nueva.
  - La nueva cumple la política de D-40: al menos 12 caracteres y sin reglas de composición.
  - La nueva MUST ser distinta de la actual, también en el cambio obligatorio (decidido por la persona): si no, la contraseña temporal podría quedarse como definitiva.
  - Al cambiarla, la cuenta deja de tener contraseña temporal.
- **Cambiar la contraseña cierra las demás sesiones** (D-30): la sesión desde la que se cambia sigue abierta; las de los demás dispositivos dejan de valer al momento.
- **Contraseña temporal obligatoria** (D-27, S-01-G2): con contraseña temporal, toda operación que exige sesión responde `403 PASSWORD_CHANGE_REQUIRED`, salvo consultar el perfil (`GET /me`), cambiar la contraseña (`PUT /me/password`) y cerrar la sesión (`DELETE /session`). Desde este change, toda ruta nueva queda bloqueada por defecto.
- **Límite de intentos fallidos al cambiar la contraseña** (decidido por la persona): 5 contraseñas actuales incorrectas en 15 minutos bloquean el cambio de contraseña de esa cuenta durante 15 minutos, con `429 TOO_MANY_ATTEMPTS` y `Retry-After`, aunque la contraseña actual sea correcta. Así, quien robe una cookie de sesión no puede probar contraseñas a ciegas para descubrir la real. No bloquea el inicio de sesión ni cierra ninguna sesión.
- **Pantalla de cambio de contraseña** (RF-24, D-39):
  - Con contraseña temporal, la interfaz muestra esta pantalla nada más entrar, en lugar de la de inicio, sin opción de saltarla; solo se puede cambiar la contraseña o cerrar la sesión.
  - Sin contraseña temporal, la pantalla de inicio ofrece «Cambiar contraseña», con la opción de cancelar.
  - La pantalla pide la contraseña actual, la nueva y la nueva repetida, comprueba la política y que las dos nuevas coincidan antes de enviar, y explica cada error en español. Se usa igual en un móvil de 360 px y en el escritorio.
  - Desaparece el aviso «Tu contraseña es temporal…» de la pantalla de inicio: con contraseña temporal ya no se llega a ella.
- **Documentos de la iniciativa** (se aprueban con esta propuesta): en `02-solution.md`, la fila de `PUT /api/v1/me/password` de la sección 4.1 dice que responde `204`, que cierra las demás sesiones y que sus errores son `400 VALIDATION_ERROR` (al menos 12 caracteres y distinta de la actual), `403 INVALID_CURRENT_PASSWORD` y `429 TOO_MANY_ATTEMPTS` (con `Retry-After`). La mitigación de RK-09 cita también el límite del cambio de contraseña.

### Endpoints `/api/v1`

| Método | Ruta | Cambio | Quién puede llamarla |
|---|---|---|---|
| PUT | `/api/v1/me/password` | Nuevo. Cambia la contraseña con `{ currentPassword, newPassword }`, quita la contraseña temporal, cierra las demás sesiones de la persona y responde `204`. Errores: `400 VALIDATION_ERROR` (campos que faltan, nueva demasiado corta o igual a la actual), `401 UNAUTHENTICATED`, `403 INVALID_CURRENT_PASSWORD` y `429 TOO_MANY_ATTEMPTS` con `Retry-After`. | Cualquier persona con sesión, también con contraseña temporal. |
| GET | `/api/v1/me` | Sin cambios de contrato. Se sigue pudiendo llamar con contraseña temporal. | Cualquier persona con sesión. |
| DELETE | `/api/v1/session` | Sin cambios de contrato. Se sigue pudiendo llamar con contraseña temporal. | Cualquier persona con sesión. |
| Cualquier otra que exija sesión | — | Con contraseña temporal responde `403 PASSWORD_CHANGE_REQUIRED`. Hoy no existe ninguna; la regla se aplica a todas las que lleguen. | — |

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `accounts`: se añaden el cambio de la propia contraseña, su política, el cierre de las demás sesiones, el límite de intentos del cambio, la regla de la contraseña temporal obligatoria y la pantalla de cambio de contraseña. Cambian los requisitos «Pantalla de acceso» (con contraseña temporal, lleva a la pantalla de cambio) y «Pantalla de inicio y salida» (pierde el aviso de contraseña temporal y gana el botón «Cambiar contraseña»).

`platform` no cambia: su «Pantalla de disponibilidad» deja a la capacidad `accounts` la elección de la pantalla que sigue.

## Out of scope

- Restablecer la contraseña de otra persona (la fija un responsable como temporal) y cerrar sus sesiones al hacerlo: van en `add-password-reset` (#28), en S-05.
- Crear, modificar, desactivar y reactivar cuentas: van en `add-account-management` (#27), en S-05.
- Recuperar la contraseña por correo: no-objetivo del PRD (D-22).
- Reglas de composición, comprobar la contraseña contra listas de contraseñas filtradas o un medidor de fortaleza: D-40 las descarta.
- Caducidad periódica de las contraseñas u obligar a no repetir contraseñas anteriores.
- Guardar el límite de intentos en la base de datos: vive en la memoria del servidor, como el del inicio de sesión (D-59).
- Un router en la interfaz: la pantalla de cambio se elige con el mismo estado que las de acceso e inicio.

## Impact

- **Código nuevo o cambiado:** `src/backend/` (capas `domain`, `application`, `infrastructure` y `api`, y `main.ts`) y `src/frontend/app/` (cliente de la API, pantalla nueva de cambio de contraseña, `HomeScreen`, `App` y estilos).
- **Base de datos:** sin cambios en el esquema ni migraciones nuevas; se usan los campos `passwordHash` y `mustChangePassword` y la tabla de sesiones que ya existen.
- **Dependencias nuevas:** ninguna.
- **Documentación y fuentes de verdad:** `02-solution.md` (sección 4.1 y RK-09) y, al archivar, la fila de S-01 en la tabla de progreso de `03-slices.md`. La PR cierra #21 y, por ser el último change del slice, #8; su `VALIDATION.md` cubre el gate de S-01.

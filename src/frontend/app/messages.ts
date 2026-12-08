/** Texts shared by several screens, identical to the spec. */
export const UNAVAILABLE_MESSAGE = "El servicio no está disponible. Inténtalo de nuevo en unos minutos.";

/** The message for a failure limit (D-59, D-68), in whole minutes rounded up, at least 1. */
export function tooManyAttemptsMessage(retryAfterSeconds: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Demasiados intentos fallidos. Vuelve a intentarlo dentro de ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`;
}

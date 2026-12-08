/** Minimal server log. In production it is `console`; tests pass a spy. */
export interface Logger {
  error(...args: unknown[]): void;
  info(...args: unknown[]): void;
}

/**
 * Port: checks that the database answers. Implemented in infrastructure.
 * Resolves when the database responds; rejects otherwise.
 */
export interface DatabaseHealthProbe {
  ping(): Promise<void>;
}

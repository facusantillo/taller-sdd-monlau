/**
 * Port: the current instant. No date rule reads the system clock directly
 * (rule 6.5): production injects the system clock and the tests a fixed one.
 */
export interface Clock {
  now(): Date;
}

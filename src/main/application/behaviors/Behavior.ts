// Behavior.ts – One step of the chain every request runs through before its handler (ADR-002). A behavior
// calls next with the input for the rest of the chain, or throws.
import type { AnyRequestType } from '../abstractions/Mediator.ts';

export type Next = (input: unknown) => Promise<unknown>;

export interface Behavior {
  handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown>;
}

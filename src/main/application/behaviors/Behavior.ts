import type { AnyRequestType } from '../abstractions/Mediator.ts';

export type Next = (input: unknown) => Promise<unknown>;

export interface Behavior {
  handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown>;
}

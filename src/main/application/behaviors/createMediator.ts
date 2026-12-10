// createMediator.ts – The mediator: finds the handler of a request type and runs the request through the
// behaviors, in the order given, then the handler.
import type { AnyRequestType, Mediator, RequestHandler, RequestType } from '../abstractions/Mediator.ts';
import type { Behavior, Next } from './Behavior.ts';

export type Registration = readonly [AnyRequestType, RequestHandler<never, unknown>];

// Keeps the request type and its handler together, so a wrong pair does not compile.
export const register = <TInput, TResponse, TRaw>(
  type: RequestType<TInput, TResponse, TRaw>,
  handler: RequestHandler<TInput, TResponse>,
): Registration => [type, handler as RequestHandler<never, unknown>];

export function createMediator(registrations: Registration[], behaviors: Behavior[]): Mediator {
  const handlers = new Map<string, RequestHandler<never, unknown>>();
  for (const [type, handler] of registrations) {
    if (handlers.has(type.name)) throw new Error(`Two handlers for ${type.name}`);
    handlers.set(type.name, handler);
  }
  return {
    send<TInput, TResponse, TRaw>(type: RequestType<TInput, TResponse, TRaw>, input: TRaw): Promise<TResponse> {
      const handler = handlers.get(type.name);
      if (!handler) return Promise.reject(new Error(`No handler for ${type.name}`));
      const last: Next = (value) => handler.handle(value as never);
      const chain = behaviors.reduceRight<Next>(
        (next, behavior) => (value) => behavior.handle(type, value, next),
        last,
      );
      return chain(input) as Promise<TResponse>;
    },
  };
}

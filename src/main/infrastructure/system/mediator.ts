import type { Actor } from '../../application/abstractions/ICurrentActor.ts';
import type { Mediator } from '../../application/abstractions/Mediator.ts';

let sendAs: ((actor: Actor) => Mediator) | null = null;

export function useMediator(fn: (actor: Actor) => Mediator): void {
  sendAs = fn;
}

export function mediatorFor(actor: Actor): Mediator {
  if (!sendAs) throw new Error('No mediator: the composition root plugs it in (useMediator)');
  return sendAs(actor);
}

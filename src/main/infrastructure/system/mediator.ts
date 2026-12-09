// mediator.ts – How infrastructure that runs on its own sends commands and queries: Ibis' conversations (a
// practice answer, a plan form, the overview) and a checked worksheet (it ticks off its step). The composition
// root plugs the mediator in at start; infrastructure never imports the entry points.
import type { Actor } from "../../application/abstractions/ICurrentActor.ts";
import type { Mediator } from "../../application/abstractions/Mediator.ts";

let sendAs: ((actor: Actor) => Mediator) | null = null;

export function useMediator(fn: (actor: Actor) => Mediator): void {
  sendAs = fn;
}

export function mediatorFor(actor: Actor): Mediator {
  if (!sendAs) throw new Error("No mediator: the composition root plugs it in (useMediator)");
  return sendAs(actor);
}

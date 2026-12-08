// AsyncActorContext.ts – The actor of the request that runs right now. The entry point sets it with run(); it
// follows the request through every await (Node's AsyncLocalStorage), so two requests at once never mix.
import { AsyncLocalStorage } from "node:async_hooks";
import type { Actor, ICurrentActor } from "../../application/abstractions/ICurrentActor.ts";
import type { ParentsLock } from "../auth/ParentsLock.ts";

export class AsyncActorContext implements ICurrentActor {
  readonly #current = new AsyncLocalStorage<Actor>();

  private readonly parents: Pick<ParentsLock, "isOpen" | "touch">;


  constructor(parents: Pick<ParentsLock, "isOpen" | "touch">) {

    this.parents = parents;

  }

  run<T>(actor: Actor, work: () => Promise<T>): Promise<T> {
    return this.#current.run(actor, work);
  }

  get actor(): Actor {
    const actor = this.#current.getStore();
    if (!actor) throw new Error("No actor: send requests through mediatorFor(actor)");
    return actor;
  }

  parentsPresent(): boolean {
    return this.parents.isOpen();
  }

  keepParentsPresent(): void {
    this.parents.touch();
  }
}

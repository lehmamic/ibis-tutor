// UnitOfWorkBehavior.ts – A command for a kid runs alone: it takes the kid's locks, lets the handler change what it
// loads, saves the changed files (each one atomically) and only then writes the domain events (ADR-003). A handler
// that throws saves nothing and tells nothing; a save that fails partway can leave the files already written. Ibis'
// own changes are no news for Ibis. Queries take no lock.
import type { ICurrentActor } from "../abstractions/ICurrentActor.ts";
import type { IEventLog } from "../abstractions/IEventLog.ts";
import type { ILockManager, LockScope } from "../abstractions/ILockManager.ts";
import type { IUnitOfWorkParticipant } from "../abstractions/IUnitOfWork.ts";
import type { AnyRequestType } from "../abstractions/Mediator.ts";
import type { Behavior, Next } from "./Behavior.ts";

const kidIdOf = (input: unknown): string | undefined => {
  const id = (input as { kidId?: unknown } | null)?.kidId;
  return typeof id === "string" ? id : undefined;
};

export class UnitOfWorkBehavior implements Behavior {
  private readonly locks: ILockManager;
  private readonly participants: IUnitOfWorkParticipant[];
  private readonly events: IEventLog;
  private readonly actor: ICurrentActor;

  constructor(locks: ILockManager, participants: IUnitOfWorkParticipant[], events: IEventLog, actor: ICurrentActor) {
    this.locks = locks;
    this.participants = participants;
    this.events = events;
    this.actor = actor;
  }

  handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown> {
    const kidId = kidIdOf(input);
    if (type.kind !== "command" || kidId === undefined) return next(input);
    const actor = this.actor.actor;
    const scopes: LockScope[] = type.contentLock?.(input, actor) ? ["content", "plan"] : ["plan"];
    return this.locks.run(kidId, scopes, async () => {
      for (const p of this.participants) p.begin(kidId);
      try {
        const result = await next(input);
        const events = [];
        for (const p of this.participants) events.push(...(await p.commit(kidId)));
        if (events.length && actor !== "ibis") await this.events.write(kidId, events);
        return result;
      } finally {
        for (const p of this.participants) p.end(kidId);
      }
    });
  }
}

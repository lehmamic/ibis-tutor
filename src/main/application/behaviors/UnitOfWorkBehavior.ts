// UnitOfWorkBehavior.ts – A command for a kid runs alone: it takes the kid's locks, lets the handler change what it
// loads, runs the reactions to the domain events it raised (another aggregate follows), saves the changed files
// (each one atomically, in the order of the participants), runs the after-commit reactions (content outside the
// participants follows) and only then writes the domain events (ADR-003). A handler or reaction before the save
// that throws saves nothing and tells nothing; a save that fails partway can leave the files already written. The
// aggregates are saved once the after-commit reactions run, so one that fails is logged, the others still run, the
// events are written and the command succeeds (an old topic id still leads to the new topic through `mergedInto`).
// Until content is an aggregate (CA 7), MoveMaterial retags the content itself before the save. Ibis' own changes
// are no news for Ibis. Queries and requests with unitOfWork false (they only drive a running Ibis conversation,
// which sends its own commands) take no lock.
import type { DomainEvent } from "../../domain/DomainEvent.ts";
import type { ICurrentActor } from "../abstractions/ICurrentActor.ts";
import type { IDomainEventReaction } from "../abstractions/IDomainEventReaction.ts";
import type { IEventLog } from "../abstractions/IEventLog.ts";
import type { ILockManager, LockScope } from "../abstractions/ILockManager.ts";
import type { ILogger } from "../abstractions/ILogger.ts";
import type { IUnitOfWorkParticipant } from "../abstractions/IUnitOfWork.ts";
import type { AnyRequestType } from "../abstractions/Mediator.ts";
import type { Behavior, Next } from "./Behavior.ts";

// Reactions that raise events again and again are a bug: stop instead of looping.
export const MAX_REACTION_ROUNDS = 10;

const kidIdOf = (input: unknown): string | undefined => {
  const id = (input as { kidId?: unknown } | null)?.kidId;
  return typeof id === "string" ? id : undefined;
};

export class UnitOfWorkBehavior implements Behavior {
  private readonly locks: ILockManager;
  private readonly participants: IUnitOfWorkParticipant[];
  private readonly events: IEventLog;
  private readonly actor: ICurrentActor;
  private readonly logger: ILogger;
  private readonly reactions: IDomainEventReaction[];

  constructor(locks: ILockManager, participants: IUnitOfWorkParticipant[], events: IEventLog, actor: ICurrentActor, logger: ILogger, reactions: IDomainEventReaction[] = []) {
    this.locks = locks;
    this.participants = participants;
    this.events = events;
    this.actor = actor;
    this.logger = logger;
    this.reactions = reactions;
  }

  handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown> {
    const kidId = kidIdOf(input);
    if (type.kind !== "command" || type.unitOfWork === false || kidId === undefined) return next(input);
    const actor = this.actor.actor;
    const scopes: LockScope[] = [...(type.contentLock?.(input, actor) ? ["content" as const] : []), "plan", ...(type.profileLock ? ["profile" as const] : [])];
    return this.locks.run(kidId, scopes, async () => {
      for (const p of this.participants) p.begin(kidId);
      try {
        const result = await next(input);
        const events = await this.react(kidId);
        for (const p of this.participants) await p.commit(kidId);
        await this.afterCommit(kidId, events);
        if (events.length && actor !== "ibis") await this.events.write(kidId, events);
        return result;
      } finally {
        for (const p of this.participants) p.end(kidId);
      }
    });
  }

  private async react(kidId: string): Promise<DomainEvent[]> {
    const all: DomainEvent[] = [];
    for (let round = 0; ; round++) {
      const fresh = this.participants.flatMap((p) => p.pendingEvents(kidId));
      if (!fresh.length) return all;
      if (round === MAX_REACTION_ROUNDS) throw new Error(`Domain event reactions still raise events after ${MAX_REACTION_ROUNDS} rounds`);
      all.push(...fresh);
      for (const event of fresh) for (const r of this.reactions) if (!r.afterCommit && r.type === event.type) await r.react(kidId, event);
    }
  }

  private async afterCommit(kidId: string, events: DomainEvent[]): Promise<void> {
    for (const event of events) {
      for (const r of this.reactions) {
        if (!r.afterCommit || r.type !== event.type) continue;
        try {
          await r.react(kidId, event);
        } catch (error) {
          this.logger.error(`After-commit reaction to ${event.type} failed for ${kidId}`, error);
        }
      }
    }
    if (this.participants.some((p) => p.pendingEvents(kidId).length)) throw new Error("An after-commit reaction raised domain events");
  }
}

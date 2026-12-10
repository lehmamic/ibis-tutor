import type { DomainEvent } from '../../domain/DomainEvent.ts';
import type { IAfterCommitSteps } from '../abstractions/IAfterCommit.ts';
import type { ICurrentActor } from '../abstractions/ICurrentActor.ts';
import type { IDomainEventHandler } from '../abstractions/IDomainEventHandler.ts';
import type { IEventLog } from '../abstractions/IEventLog.ts';
import type { ILockManager, LockScope } from '../abstractions/ILockManager.ts';
import type { ILogger } from '../abstractions/ILogger.ts';
import type { IUnitOfWorkParticipant } from '../abstractions/IUnitOfWork.ts';
import type { AnyRequestType } from '../abstractions/Mediator.ts';
import type { Behavior, Next } from './Behavior.ts';

export const MAX_HANDLER_ROUNDS = 10;

const kidIdOf = (input: unknown): string | undefined => {
  const id = (input as { kidId?: unknown } | null)?.kidId;
  return typeof id === 'string' ? id : undefined;
};

export class UnitOfWorkBehavior implements Behavior {
  private readonly locks: ILockManager;
  private readonly participants: IUnitOfWorkParticipant[];
  private readonly events: IEventLog;
  private readonly actor: ICurrentActor;
  private readonly logger: ILogger;
  private readonly eventHandlers: IDomainEventHandler[];
  private readonly afterCommitSteps: IAfterCommitSteps | undefined;

  constructor(
    locks: ILockManager,
    participants: IUnitOfWorkParticipant[],
    events: IEventLog,
    actor: ICurrentActor,
    logger: ILogger,
    eventHandlers: IDomainEventHandler[] = [],
    afterCommitSteps?: IAfterCommitSteps,
  ) {
    this.locks = locks;
    this.participants = participants;
    this.events = events;
    this.actor = actor;
    this.logger = logger;
    this.eventHandlers = eventHandlers;
    this.afterCommitSteps = afterCommitSteps;
  }

  handle(type: AnyRequestType, input: unknown, next: Next): Promise<unknown> {
    const kidId = kidIdOf(input);
    if (type.kind !== 'command' || type.unitOfWork === false || kidId === undefined) return next(input);
    const actor = this.actor.actor;
    const scopes: LockScope[] = [
      ...(type.contentLock?.(input, actor) ? ['content' as const] : []),
      'plan',
      ...(type.profileLock ? ['profile' as const] : []),
    ];
    return this.locks.run(kidId, scopes, async () => {
      for (const p of this.participants) p.begin(kidId);
      try {
        const result = await next(input);
        const events = await this.runHandlers(kidId);
        // Why no rollback: each file is saved atomically, but a save that fails partway leaves the files written.
        for (const p of this.participants) await p.commit(kidId);
        await this.afterCommit(kidId, events);
        // Why not for Ibis: Ibis' own changes are no news for Ibis, except the end of a practice (`ibisNews`).
        if (events.length && (actor !== 'ibis' || type.ibisNews)) await this.events.write(kidId, events);
        await this.afterCommitSteps?.flush(kidId);
        return result;
      } finally {
        for (const p of this.participants) p.end(kidId);
      }
    });
  }

  private async runHandlers(kidId: string): Promise<DomainEvent[]> {
    const all: DomainEvent[] = [];
    for (let round = 0; ; round++) {
      const fresh = this.participants.flatMap((p) => p.pendingEvents(kidId));
      if (!fresh.length) return all;
      if (round === MAX_HANDLER_ROUNDS)
        throw new Error(`Domain event handlers still raise events after ${MAX_HANDLER_ROUNDS} rounds`);
      all.push(...fresh);
      for (const event of fresh)
        for (const h of this.eventHandlers) if (!h.afterCommit && h.type === event.type) await h.handle(kidId, event);
    }
  }

  private async afterCommit(kidId: string, events: DomainEvent[]): Promise<void> {
    for (const event of events) {
      for (const h of this.eventHandlers) {
        if (!h.afterCommit || h.type !== event.type) continue;
        try {
          await h.handle(kidId, event);
        } catch (error) {
          // Why only logged: the aggregates are saved already (an old topic id still leads on through `mergedInto`),
          // so the other handlers still run and the command succeeds.
          this.logger.error('requests', 'afterCommit.handler.failed', { kid: kidId, eventType: event.type }, error);
        }
      }
    }
    if (this.participants.some((p) => p.pendingEvents(kidId).length))
      throw new Error('An after-commit event handler raised domain events');
  }
}

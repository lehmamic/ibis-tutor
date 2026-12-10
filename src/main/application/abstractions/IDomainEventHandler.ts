// IDomainEventHandler.ts – Something follows a domain event in the same command (ADR-003). Handlers live in
// application/<aggregate>/eventHandlers/ and are registered in the composition root. There are two kinds:
// - Without `afterCommit`: the handler changes another participant (an aggregate). It runs before the UnitOfWork saves,
//   so it is part of the command: its change is saved together with the command, and when it throws nothing is saved.
// - With `afterCommit`: the handler writes outside the participants (content that is no aggregate yet). It runs once
//   per event after all participants are saved. This is best effort with no guarantee: a failure is only logged, there
//   is no retry, and the handler must not raise events (if it does, the command fails after the save and its events
//   are not written). An outbox or retry comes only when there are more such handlers.
import type { DomainEvent } from '../../domain/DomainEvent.ts';

export interface IDomainEventHandler<E extends DomainEvent = DomainEvent> {
  readonly type: E['type'];
  readonly afterCommit?: boolean;
  handle(kidId: string, event: E): Promise<void>;
}

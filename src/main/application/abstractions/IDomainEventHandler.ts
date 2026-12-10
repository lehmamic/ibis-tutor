import type { DomainEvent } from '../../domain/DomainEvent.ts';

export interface IDomainEventHandler<E extends DomainEvent = DomainEvent> {
  readonly type: E['type'];
  // Why best effort: an after-commit handler runs after the save, so a failure is only logged (no retry), and it
  // must not raise events: the command would fail after the save and its events would not be written.
  readonly afterCommit?: boolean;
  handle(kidId: string, event: E): Promise<void>;
}

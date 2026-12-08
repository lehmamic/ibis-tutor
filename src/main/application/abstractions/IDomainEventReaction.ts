// IDomainEventReaction.ts – Something follows a domain event in the same command (ADR-003). A reaction that changes
// another participant (an aggregate) runs before the UnitOfWork saves, so its change is saved together with the
// command. A reaction with `afterCommit` writes outside the participants (content that is no aggregate yet): it runs
// once per event after all participants are saved and must not raise events.
import type { DomainEvent } from "../../domain/DomainEvent.ts";

export interface IDomainEventReaction<E extends DomainEvent = DomainEvent> {
  readonly type: E["type"];
  readonly afterCommit?: boolean;
  react(kidId: string, event: E): Promise<void>;
}

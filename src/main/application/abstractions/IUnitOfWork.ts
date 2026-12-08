// IUnitOfWork.ts – A repository that takes part in the UnitOfWork behavior: what a command loads in its unit
// of work is the same object every time, and is saved (only the changed files) when the command succeeds.
import type { DomainEvent } from "../../domain/DomainEvent.ts";

export interface IUnitOfWorkParticipant {
  begin(kidId: string): void;
  // Saves what was loaded and changed, then hands out the domain events of the saved aggregates.
  commit(kidId: string): Promise<DomainEvent[]>;
  end(kidId: string): void;
}

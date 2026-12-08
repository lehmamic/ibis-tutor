// IUnitOfWork.ts – A repository that takes part in the UnitOfWork behavior: what a command loads in its unit
// of work is the same object every time, and is saved (only the changed files) when the command succeeds.
import type { DomainEvent } from "../../domain/DomainEvent.ts";

export interface IUnitOfWorkParticipant {
  begin(kidId: string): void;
  // The domain events the loaded aggregates raised since the last call (each one handed out once).
  pendingEvents(kidId: string): DomainEvent[];
  // Saves what was loaded and changed.
  commit(kidId: string): Promise<void>;
  end(kidId: string): void;
}

import type { DomainEvent } from '../../domain/DomainEvent.ts';

export interface IUnitOfWorkParticipant {
  begin(kidId: string): void;
  pendingEvents(kidId: string): DomainEvent[];
  commit(kidId: string): Promise<void>;
  end(kidId: string): void;
}

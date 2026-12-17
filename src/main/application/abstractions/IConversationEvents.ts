import type { DomainEvent } from '../../domain/DomainEvent.ts';

export interface IConversationEvents {
  tell(kidId: string, event: DomainEvent): Promise<void>;
  requeue(kidId: string, text: string): Promise<void>;
}

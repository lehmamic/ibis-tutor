import type { DomainEvent } from '../../domain/DomainEvent.ts';

export interface IEventLog {
  write(kidId: string, events: DomainEvent[]): Promise<void>;
}

export type IbisEvent = { at: string; text: string };

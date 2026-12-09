// IEventLog.ts – Where the domain events go, so Ibis hears what happened (ADR-003).
import type { DomainEvent } from "../../domain/DomainEvent.ts";

export interface IEventLog {
  write(kidId: string, events: DomainEvent[]): Promise<void>;
}

export type IbisEvent = { at: string; text: string };

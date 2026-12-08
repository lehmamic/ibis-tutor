// DomainEvent.ts – Something that happened to an aggregate, raised by the aggregate itself (ADR-003).
// The UnitOfWork behavior takes the events after a successful save, stamps the time and writes them to
// events.jsonl (CA 5).
export interface DomainEvent {
  readonly type: string;
}

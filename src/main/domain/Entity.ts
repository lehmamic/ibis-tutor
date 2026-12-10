import type { DomainEvent } from './DomainEvent.ts';

export abstract class Entity<TId extends string | number = string> {
  readonly id: TId;
  #events: DomainEvent[] = [];

  protected constructor(id: TId) {
    this.id = id;
  }

  equals(other: Entity<TId> | null | undefined): boolean {
    return other != null && other.constructor === this.constructor && other.id === this.id;
  }

  protected raise(event: DomainEvent): void {
    this.#events.push(event);
  }

  takeEvents(): DomainEvent[] {
    const events = this.#events;
    this.#events = [];
    return events;
  }
}

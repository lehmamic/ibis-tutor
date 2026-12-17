import type { IConversationEvents } from '../../application/abstractions/IConversationEvents.ts';
import type { IEventLog } from '../../application/abstractions/IEventLog.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { pushEvent, saveEvent } from './eventFile.ts';

// Why null apart from undefined: null is an event Ibis must not hear, undefined one without a text (a bug).
export type EventText = (event: DomainEvent) => string | null | undefined;

export class JsonlEventLog implements IEventLog, IConversationEvents {
  private readonly logger: ILogger;
  private readonly eventText: EventText;

  constructor(logger: ILogger, eventText: EventText) {
    this.logger = logger;
    this.eventText = eventText;
  }

  async write(kidId: string, events: DomainEvent[]): Promise<void> {
    for (const event of events) {
      const text = this.eventText(event);
      if (text === null) continue;
      if (text) await pushEvent(kidId, text);
      else this.logger.error('events', 'event.noText', { kid: kidId, eventType: event.type });
    }
  }

  async tell(kidId: string, event: DomainEvent): Promise<void> {
    try {
      await this.write(kidId, [event]);
    } catch (error) {
      this.logger.error('events', 'event.notSaved', { kid: kidId, eventType: event.type }, error);
    }
  }

  // Why it throws (unlike tell): the caller keeps its data (a talk's transcript) until the event is safely saved.
  async keep(kidId: string, event: DomainEvent): Promise<void> {
    const text = this.eventText(event);
    if (!text) throw new Error(`[events] no text for ${event.type}`);
    await saveEvent(kidId, text);
  }

  requeue(kidId: string, text: string): Promise<void> {
    return saveEvent(kidId, text);
  }
}

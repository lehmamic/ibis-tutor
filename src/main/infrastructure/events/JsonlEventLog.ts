import type { IEventLog } from '../../application/abstractions/IEventLog.ts';
import type { ILogger } from '../../application/abstractions/ILogger.ts';
import type { DomainEvent } from '../../domain/DomainEvent.ts';
import { appLogger } from '../system/SwitchableLogger.ts';
import { pushEvent, saveEvent } from './eventFile.ts';
import { eventText, type KnownEvent } from './eventText.ts';

export const APP_ONLY_EVENTS: readonly string[] = ['JobQueued', 'MissionConfirmed'];

export class JsonlEventLog implements IEventLog {
  private readonly logger: ILogger;

  constructor(logger: ILogger) {
    this.logger = logger;
  }

  async write(kidId: string, events: DomainEvent[]): Promise<void> {
    for (const event of events) {
      if (APP_ONLY_EVENTS.includes(event.type)) continue;
      const text = eventText(event);
      if (text) await pushEvent(kidId, text);
      else this.logger.error('events', 'event.noText', { kid: kidId, eventType: event.type });
    }
  }

  async tell(kidId: string, event: KnownEvent): Promise<void> {
    try {
      await this.write(kidId, [event]);
    } catch (error) {
      this.logger.error('events', 'event.notSaved', { kid: kidId, eventType: event.type }, error);
    }
  }

  // Why it throws (unlike tell): the caller keeps its data (a talk's transcript) until the event is safely saved.
  async keep(kidId: string, event: DomainEvent): Promise<void> {
    const text = eventText(event);
    if (!text) throw new Error(`[events] no text for ${event.type}`);
    await saveEvent(kidId, text);
  }

  requeue(kidId: string, text: string): Promise<void> {
    return saveEvent(kidId, text);
  }
}

export const eventLog = new JsonlEventLog(appLogger);

// JsonlEventLog.ts – Domain events go to Ibis: straight into a running talk, else into events.jsonl (eventFile.ts).
// Events the app raises for itself (INTERNAL_EVENTS) are skipped.
import { pushEvent, saveEvent } from "./eventFile.ts";
import type { IEventLog } from "../../application/abstractions/IEventLog.ts";
import type { ILogger } from "../../application/abstractions/ILogger.ts";
import type { DomainEvent } from "../../domain/DomainEvent.ts";
import { INTERNAL_EVENTS } from "../../domain/material/events.ts";
import { eventText, type KnownEvent } from "./eventText.ts";
import { consoleLogger } from "../system/ConsoleLogger.ts";

export class JsonlEventLog implements IEventLog {
  private readonly logger: ILogger;

  constructor(logger: ILogger) {
    this.logger = logger;
  }

  async write(kidId: string, events: DomainEvent[]): Promise<void> {
    for (const event of events) {
      if (INTERNAL_EVENTS.includes(event.type)) continue;
      const text = eventText(event);
      if (text) await pushEvent(kidId, text);
      else this.logger.error(`[events] no text for ${event.type}`, event);
    }
  }

  // One event the app itself raises outside a command (Ibis, a job, the start). Never throws.
  async tell(kidId: string, event: KnownEvent): Promise<void> {
    try {
      await this.write(kidId, [event]);
    } catch (error) {
      this.logger.error(`[events] could not save ${event.type} for ${kidId}`, error);
    }
  }

  // The same for one event, but it throws when the event could not be saved: for a caller that keeps its data
  // until the event is safe (a talk kept in its transcript).
  async keep(kidId: string, event: DomainEvent): Promise<void> {
    const text = eventText(event);
    if (!text) throw new Error(`[events] no text for ${event.type}`);
    await saveEvent(kidId, text);
  }

  // An event a talk got but never noted goes back for the next talk, as it was.
  requeue(kidId: string, text: string): Promise<void> {
    return saveEvent(kidId, text);
  }
}

export const eventLog = new JsonlEventLog(consoleLogger);

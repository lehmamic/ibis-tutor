// JsonlEventLog.ts – Domain events go to Ibis: straight into a running talk, else into events.jsonl (learning.ts).
import { pushEvent } from "../../learning.ts";
import type { IEventLog } from "../../application/abstractions/IEventLog.ts";
import type { ILogger } from "../../application/abstractions/ILogger.ts";
import type { DomainEvent } from "../../domain/DomainEvent.ts";
import { eventText } from "./eventText.ts";

export class JsonlEventLog implements IEventLog {
  private readonly logger: ILogger;

  constructor(logger: ILogger) {
    this.logger = logger;
  }

  async write(kidId: string, events: DomainEvent[]): Promise<void> {
    for (const event of events) {
      const text = eventText(event);
      if (text) await pushEvent(kidId, text);
      else this.logger.error(`[events] no text for ${event.type}`, event);
    }
  }
}

import type { IbisEvent } from '../../src/main/application/abstractions/IIbisEvents.ts';
import { dropEvents, peekEvents } from '../../src/main/infrastructure/events/eventFile.ts';

export async function takeEvents(kidId: string): Promise<IbisEvent[]> {
  const events = await peekEvents(kidId);
  await dropEvents(kidId, events);
  return events;
}

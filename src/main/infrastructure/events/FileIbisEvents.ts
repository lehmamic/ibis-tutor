import type { IbisEvent, IIbisEvents } from '../../application/abstractions/IIbisEvents.ts';
import { dropEvents, peekEvents } from './eventFile.ts';

export class FileIbisEvents implements IIbisEvents {
  peek(kidId: string): Promise<IbisEvent[]> {
    return peekEvents(kidId);
  }

  drop(kidId: string, events: IbisEvent[]): Promise<void> {
    return dropEvents(kidId, events);
  }
}

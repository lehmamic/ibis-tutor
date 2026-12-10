import type { IbisEvent, IIbisEvents } from '../../application/abstractions/IIbisEvents.ts';
import { takeEvents } from './eventFile.ts';

export class FileIbisEvents implements IIbisEvents {
  take(kidId: string): Promise<IbisEvent[]> {
    return takeEvents(kidId);
  }
}

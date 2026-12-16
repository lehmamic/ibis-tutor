import type { DomainEvent } from '../DomainEvent.ts';
import type { ConfirmedBy, MissionParts } from './types.ts';

export interface MissionConfirmed extends DomainEvent {
  type: 'MissionConfirmed';
  subject: string;
  before?: MissionParts;
  after: MissionParts;
  by: ConfirmedBy;
  at: string;
}

export type WorkspaceEvent = MissionConfirmed;

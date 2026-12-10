import type { DomainEvent } from '../DomainEvent.ts';

export interface SubjectAdded extends DomainEvent {
  type: 'SubjectAdded';
  subjectId: string;
  name: string;
}

export type SubjectEvent = SubjectAdded;

// events.ts – What happens to subjects. Raised by AddSubject when the kid adds one.
import type { DomainEvent } from "../DomainEvent.ts";

export interface SubjectAdded extends DomainEvent {
  type: "SubjectAdded";
  subjectId: string;
  name: string;
}

export type SubjectEvent = SubjectAdded;

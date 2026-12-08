// events.ts – What happens to subjects. Raised by the entry point until subjects move into the layers (CA 8).
import type { DomainEvent } from "../DomainEvent.ts";

export interface SubjectAdded extends DomainEvent {
  type: "SubjectAdded";
  subjectId: string;
  name: string;
}

export type SubjectEvent = SubjectAdded;

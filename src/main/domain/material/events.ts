// events.ts – What the kid does with material by hand. Raised by the entry points until material moves into the
// layers (CA 7).
import type { DomainEvent } from "../DomainEvent.ts";

export interface MaterialCorrected extends DomainEvent {
  type: "MaterialCorrected";
  materialId: string;
  jobId: string;
  subject: string | null;
  // undefined: the topic is made on approval.
  topicId?: string;
}

export interface ExercisesRequested extends DomainEvent {
  type: "ExercisesRequested";
  topicId?: string;
  jobId: string;
}

export type MaterialEvent = MaterialCorrected | ExercisesRequested;

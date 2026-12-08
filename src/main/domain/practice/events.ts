// events.ts – What a practice tells Ibis. A practice with Ibis needs no event: Ibis led it and hears the end there.
import type { DomainEvent } from "../DomainEvent.ts";

export interface PracticeFinished extends DomainEvent {
  type: "PracticeFinished";
  right: number;
  total: number;
  mode: "flashcards" | "mixed";
  subjectName: string;
  // What it covered, in words ("" is the whole subject).
  covers: string;
}

export type PracticeEvent = PracticeFinished;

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

// A practice with Ibis was still running when the app stopped: it was saved at the next start. start: how to
// start one in the same scope again (start_practice).
export interface PracticeInterrupted extends DomainEvent {
  type: "PracticeInterrupted";
  right: number;
  total: number;
  start: Record<string, unknown>;
}

export type PracticeEvent = PracticeFinished | PracticeInterrupted;

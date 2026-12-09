// practice.ts – What the window shows of a practice alone (PracticeView). Made in the main process from the running
// practice; it never holds the solution of a task that is still open.
import type { Graphic, QuestionPart } from "./content.ts";

export type PracticeTaskView = {
  topic: string;
  level: number;
  kind: "choice" | "word" | "number";
  question: QuestionPart[];
  choices?: string[];
  graphic?: Graphic;
  // The tip of the task (shown when the kid asks for it).
  hint?: string;
  attempts: number;
  state: "ask" | "retry" | "right" | "shown";
  // What the check found about the last wrong try, e.g. «Nur die Akzente stimmen noch nicht».
  appHint?: string;
  // Stars for this task, once it is right.
  stars?: number;
  // Only once the task is over.
  solution?: string;
  explain?: string;
};

export type PracticeView = {
  subjectId: string;
  mode: "mixed" | "flashcards";
  // The task on the screen (0 based) and how many there are now (a wrong flashcard comes back at the end).
  index: number;
  total: number;
  // One per task that is over: right on the first try?
  results: boolean[];
  stars: number;
  task?: PracticeTaskView;
  // There is a task after this one.
  hasNext: boolean;
  // Every task was answered: the round can be finished.
  complete: boolean;
};

// The answer the window gets: what changed, and the screen after it.
export type PracticeAnswerView = { view: PracticeView; hint?: string; levelChange?: "up" | "down" };

// A finished practice alone: what the end sheet shows.
export type PracticeEndView = { right: number; total: number; stars: number };

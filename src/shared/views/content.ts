// content.ts – Words and exercises as the window shows them (words.json, tasks.json).
import type { SubjectId } from "./kids.ts";

// jobId: the job it came from (material or new exercises), materialId: the material, if it came from material.
export type Word = { id: string; subject: SubjectId; question: string; answer: string; source?: string; topic?: string; jobId?: string; materialId?: string; topicId?: string };

// ---------- Exercises ----------
// The question is a list of parts: plain text, or { big: "…" } for the important part (shown big and blue).
export type QuestionPart = string | { big: string; lang?: string };

// A picture inside an exercise (e.g. a number line or a diagram from the workbook).
// Claude redraws it as SVG; the engine room checks it (no scripts, no links) before it is saved.
export type Graphic = { type: "svg"; svg: string; alt: string };

export type Task = {
  id: string;
  subject: SubjectId;
  topic: string;
  level: number;            // 1 = easy … 5 = hard (0 = flashcard)
  kind: "choice" | "word" | "number";
  question: QuestionPart[];
  choices?: string[];       // only for kind "choice"
  solutions: string[];      // every answer that counts as right
  explain: string;          // shown after answering
  hint: string;             // shown when you ask for a tip
  graphic?: Graphic;        // a picture from the workbook
  wordId?: string;          // for flashcards
  source?: string;          // the title of the material it came from (only shown, never used to find it)
  jobId?: string;           // the job it came from (material or new exercises)
  materialId?: string;      // the entry in material.json it came from
  topicId?: string;         // the topic (topics.json) it belongs to
};

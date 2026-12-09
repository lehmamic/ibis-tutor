// ibis.ts – The Ibis panel and a practice Ibis leads, as the window shows them.
import { failed } from "../contracts/api.ts";
import type { PracticeStart } from "../contracts/inputs.ts";
import type { Graphic, QuestionPart, Task } from "./content.ts";
import type { DayTimes, TopicLevel } from "./goals.ts";
import type { SubjectId } from "./kids.ts";

// ---------- Practice with Ibis (Claude leads the session) ----------
// Claude decides what is on the screen through the MCP tools in src/main/ibis/practiceTools.ts.
// The engine room keeps the state and sends this view to the user interface after every change.
// The view never contains the solution of an open task.
export type TutorStatus = "starting" | "thinking" | "waiting" | "done" | "failed";

export type TutorTaskView = {
  shownId: string;
  topic: string;
  level: number;
  kind: Task["kind"];
  question: QuestionPart[];
  choices?: string[];
  graphic?: Graphic;
  attempts: number;
  state: "ask" | "retry" | "right" | "shown" | "answered"; // answered = in a test (no right or wrong yet)
  appHint?: string;   // what the answer check found, e.g. "Nur die Akzente stimmen noch nicht"
  solution?: string;  // only once the task is over
  explain?: string;   // only once the task is over
};

export type TutorView = {
  id: string;
  status: TutorStatus;
  subject?: { id: SubjectId; name: string; color: string };
  task?: TutorTaskView;
  results: boolean[]; // one per finished task: right on the first try?
  stars: number;
  summary?: string;
  error?: string;
  mode?: "learn" | "test";
  stepId?: string;
  topicId?: string;   // a practice on one topic (started on its page)
  again?: PracticeStart; // how this practice was started: «Nochmals versuchen» starts it the same way
  startedAt?: string;
  review?: { question: string; given: string; solution: string; correct: boolean }[]; // after a test
  coach?: { id: number; text: string };   // Ibis' latest message, shown right next to the task
  kidQuestion?: string;                   // the kid's last question during the practice
};

// The Ibis panel on every page. One conversation ("episode") owns it at a time.
// A small form Ibis shows in the panel while planning together. "answered" holds what the kid chose.
export type IbisForm =
  | { kind: "days"; goalId?: string; max: number; days: { date: string; minutes: number | null; free: boolean }[]; answered?: DayTimes }
  | { kind: "topics"; goalId: string; topics: { topic: string; label?: string; level?: TopicLevel }[]; answered?: Record<string, TopicLevel> }; // topic: the key (a topic id, or a free line of an older goal); label: its name

export type IbisMessage = { from: "ibis" | "kid" | "app"; text: string; options?: string[]; form?: IbisForm };

export type IbisView = {
  status: "off" | "starting" | "thinking" | "waiting";
  owner: "talk" | "practice" | null;
  messages: IbisMessage[];
  practice?: TutorView;
};

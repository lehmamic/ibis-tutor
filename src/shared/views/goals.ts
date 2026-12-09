// goals.ts – Learning goals, plan steps and appointments as the window shows them (goals.json, plan.json, appointments.json, days.json).
import type { SubjectId } from "./kids.ts";

export type AppointmentType = "exam" | "homework";

export type Appointment = {
  id: string;
  type: AppointmentType;
  subject: SubjectId;
  title: string;
  date: string; // "2026-12-04"
  minutes?: number;
};

// ---------- Learning goals and the plan ----------
// A goal is an exam (with a date) or a topic. The plan has steps for all goals; Ibis writes them,
// the engine room checks them (src/shared/plan.ts). Done steps stay, so you can see how far you are.
export type Goal = {
  id: string;
  title: string;
  subject: SubjectId;
  kind: "exam" | "topic";
  appointmentId?: string; // for an exam: its entry in appointments.json
  targetDate?: string;    // the exam date, or a date the kid wants to be ready by
  topics: string[];       // what comes in it, one line each (free text, e.g. "Seiten 74–90")
  topicIds?: string[];     // the topics (topics.json) of its subject it is about; practice and sheets stay inside them
  topicLevels?: Record<string, TopicLevel>; // how well the kid knows each topic (asked when planning together)
  status: "active" | "done" | "dropped";
  created: string;
};

export type TopicLevel = "known" | "unsure" | "new";

// How many minutes the kid has on a day (0 = no time). Only for days the kid told; other days use maxMinutes.
export type DayTimes = Record<string, number>;

export type StepKind = "practice" | "flashcards" | "worksheet" | "practiceTest" | "review" | "homework";

export type PlanStep = {
  id: string;
  goalId?: string;          // homework steps have no goal
  subject: SubjectId;
  date: string;
  minutes: number;
  kind: StepKind;
  title: string;
  focus: string[];          // topics or stumbling blocks to work on
  topicId?: string;         // the topic (topics.json) it practises: practice and sheets use only its tasks and words
  status: "open" | "done" | "skipped";
  medium?: "paper" | "screen"; // for a practice test: what the kid chose
  result?: { right: number; total: number; sessionFile?: string; worksheetId?: string };
  doneAt?: string;
};

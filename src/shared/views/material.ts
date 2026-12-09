// material.ts – Uploaded material and Claude's jobs as the window shows them (material.json, inbox/).
import { failed } from "../contracts/api.ts";
import type { Task } from "./content.ts";
import type { SubjectId } from "./kids.ts";

// ---------- Material ----------
// The parents' overview: subject → topic → material.
export type MaterialTree = { subject: string; topics: { topic: string; entries: { id: string; source: "file" | "text"; title: string; created: string; status: JobStatus; words: number; tasks: number; topics: string[]; goal?: string; solveRate: number | null }[] }[] }[];

// material.json: the list of everything uploaded. Only where it came from and its job: subject, topic,
// goal, tags and status live in the job (inbox/<job>.json), one place for each fact.
// Files uploaded together are one material: one entry, one job, one approval (e.g. the pages of a chapter).
export type MaterialFile = {
  id: string;
  source: "file" | "text";
  files: string[];          // the files in material/, in the order they were uploaded (empty for a text)
  text?: string;
  jobId: string;
  created: string;
};

// One material as the pages see it: the file entry with what its job knows (see material.ts, materialList).
export type MaterialEntry = MaterialFile & {
  subject: SubjectId | null; // null while nobody knows (Claude did not find a fitting subject)
  topicId?: string;          // the topic (topics.json), once approved or chosen
  topics: string[];          // short tags of what is inside, e.g. "Stellenwerte"
  goalId?: string;
  status: JobStatus;
  words: number;
  tasks: number;
};

export type JobStatus = "running" | "waiting" | "approved" | "rejected" | "failed";

// What Claude found in uploaded material, or the new exercises Claude made.
export type MaterialResult = {
  summary: string;
  kind: "textbook" | "worksheet" | "exercises";
  words: { question: string; answer: string }[];
  tasks: Omit<Task, "id" | "subject">[];
  stumblingBlocks: string[];
  goals: string[];
};

export type Job = {
  id: string;
  materialId?: string;
  text?: string;                    // material typed as text instead of a file
  topics?: string[];
  goalId?: string;
  suggestedSubject?: string;        // a name, when none of the kid's subjects fits
  topicId?: string;                 // the topic it goes to (an existing one, or made on approval)
  suggestedTopic?: string;          // a name for a new topic, when none of the subject's topics fits
  chosen?: "subject" | "topic";     // what a person chose (upload from a subject or topic page, or a correction): Claude's reading keeps it
  kind?: "material" | "exercises" | "worksheet-check"; // missing in jobs from older versions: then "file" decides
  worksheetId?: string;             // for "worksheet-check"
  attempts?: number;                // how often it was started (a job is started again after a crash)
  file: string;                     // the scan of a "worksheet-check"; material keeps its files in material.json (older jobs: here)
  subjectId: SubjectId;
  subject: string;
  title: string;
  status: JobStatus;
  created: string;
  result?: MaterialResult;
  error?: string;
};

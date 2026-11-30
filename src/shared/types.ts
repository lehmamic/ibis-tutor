// types.ts – What our data looks like.
//
// TypeScript lets us describe the shape of our data. If we then use a field that does not exist,
// or put a number where text belongs, the editor shows a red line before the app even runs.
// The engine room (main), the bridge (preload) and the user interface (renderer) all share these types.

export type SubjectId = string;

export type Profile = {
  id: string;
  nickname: string;
  avatar: string; // emoji, photo (data:image/jpeg…) or drawing (data:image/svg+xml…)
  age: number;
  grade: string;
  goal: string;
  maxMinutes: number; // at most this many minutes of learning per day
  freeDays: number[]; // 0 = Sunday … 6 = Saturday
  stars: number;
  streak: number; // days in a row with practice
  lastDay: string | null;
  badges: string[];
  created: string;
};

export type Subject = {
  id: SubjectId;
  name: string;
  color: string;
  book: string;
  level: number; // difficulty 1–5, goes up when you get better
  stumblingBlocks: string[];
  material: number;
};

export type AppointmentType = "exam" | "homework";

export type Appointment = {
  id: string;
  type: AppointmentType;
  subject: SubjectId;
  title: string;
  date: string; // "2026-12-04"
  minutes?: number;
};

export type Word = { id: string; subject: SubjectId; question: string; answer: string; source?: string };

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
  source?: string;          // which material it came from
};

// Flashcards: for each word id, which box it is in and when it was practised last.
export type Cards = Record<string, { box: number; last: string | null }>;

export type SessionTask = { topic: string; level: number; correct: boolean; attempts: number; tag?: string; wordId?: string; taskId?: string };

export type Session = {
  subject: SubjectId;
  mode: "mixed" | "flashcards" | "practiceTest" | "tutor";
  date: string;
  total: number;
  correct: number;
  stars: number;
  tasks: SessionTask[];
  summary?: string; // written by Ibis (Claude) for the parents, only in "tutor" sessions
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
  kind?: "material" | "exercises"; // missing in jobs from older versions: then "file" decides
  attempts?: number;                // how often it was started (a job is started again after a crash)
  file: string;
  subjectId: SubjectId;
  subject: string;
  title: string;
  status: JobStatus;
  created: string;
  result?: MaterialResult;
  error?: string;
};

// ---------- Practice with Ibis (Claude leads the session) ----------
// Claude decides what is on the screen through the MCP tools in src/main/tutor/tools.ts.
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
  state: "ask" | "retry" | "right" | "shown";
  appHint?: string;   // what the answer check found, e.g. "Nur die Akzente stimmen noch nicht"
  solution?: string;  // only once the task is over
  explain?: string;   // only once the task is over
};

export type TutorView = {
  id: string;
  status: TutorStatus;
  subject?: { id: SubjectId; name: string; color: string };
  messages: { from: "ibis" | "kid"; text: string }[];
  task?: TutorTaskView;
  results: boolean[]; // one per finished task: right on the first try?
  stars: number;
  summary?: string;
  error?: string;
};

export type TutorAction =
  | { type: "answer"; text: string }
  | { type: "help" }
  | { type: "message"; text: string }
  | { type: "stop" };

export type NewKid = { nickname: string; avatar: string; age: number; grade: string; goal: string; maxMinutes: number; subjects: SubjectId[] };
export type KidChanges = Partial<Pick<Profile, "nickname" | "avatar" | "age" | "grade" | "goal" | "maxMinutes" | "freeDays">>;

export type ClaudeAnswer = { ok: true; text: string } | { ok: false; error: string };
export type AvatarAnswer = { ok: true; svg: string } | { ok: false; error: string };

// When something goes wrong in the engine room, we get { error: "…" } back instead of the result.
export type Failed = { error: string };
export type Maybe<T> = T | Failed;
export const failed = (x: unknown): x is Failed => typeof x === "object" && x !== null && "error" in x && Object.keys(x).length === 1;

// Files of a kid that the user interface may read and write.
export type KidFiles = {
  "profile.json": Profile;
  "subjects.json": Subject[];
  "appointments.json": Appointment[];
  "flashcards.json": Cards;
  "words.json": Word[];
  "tasks.json": Task[];
};
export type KidFileName = keyof KidFiles;

// Everything the user interface may ask the engine room (see src/preload/index.ts).
export type IbisApi = {
  listKids: () => Promise<Profile[]>;
  createKid: (kid: NewKid) => Promise<Maybe<Profile>>;
  updateKid: (id: string, changes: KidChanges) => Promise<Maybe<Profile>>;
  read: <N extends KidFileName>(id: string, name: N, fallback: KidFiles[N]) => Promise<KidFiles[N]>;
  write: <N extends KidFileName>(id: string, name: N, content: KidFiles[N]) => Promise<Maybe<void>>;
  saveSession: (id: string, session: Session) => Promise<Maybe<Profile>>;
  recentSessions: (id: string) => Promise<Session[]>;
  hasParentPassword: () => Promise<boolean>;
  setParentPassword: (password: string) => Promise<Maybe<true>>;
  parentLogin: (password: string) => Promise<boolean>;
  parentLogout: () => Promise<true>;
  askIbis: (id: string, question: string, context?: string) => Promise<ClaudeAnswer>;
  drawAvatar: (description: string) => Promise<AvatarAnswer>;
  makeExercises: (id: string, subjectId: string) => Promise<Maybe<true>>;
  uploadMaterial: (id: string, file: { name: string; bytes: ArrayBuffer; subjectId: string; subjectName: string }) => Promise<Maybe<true>>;
  inbox: (id: string) => Promise<Job[]>;
  decide: (id: string, jobId: string, approve: boolean) => Promise<Maybe<true>>;
  retryJob: (id: string, jobId: string) => Promise<Maybe<true>>;
  createWorksheet: (id: string, html: string, title: string) => Promise<Maybe<string>>;
  onNews: (listener: (what: string) => void) => () => void;
  tutorStart: (id: string, subjectId?: string) => Promise<Maybe<TutorView>>;
  tutorView: (id: string) => Promise<TutorView | null>;
  tutorAct: (id: string, action: TutorAction) => Promise<Maybe<true>>;
  tutorClose: (id: string) => Promise<true>;
  onTutor: (listener: (view: TutorView) => void) => () => void;
};

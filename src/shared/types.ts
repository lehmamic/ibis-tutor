// types.ts – What our data looks like.
//
// TypeScript lets us describe the shape of our data. If we then use a field that does not exist,
// or put a number where text belongs, the editor shows a red line before the app even runs.
// The engine room (main), the bridge (preload) and the user interface (renderer) all share these types.
import type { TopicStatsView } from "./views/topicStats.ts";
import type { PracticeAnswerView, PracticeEndView, PracticeView } from "./views/practice.ts";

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
  fromMaterial?: boolean; // made for material without a fitting subject: removed again when it is empty after a correction
};

// A topic of a subject, e.g. "Dezimalzahlen" in Mathe or "Unité 2" in Französisch (topics.json).
// Material, words and exercises belong to one topic (topicId), so Ibis only reads what fits.
// The short tags inside a topic ("Stellenwerte", "Runden") stay in Task.topic and MaterialEntry.topics.
// "done": finished in school, only used for repeating.
export type TopicStatus = "active" | "done";
export type Topic = {
  id: string;
  subject: SubjectId;
  name: string;
  status: TopicStatus;
  created: string;
  fromMaterial?: boolean; // made when material was approved (Claude suggested the name)
  mergedInto?: string;    // merged into this topic: kept only so old ids lead there (see shared/topics.ts)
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

// Flashcards: for each word id, which box it is in and when it was practised last.
export type Cards = Record<string, { box: number; last: string | null }>;

export type SessionTask = { topic: string; level: number; correct: boolean; attempts: number; tag?: string; wordId?: string; taskId?: string };

export type Session = {
  subject: SubjectId;
  mode: "mixed" | "flashcards" | "practiceTest" | "tutor" | "worksheet";
  date: string;
  total: number;
  correct: number;
  stars: number;
  tasks: SessionTask[];
  summary?: string; // written by Ibis (Claude) for the parents, only in "tutor" sessions
  goalId?: string;      // the learning goal this session belongs to
  stepId?: string;      // the plan step it ticked off
  worksheetId?: string; // for a checked worksheet
  topicId?: string;     // practised only this topic (an id of a merged topic leads on through canonicalTopic)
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

// ---------- Worksheets ----------
// A printed sheet is saved, so a photo of the filled-in sheet can be checked against exactly these tasks.
export type WorksheetItemResult = { n: number; read: string; correct: boolean | null; tag?: string }; // null = not sure

export type WorksheetRecord = {
  id: string;
  code: string;             // short code printed on the sheet, e.g. "A7K"
  subject: SubjectId;
  goalId?: string;
  stepId?: string;
  title: string;
  focus?: string[];         // the topics the sheet is about (missing or empty = mixed)
  topicId?: string;         // a sheet made for one topic (topics.json)
  test: boolean;            // a practice test (no hints)
  tasks: Task[];
  created: string;
  status: "created" | "returned" | "checked";
  scan?: string;            // file name of the photo of the filled-in sheet
  check?: WorksheetItemResult[];
  sessionFile?: string;     // the session the check was saved as
};

// ---------- Ibis' memory between conversations ----------
export type JournalEntry = { at: string; kind: "talk" | "practice" | "worksheet" | "app"; text: string };
export type IbisEvent = { at: string; text: string };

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

// Where new material goes when it is uploaded from a subject or topic page: Ibis keeps this subject (and topic)
// instead of finding one itself. Checked by the engine room (infrastructure/jobs/JobRunner.ts, startMaterial).
export type MaterialContext = { subjectId?: string; topicId?: string };

// A correction of material: a subject or topic by id (an existing one) or by name (an existing one with that
// name, else a new one), tags, the goal.
export type MaterialChange = { subject?: string; subjectName?: string; topicId?: string; topicName?: string; topics?: string[]; goalId?: string };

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
export type IbisFormAnswer =
  | { kind: "days"; days: Record<string, number> }
  | { kind: "topics"; goalId: string; levels: Record<string, TopicLevel> };
export type IbisMessage = { from: "ibis" | "kid" | "app"; text: string; options?: string[]; form?: IbisForm };
export type IbisView = {
  status: "off" | "starting" | "thinking" | "waiting";
  owner: "talk" | "practice" | null;
  messages: IbisMessage[];
  practice?: TutorView;
};
export const IBIS_PAGES = ["today", "plan", "practice", "material", "subjects"] as const;
export type IbisPage = (typeof IBIS_PAGES)[number];

// How a practice with Ibis is started (window.ibis.practiceStart, the tool start_practice). wholeSubject: the kid
// chose the whole subject this once, because the step's scope has nothing yet (shared/topics.ts, practiceScope).
// goalId: practise a learning goal (its topics mixed, the whole subject when it has none), from the practice page.
export type PracticeStart = { subjectId?: string; stepId?: string; topicId?: string; goalId?: string; mode?: "learn" | "test"; wholeSubject?: boolean };

export type TutorAction =
  | { type: "answer"; text: string }
  | { type: "help" }
  | { type: "message"; text: string }
  | { type: "stop" };

export type NewKid = { nickname: string; avatar: string; age: number; grade: string; goal: string; maxMinutes: number; subjects: SubjectId[] };
export type KidChanges = Partial<Pick<Profile, "nickname" | "avatar" | "age" | "grade" | "goal" | "maxMinutes" | "freeDays">>;

// ---------- App settings (settings.json in the data folder) ----------
// "kids": kids learn, the parents' area (a profile of its own) is locked with a password.
// "adults": everyone may do everything, without a password.
export type AppMode = "kids" | "adults";
// The colours: like the computer ("system"), always light, or always dark.
export type AppTheme = "system" | "light" | "dark";
// The first day of the week in calendars, as a day number like Date.getDay(): 0 = Sunday, 1 = Monday … 6 = Saturday.
export type WeekStart = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export const DEFAULT_WEEK_START: WeekStart = 1; // Monday, like Swiss calendars
// adultProfile: the id of the profile adults learn with (see src/main/adultProfile.ts).
export type AppSettings = { mode?: AppMode; model?: string; theme?: AppTheme; weekStart?: WeekStart; updates?: UpdateSettings; adultProfile?: string };

// ---------- Updates (src/main/updates.ts) ----------
// stable: only finished versions. prerelease: also test versions (e.g. 1.2.0-beta.1).
export type UpdateChannel = "stable" | "prerelease";
// In settings.json. Missing values get a default when the app starts (auto: on, channel: see defaultChannel).
export type UpdateSettings = { auto?: boolean; channel?: UpdateChannel; lastCheck?: string };
export type UpdateStatus =
  | { state: "idle" }                                  // not checked yet
  | { state: "checking" }
  | { state: "none" }                                  // this is the newest version
  | { state: "available"; version: string }            // found, not downloaded yet (auto updates off)
  | { state: "downloading"; version: string; percent: number }
  | { state: "ready"; version: string }                // downloaded: a restart installs it
  | { state: "error"; message: string };
export type UpdateView = {
  version: string;          // the version running now
  available: boolean;       // false while developing: the app cannot update itself
  auto: boolean;
  autoFixed: boolean;       // IBIS_AUTO_UPDATE is set
  channel: UpdateChannel;
  channelFixed: boolean;    // IBIS_UPDATE_CHANNEL is set
  lastCheck: string | null; // ISO time of the last check that worked
  status: UpdateStatus;
};

// ---------- Claude Code on this computer (src/main/tools.ts) ----------
export type ClaudeTool =
  | { state: "checking" }
  | { state: "missing"; problem?: string }                                    // not installed (or it does not start)
  | { state: "loggedOut"; version?: string }
  | { state: "ready"; version?: string; account?: string; loginUnknown?: boolean }; // loginUnknown: an old Claude Code that cannot tell
// Python for the scripts of the skills (solve-math-rigorously checks its maths with sympy). Optional: without it Ibis works,
// the skills just do the maths without their scripts.
export type PythonTool =
  | { state: "checking" }
  | { state: "unsupported" }                            // Windows: the sandbox for the scripts does not work there
  | { state: "missing"; xcode: boolean }                // no Python 3.9 or newer. xcode: macOS can install Apple's command line tools (they bring Python)
  | { state: "noPackages"; version: string; update?: boolean } // Python is there, the packages of the skills not (update: an older set is there)
  | { state: "ready"; version: string; claudeTooOld?: boolean }; // claudeTooOld: Claude Code must be updated before Ibis uses the scripts
// Installing, logging in or setting up Python, started from the window.
export type ToolsJob = {
  kind: "install" | "login" | "python";
  running: boolean;
  ok?: boolean;          // when it is over
  error?: string;
  output: string;        // what the program wrote (the end of it)
  url?: string;          // login: the page to log in on
  codeWanted?: boolean;  // login: Claude Code asks for the code from that page
};
export type ToolsView = {
  claude: ClaudeTool;
  python: PythonTool;
  job: ToolsJob | null;
  installCommand: string; // to type in the terminal yourself
  terminal: boolean;      // the app can open the Terminal with the command (macOS)
};

// The Claude models the parents can choose from (names Claude Code understands).
export const MODEL_CHOICES: { id: string; label: string; hint: string }[] = [
  { id: "sonnet", label: "Sonnet", hint: "empfohlen: schnell und gut" },
  { id: "opus", label: "Opus", hint: "gründlicher, aber langsamer und teurer" },
  { id: "haiku", label: "Haiku", hint: "am schnellsten, für einfache Aufgaben" },
];
export const DEFAULT_MODEL = "sonnet";

// What the settings page shows.
export type SettingsView = {
  mode: AppMode | null;    // null: the very first start, nobody chose yet
  model: string;
  modelFixed: boolean;     // IBIS_TUTOR_MODEL is set: the model cannot be changed in the app
  dataFolder: string;
  dataFolderFixed: boolean; // IBIS_HOME is set: the folder cannot be changed in the app
  dataFolderMissing: boolean; // the chosen folder is not there: the app shows only a message
  hasPassword: boolean;
  theme: AppTheme;
  weekStart: WeekStart;
  version: string;
  adultProfile: string | null; // mode "adults": the id of the profile adults learn with (kids/default)
};

export type ClaudeAnswer = { ok: true; text: string } | { ok: false; error: string };
export type AvatarAnswer = { ok: true; svg: string } | { ok: false; error: string };

// When something goes wrong in the engine room, we get { error: "…" } back instead of the result.
export type Failed = { error: string };
export type Maybe<T> = T | Failed;
export const failed = (x: unknown): x is Failed => typeof x === "object" && x !== null && "error" in x && Object.keys(x).length === 1;

// Files of a kid. The user interface may read them; only the engine room writes them.
export type KidFiles = {
  "profile.json": Profile;
  "subjects.json": Subject[];
  "appointments.json": Appointment[];
  "flashcards.json": Cards;
  "words.json": Word[];
  "tasks.json": Task[];
  "goals.json": Goal[];
  "plan.json": PlanStep[];
  "material.json": MaterialFile[];
  "days.json": DayTimes;
  "topics.json": Topic[];
};
export type KidFileName = keyof KidFiles;

// Everything the user interface may ask the engine room (see src/preload/index.ts).
export type IbisApi = {
  listKids: () => Promise<Profile[]>;
  createKid: (kid: NewKid) => Promise<Maybe<Profile>>;
  updateKid: (id: string, changes: KidChanges) => Promise<Maybe<Profile>>;
  read: <N extends KidFileName>(id: string, name: N, fallback: KidFiles[N]) => Promise<KidFiles[N]>;
  addSubject: (id: string, subject: { name: string; book: string; color: string }) => Promise<Maybe<Subject>>;
  recentSessions: (id: string) => Promise<Session[]>;
  deleteKid: (id: string) => Promise<Maybe<true>>;
  settings: () => Promise<SettingsView>;
  setMode: (mode: AppMode) => Promise<Maybe<SettingsView>>;
  setModel: (model: string) => Promise<Maybe<SettingsView>>;
  setTheme: (theme: AppTheme) => Promise<Maybe<SettingsView>>;
  setWeekStart: (day: WeekStart) => Promise<Maybe<SettingsView>>;
  pickDataFolder: () => Promise<Maybe<{ path: string; ibisData: boolean } | null>>;
  moveDataFolder: (folder: string, mode: "copy" | "use") => Promise<Maybe<true>>;
  retryDataFolder: () => Promise<Maybe<true>>;
  useDefaultDataFolder: (parentsPassword?: string) => Promise<Maybe<true>>;
  updates: () => Promise<Maybe<UpdateView | null>>;
  checkUpdates: () => Promise<Maybe<UpdateView>>;
  setAutoUpdate: (on: boolean) => Promise<Maybe<UpdateView>>;
  setUpdateChannel: (channel: UpdateChannel) => Promise<Maybe<UpdateView>>;
  installUpdate: () => Promise<Maybe<true>>;
  onUpdate: (fn: (view: UpdateView) => void) => () => void;
  tools: () => Promise<Maybe<ToolsView>>;
  checkTools: () => Promise<Maybe<ToolsView>>;
  installClaude: () => Promise<Maybe<ToolsView>>;
  loginClaude: () => Promise<Maybe<ToolsView>>;
  sendLoginCode: (code: string) => Promise<Maybe<ToolsView>>;
  openLoginPage: () => Promise<Maybe<true>>;
  cancelTools: () => Promise<Maybe<ToolsView>>;
  toolsInTerminal: (kind: "install" | "login") => Promise<Maybe<ToolsView>>;
  installPython: () => Promise<Maybe<ToolsView>>;          // the packages of the skills, into the app's own Python folder
  installXcodeTools: () => Promise<Maybe<ToolsView>>;      // macOS: Apple's window for the command line tools (they bring Python)
  openPythonDownload: () => Promise<Maybe<true>>;          // python.org
  onTools: (fn: (view: ToolsView) => void) => () => void;
  parentsOpen: () => Promise<boolean>;
  hasParentPassword: () => Promise<boolean>;
  setParentPassword: (password: string) => Promise<Maybe<true>>;
  parentLogin: (password: string) => Promise<boolean>;
  parentLogout: () => Promise<true>;
  drawAvatar: (description: string) => Promise<AvatarAnswer>;
  makeExercises: (id: string, subjectId: string, topicId: string) => Promise<Maybe<true>>;
  uploadMaterial: (id: string, files: { name: string; bytes: ArrayBuffer }[], context?: MaterialContext) => Promise<Maybe<true>>; // all files: one material
  addMaterialText: (id: string, text: string, context?: MaterialContext) => Promise<Maybe<true>>;
  correctMaterial: (id: string, materialId: string, change: MaterialChange) => Promise<Maybe<MaterialEntry>>;
  materialList: (id: string) => Promise<MaterialEntry[]>;
  materialOverview: (id: string) => Promise<Maybe<MaterialTree>>;
  withdrawMaterial: (id: string, materialId: string) => Promise<Maybe<true>>;
  inbox: (id: string) => Promise<Job[]>;
  decide: (id: string, jobId: string, approve: boolean, newSubject?: { name: string; color: string }) => Promise<Maybe<true>>;
  retryJob: (id: string, jobId: string) => Promise<Maybe<true>>;
  createWorksheet: (id: string, input: { stepId?: string; subjectId?: string; goalId?: string; topicId?: string; wholeSubject?: boolean }) => Promise<Maybe<WorksheetRecord>>;
  listWorksheets: (id: string) => Promise<WorksheetRecord[]>;
  openWorksheet: (id: string, sheetId: string) => Promise<Maybe<true>>;
  returnWorksheet: (id: string, sheetId: string, file: { name: string; bytes: ArrayBuffer }) => Promise<Maybe<true>>;
  onNews: (listener: (what: string) => void) => () => void;
  addGoal: (id: string, goal: { title: string; subject: string; kind: "exam" | "topic"; date?: string; topics?: string[]; topicIds?: string[]; newTopics?: string[] }) => Promise<Maybe<{ goal: Goal; steps: PlanStep[] }>>;
  updateGoal: (id: string, goalId: string, change: { title?: string; date?: string; topics?: string[]; topicIds?: string[]; newTopics?: string[]; subject?: string }) => Promise<Maybe<Goal>>;
  dropGoal: (id: string, goalId: string) => Promise<Maybe<void>>;
  updateStep: (id: string, stepId: string, change: { status?: PlanStep["status"]; date?: string; medium?: "paper" | "screen" }) => Promise<Maybe<PlanStep>>;
  addAppointment: (id: string, a: { type: AppointmentType; subject: string; title: string; date: string; minutes?: number }) => Promise<Maybe<Appointment>>;
  deleteAppointment: (id: string, appointmentId: string) => Promise<Maybe<void>>;
  ibisOpen: (id: string, page: string) => Promise<Maybe<IbisView>>;
  ibisView: (id: string) => Promise<Maybe<IbisView>>;
  ibisSay: (id: string, text: string, page: string) => Promise<Maybe<true>>;
  ibisPage: (id: string, page: string) => Promise<Maybe<true>>;
  practiceStart: (id: string, input: PracticeStart) => Promise<Maybe<string>>;
  // A practice alone (Practice page): the engine room runs it, the page shows its screen (views/practice.ts).
  aloneStart: (id: string, input: { subjectId: string; mode: "mixed" | "flashcards"; stepId?: string; goalId?: string; topicId?: string; wholeSubject?: boolean }) => Promise<Maybe<PracticeView | null>>;
  aloneAnswer: (id: string, text: string) => Promise<Maybe<PracticeAnswerView>>;
  aloneNext: (id: string) => Promise<Maybe<PracticeView>>;
  aloneFinish: (id: string) => Promise<Maybe<PracticeEndView | null>>;
  addTopic: (id: string, subjectId: string, name: string) => Promise<Maybe<Topic>>;
  updateTopic: (id: string, topicId: string, change: { name?: string; status?: TopicStatus }) => Promise<Maybe<Topic>>;
  mergeTopic: (id: string, topicId: string, intoId: string) => Promise<Maybe<true>>;
  moveMaterial: (id: string, materialId: string, topicId: string) => Promise<Maybe<true>>;
  topicStats: (id: string) => Promise<Maybe<TopicStatsView>>;
  practiceAct: (id: string, action: TutorAction) => Promise<Maybe<true>>;
  ibisForm: (id: string, answer: IbisFormAnswer) => Promise<Maybe<true>>;
  onIbis: (listener: (kidId: string, view: IbisView) => void) => () => void;
  onIbisPage: (listener: (kidId: string, page: string, focus?: string) => void) => () => void;
};

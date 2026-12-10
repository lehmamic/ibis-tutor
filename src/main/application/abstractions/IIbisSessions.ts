// IIbisSessions.ts – Ibis for every kid: the panel (a host per kid) and the running conversations ("episodes"),
// found by the secret token their MCP tools come with. Implemented by infrastructure/ibis.
import type { IbisFormAnswer, PracticeStart, TutorAction } from '../../../shared/contracts/inputs.ts';
import type { IbisView } from '../../../shared/views/ibis.ts';

export interface IIbisHost {
  open(page: string): void;
  view(): IbisView;
  kidSays(text: string, page: string): void;
  formAnswer(answer: IbisFormAnswer): Promise<void>;
  setPage(page: string): void;
  startPractice(input: PracticeStart): Promise<string>;
  practiceAct(action: TutorAction): Promise<void>;
}

// What a talk does for its tools (planning, greeting, questions).
export interface ITalkEpisode {
  overview(): Promise<object>;
  say(text: string, options?: string[]): unknown;
  note(text: string): Promise<string>;
  openPage(page: string, focus?: string): unknown;
  askDays(input: { text: string; goalId?: string; to?: string }): Promise<string>;
  askTopics(input: { text: string; goalId: string }): Promise<string>;
  createWorksheet(input: object): Promise<object>;
  worksheets(): Promise<object>;
  startPractice(input: PracticeStart): Promise<unknown>;
}

// What a practice led by Ibis does for its tools.
export interface IPracticeEpisode {
  learner(): Promise<object>;
  chooseSubject(subjectId: string): Promise<string>;
  listTasks(filter: { topic?: string; level?: number; limit?: number }): Promise<object>;
  dueWords(limit?: number): Promise<object>;
  showTask(ref: { taskId?: string; wordId?: string }): Promise<object>;
  showVariant(input: {
    baseTaskId: string;
    question: unknown;
    choices?: string[];
    solutions: string[];
    hint: string;
    explain: string;
    level?: number;
  }): Promise<object>;
  say(text: string): unknown;
  showSolution(): unknown;
  finish(input: { summary: string; level?: number }): Promise<string>;
}

export interface IIbisSessions {
  // Claude Code was just installed or logged in: every Ibis may try again at once.
  claudeReady(): void;
  host(kidId: string): Promise<IIbisHost>;
  // The episode of a tool call: its token, and the kid it must belong to. Throws when it is not running.
  talk(token: string, kidId: string): ITalkEpisode;
  practice(token: string, kidId: string): IPracticeEpisode;
  stop(kidId: string): void;
  stopAll(): void;
}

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
  claudeReady(): void;
  host(kidId: string): Promise<IIbisHost>;
  talk(token: string, kidId: string): ITalkEpisode;
  practice(token: string, kidId: string): IPracticeEpisode;
  stop(kidId: string): void;
  stopAll(): void;
}

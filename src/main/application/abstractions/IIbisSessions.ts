import type { IbisPageTarget, IbisTarget } from '../../../shared/contracts/inputs.ts';
import type { IbisForm, IbisView, TaskModel, TutorView } from '../../../shared/views/ibis.ts';
import type { SpokenText } from '../../../shared/views/languages.ts';
import type { RecordSuggestion } from '../../domain/records/suggestions.ts';
import type { AgentOrder } from './IAgentWork.ts';
import type { IbisEvent } from './IIbisEvents.ts';

export type PracticePart = Omit<TutorView, 'id' | 'status' | 'error' | 'coach' | 'kidQuestion' | 'speech'>;

export type PracticeBegin = { startedAt: string; intro: AgentOrder; covers: string; view: PracticePart };

export type PracticeEnd = {
  summary: string;
  right: number;
  total: number;
  view?: PracticePart;
  suggestions?: RecordSuggestion[];
};

export interface IPracticeEpisode {
  readonly startedAt: string;
  readonly isOpen: boolean;
  readonly isDone: boolean;
  tell(text: string): void;
  show(view: PracticePart): void;
  say(text: string): void;
  showModel(model: TaskModel): boolean;
  speak(text: SpokenText): void;
  ask(text: string): void;
  finished(end: PracticeEnd): void;
}

export interface ITalkEpisode {
  isCurrent(): boolean;
  page(): string;
  say(text: string, options?: string[]): boolean;
  showForm(text: string, form: IbisForm): boolean;
  openPage(page: IbisTarget, focus?: string, target?: IbisPageTarget): boolean;
  noted(): Promise<void>;
  eventsShown(events: IbisEvent[]): void;
}

export interface IIbisHost {
  open(page: string): void;
  view(): IbisView;
  kidSays(text: string, page: string): void;
  setPage(page: string): void;
  openForm(kind: IbisForm['kind']): IbisForm | undefined;
  formAnswered(form: IbisForm, answered: NonNullable<IbisForm['answered']>, text: string, shown: string): void;
  practice(): IPracticeEpisode | null;
  beginPractice(begin: PracticeBegin): void;
}

export interface IJobEpisode {
  readonly jobId: string;
  drawn(template: string): number;
}

export interface IIbisSessions {
  agentReady(): void;
  host(kidId: string): Promise<IIbisHost>;
  talk(token: string, kidId: string): ITalkEpisode;
  practice(token: string, kidId: string): IPracticeEpisode;
  job(token: string, kidId: string): IJobEpisode;
  isLive(token: string | undefined, kidId: string): boolean;
  stop(kidId: string): void;
  stopAll(): void;
}

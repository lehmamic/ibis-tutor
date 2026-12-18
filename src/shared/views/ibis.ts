import type { PracticeStart } from '../contracts/inputs.ts';
import type { Graphic, QuestionPart, Task } from './content.ts';
import type { DayTimes } from './goals.ts';
import type { SubjectId } from './kids.ts';
import type { LanguageTag, ListenView, SpokenText } from './languages.ts';
import type { RewardPartView, TextDiff } from './practice.ts';
import type { KidScene } from './representations.ts';
import type { SelfRatingLevel } from './topics.ts';
import type { MissionParts } from './workspace.ts';

export type TutorStatus = 'starting' | 'thinking' | 'waiting' | 'done' | 'failed';

export type TaskModel = { scene: KidScene; caption?: string };

export type TutorTaskView = {
  shownId: string;
  topic: string;
  level: number;
  kind: Task['kind'];
  question: QuestionPart[];
  choices?: string[];
  answerLang?: LanguageTag;
  listen?: ListenView;
  graphic?: Graphic;
  representation?: KidScene;
  wrongFields?: string[];
  attempts: number;
  state: 'ask' | 'retry' | 'right' | 'shown' | 'answered';
  appHint?: string;
  note?: string;
  diff?: TextDiff;
  // Why: set only once the task is over, so the window never holds the solution of an open task.
  solution?: string;
  explain?: string;
  schoolWay?: string;
  given?: string;
  waiting?: boolean;
  notes?: string[];
  model?: TaskModel;
};

export type TutorView = {
  id: string;
  status: TutorStatus;
  subject?: { id: SubjectId; name: string; color: string };
  task?: TutorTaskView;
  results: boolean[];
  stars: number;
  reward?: RewardPartView[];
  summary?: string;
  error?: string;
  mode?: 'learn' | 'test';
  stepId?: string;
  topicId?: string;
  again?: PracticeStart;
  startedAt?: string;
  review?: { question: string; given: string; solution: string; correct: boolean }[];
  coach?: { id: number; text: string };
  kidQuestion?: string;
  speech?: SpokenText & { id: number };
};

export type IbisForm =
  | {
      kind: 'days';
      goalId?: string;
      max: number;
      days: { date: string; minutes: number | null; free: boolean }[];
      answered?: DayTimes;
    }
  | {
      kind: 'topics';
      topics: { topic: string; label?: string; level?: SelfRatingLevel }[];
      answered?: Record<string, SelfRatingLevel>;
    }
  | {
      kind: 'mission';
      subjectId: string;
      subject: string;
      mission: MissionParts;
      answered?: { choice: MissionChoice };
    };

export type MissionChoice = 'yes' | 'later';

export type IbisMessage = { from: 'ibis' | 'kid' | 'app'; text: string; options?: string[]; form?: IbisForm };

export type IbisView = {
  status: 'off' | 'starting' | 'thinking' | 'waiting';
  owner: 'talk' | 'practice' | null;
  messages: IbisMessage[];
  practice?: TutorView;
};

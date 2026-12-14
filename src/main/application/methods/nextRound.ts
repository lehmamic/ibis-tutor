import { wordTask } from '../../domain/content/pick.ts';
import type { Task } from '../../domain/content/types.ts';
import { byMethod } from '../../domain/methods/itemGroups.ts';
import { LearningStates } from '../../domain/methods/LearningStates.ts';
import type { MethodToolbox } from '../../domain/methods/MethodToolbox.ts';
import { buildRound, type RoundEntry } from '../../domain/methods/round.ts';
import type { ItemStates, LearningItem } from '../../domain/methods/types.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import { scopeItems, WHOLE_SUBJECT } from '../../domain/topics/scope.ts';
import type { ItemKind, PracticeScope, TopicProps } from '../../domain/topics/types.ts';
import { SHEET_TASKS } from '../../domain/worksheets/Worksheet.ts';
import { type LearningContent, taskItem, wordItem } from './learningItems.ts';
import { answeredTopics } from './recordAnswers.ts';

export const DEFAULT_ROUND = 10;
export const MAX_ROUND = 30;

export type RoundSource = {
  methods: MethodToolbox;
  topics: readonly TopicProps[];
  content: LearningContent;
  states: ItemStates;
  today: string;
};

type StepRules = { kind: string; focus: readonly string[] };

export type RoundRequest = {
  subjectId: string;
  scope?: PracticeScope;
  step?: StepRules;
  only?: ItemKind;
  count: number;
  recent?: readonly string[];
};

export type RoundItem = RoundEntry & { kind: ItemKind; task: Task };

export function nextRound(source: RoundSource, request: RoundRequest): RoundItem[] {
  const { tasks, words } = roundPool(source, request);
  const byId = new Map<string, { kind: ItemKind; task: Task }>([
    ...tasks.map((t) => [t.id, { kind: 'task', task: { ...t } }] as const),
    ...words.map((w) => [w.id, { kind: 'word', task: wordTask(w) }] as const),
  ]);
  const items = inTurns(words.map(wordItem), tasks.map(taskItem));
  return buildRound(byMethod(items, source.topics, source.methods), source.states, {
    today: source.today,
    count: request.count,
    recent: request.recent,
  }).map((entry) => ({ ...entry, ...byId.get(entry.id)! }));
}

type PoolSource = Pick<RoundSource, 'topics' | 'content'>;
type PoolRequest = Omit<RoundRequest, 'count' | 'recent'>;

export function roundHolds(source: PoolSource, request: PoolRequest): number {
  const { tasks, words } = roundPool(source, request);
  return tasks.length + words.length;
}

function roundPool({ topics, content }: PoolSource, request: PoolRequest): LearningContent {
  const { subjectId, scope = WHOLE_SUBJECT, step } = request;
  const only = step?.kind === 'flashcards' ? 'word' : request.only;
  const words = only === 'task' ? [] : scopeItems(topics, subjectId, scope, content.words, 'word');
  const tasks = only === 'word' ? [] : scopeItems(topics, subjectId, scope, content.tasks, 'task');
  const focused = tasks.filter((t) => fitsFocus(t.topic, step?.focus ?? []));
  return focused.length >= SHEET_TASKS.min ? { tasks: focused, words: [] } : { tasks, words };
}

// Why loosely: the topics of goals and of tasks are written by different people.
function fitsFocus(topic: string, focus: readonly string[]): boolean {
  const t = topic.toLowerCase();
  return focus.some((f) => {
    const x = f.toLowerCase();
    return !!x && (t.includes(x) || x.includes(t));
  });
}

const inTurns = (a: LearningItem[], b: LearningItem[]): LearningItem[] =>
  Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [...a.slice(i, i + 1), ...b.slice(i, i + 1)]).flat();

export function statesDuring(source: RoundSource, practice: Practice): ItemStates {
  const now = LearningStates.restore(practice.id, source.states);
  now.record({
    answers: practice.itemAnswers,
    topics: answeredTopics(source.methods, source.topics, source.content),
    today: source.today,
  });
  return now.states;
}

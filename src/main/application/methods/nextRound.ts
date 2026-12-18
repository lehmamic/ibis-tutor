import type { Task } from '../../domain/content/types.ts';
import { byTopic } from '../../domain/methods/itemGroups.ts';
import { LearningStates } from '../../domain/methods/LearningStates.ts';
import type { MethodToolbox } from '../../domain/methods/MethodToolbox.ts';
import { type LearningPhase, PHASE_LABELS } from '../../domain/methods/phase.ts';
import { buildRound, type RoundEntry, topicPhases } from '../../domain/methods/round.ts';
import type { StumblingBlock } from '../../domain/methods/stumblingBlocks.ts';
import type { ItemStates, LearningItem } from '../../domain/methods/types.ts';
import {
  type PracticeAmounts,
  ROUND_ITEMS,
  type RoundKind,
  roundKindOf,
  roundSize,
} from '../../domain/practice/amounts.ts';
import type { Practice } from '../../domain/practice/Practice.ts';
import { scopeItems, WHOLE_SUBJECT } from '../../domain/topics/scope.ts';
import type { ItemKind, PracticeScope, SelfRating, TopicProps } from '../../domain/topics/types.ts';
import {
  audibleTasks,
  heardItems,
  type LearningContent,
  listeningIn,
  taskItem,
  taskToShow,
  wordItem,
  wordToShow,
} from './learningItems.ts';
import { answeredTopics } from './recordAnswers.ts';

export const MAX_ROUND = ROUND_ITEMS.max;

export type RoundSource = {
  methods: MethodToolbox;
  topics: readonly TopicProps[];
  content: LearningContent;
  states: ItemStates;
  today: string;
  known?: ReadonlySet<string>;
  unfit?: ReadonlySet<string>;
  withheld?: ReadonlySet<string>;
  ratings?: Readonly<Record<string, SelfRating>>;
  blocks?: ReadonlyMap<string, { active: readonly StumblingBlock[] }>;
};

type StepRules = { kind: string; focus: readonly string[] };

export type RoundRequest = {
  subjectId: string;
  scope?: PracticeScope;
  step?: StepRules;
  only?: ItemKind;
  count: number;
  recent?: readonly string[];
  topicAlone?: boolean;
  forPaper?: boolean;
};

export type RoundItem = RoundEntry & { kind: ItemKind; task: Task };

export type RoundPhase = { topicId: string; topic: string; phase: LearningPhase; label: string };

export type Round = { phases: RoundPhase[]; items: RoundItem[] };

export function nextRound(source: RoundSource, request: RoundRequest): Round {
  const asked = poolOf(source, request);
  const pool = maintainedAlone(source, request, asked.phases)
    ? poolOf(source, { ...request, scope: WHOLE_SUBJECT })
    : asked;
  const { tasks, words } = pool.content;
  const heard = heardItems(pool.content);
  const byId = new Map<string, { kind: ItemKind; task: Task }>([
    ...tasks.map((t) => [t.id, { kind: 'task', task: taskToShow(t, pool.content.subjects) }] as const),
    ...words.map((w) => [w.id, { kind: 'word', task: wordToShow(w, undefined, pool.content)! }] as const),
    ...heard.map((h) => [h.item.id, { kind: 'word', task: wordToShow(h.word, h.direction, pool.content)! }] as const),
  ]);
  const ratings = source.ratings ?? {};
  const items = buildRound(pool.groups, source.states, {
    today: source.today,
    count: request.count,
    recent: request.recent,
    focused: new Set(tasks.filter((t) => fitsFocus(t.topic, request.step?.focus ?? [])).map((t) => t.id)),
    known: source.known,
    unfit: source.unfit,
    ratedKnown: new Set(Object.keys(ratings).filter((id) => ratings[id].level === 'known')),
    blocked: blockedItems(source.blocks),
    finalPass: request.step?.kind === 'finalPass',
  }).map((entry) => ({ ...entry, ...byId.get(entry.id)! }));
  return { phases: pool.phases, items: textsTogether(items) };
}

// Why: the questions of one text belong together, so the child hears it once and not again after other tasks.
function textsTogether(items: readonly RoundItem[]): RoundItem[] {
  const textOf = (i: RoundItem) => i.task.listen?.textId;
  const first = new Map<string, number>();
  items.forEach((item, at) => {
    const text = textOf(item);
    if (text && !first.has(text)) first.set(text, at);
  });
  const place = (item: RoundItem, at: number) => first.get(textOf(item) ?? '') ?? at;
  return items
    .map((item, at) => ({ item, at, place: place(item, at) }))
    .sort((a, b) => a.place - b.place || a.at - b.at)
    .map(({ item }) => item);
}

const blockedItems = (blocks: RoundSource['blocks']): Set<string> =>
  new Set([...(blocks?.values() ?? [])].flatMap((h) => h.active.flatMap((b) => b.itemIds)));

type Pool = { content: LearningContent; groups: ReturnType<typeof byTopic>; phases: RoundPhase[] };

function poolOf(source: RoundSource, request: PoolRequest): Pool {
  const content = roundPool(source, request);
  const words = [...content.words.map(wordItem), ...heardItems(content).map((h) => h.item)];
  const items = inTurns(words, content.tasks.map(taskItem));
  const groups = byTopic(items, source.topics, source.methods);
  const phases = topicPhases(groups, source.states, source.today).flatMap(({ group, phase }) =>
    group.topic ? [{ topicId: group.topic.id, topic: group.topic.name, phase, label: PHASE_LABELS[phase] }] : [],
  );
  return { content, groups, phases };
}

// Why the caller decides: a goal with one topic, a replaced step and a free sheet have the same scope as a topic the
// child chose alone, but they keep their limits and are never mixed with other topics.
function maintainedAlone(source: RoundSource, request: RoundRequest, phases: readonly RoundPhase[]): boolean {
  const { scope, step, topicAlone } = request;
  if (!topicAlone || step || !scope || scope.limit || scope.topicIds.length !== 1) return false;
  return phases.length === 1 && phases[0].phase === 'maintain';
}

type PoolSource = Pick<RoundSource, 'topics' | 'content' | 'withheld'>;
type PoolRequest = Omit<RoundRequest, 'count' | 'recent' | 'topicAlone'>;

export function roundHolds(source: PoolSource, request: PoolRequest): number {
  const { tasks, words } = roundPool(source, request);
  return tasks.length + words.length;
}

export type PlannedRound = { minutes: number; items: number };

export function plannedRound(
  source: PoolSource,
  request: PoolRequest,
  plan: { minutes: number; amounts: PracticeAmounts },
): PlannedRound {
  return { minutes: plan.minutes, items: roundSize(plan.amounts, plan.minutes, roundKind(source, request)) };
}

function roundKind(source: PoolSource, request: PoolRequest): RoundKind {
  const { tasks, words } = roundPool(source, request);
  return roundKindOf({ tasks: tasks.length, words: words.length });
}

// Why withheld here: a task of the kid's open homework would show its solution after the answer.
function roundPool({ topics, content, withheld }: PoolSource, request: PoolRequest): LearningContent {
  const { subjectId, scope = WHOLE_SUBJECT, step } = request;
  const only = request.only ?? (step?.kind === 'flashcards' ? 'word' : undefined);
  const subjects = request.forPaper
    ? listeningIn(content.subjects, { listening: false })
    : listeningIn(content.subjects, scope);
  const words = only === 'task' ? [] : scopeItems(topics, subjectId, scope, content.words, 'word');
  const open = withheld?.size ? content.tasks.filter((t) => !withheld.has(t.id)) : content.tasks;
  const tasks = only === 'word' ? [] : scopeItems(topics, subjectId, scope, audibleTasks(open, subjects), 'task');
  return { tasks, words, subjects };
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
    topics: answeredTopics(source.methods, source.topics, source.content, practice.itemAnswers),
    today: source.today,
  });
  return now.states;
}

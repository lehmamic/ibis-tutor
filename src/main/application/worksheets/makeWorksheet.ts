import type { Task } from '../../domain/content/types.ts';
import { makeVariant, type VariantInput } from '../../domain/content/variant.ts';
import { GOAL_GONE } from '../../domain/goals/Goal.ts';
import { KidError } from '../../domain/KidError.ts';
import { inTopics, oneTopic, practiceScope, WHOLE_SUBJECT } from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import { freeCode, SHEET_TASKS, Worksheet } from '../../domain/worksheets/Worksheet.ts';
import { nextRound, roundHolds } from '../methods/nextRound.ts';
import type { WorksheetDeps } from './WorksheetDeps.ts';

export const SHEET_ROUND = 10;
export const TEST_ROUND = 12;

type SheetVariant = VariantInput & { baseTaskId: string };

export type NewWorksheet = {
  subject: string;
  title: string;
  stepId?: string;
  goalId?: string;
  topicId?: string;
  wholeSubject?: boolean;
  focus?: string[];
  test?: boolean;
  minutes?: number;
  count?: number;
  variants?: SheetVariant[];
};

export type SheetByRule = {
  stepId?: string;
  subjectId?: string;
  goalId?: string;
  topicId?: string;
  wholeSubject?: boolean;
};

export async function makeWorksheet(deps: WorksheetDeps, kidId: string, input: NewWorksheet): Promise<Worksheet> {
  const [subjects, book, goals, content, learning] = await Promise.all([
    deps.subjects.read(kidId),
    deps.topics.read(kidId),
    deps.goals.read(kidId),
    deps.content.read(kidId),
    deps.learning.read(kidId),
  ]);
  const subject = subjects.byId(input.subject);
  if (!subject) throw new Error('Unknown subject: ' + input.subject);
  const topics = book.list();
  const step = input.stepId ? goals.step(input.stepId)?.state : undefined;
  if (input.stepId && !step) throw new Error('Unknown step: ' + input.stepId);
  const goalId = step?.goalId ?? input.goalId;
  const goal = goalId ? goals.goal(goalId)?.state : undefined;
  if (goalId && goal?.subject !== subject.id)
    throw new Error(`Goal ${goalId} is not a goal of subject ${subject.id}. Use a goalId from get_overview.`);
  const outer = input.wholeSubject ? WHOLE_SUBJECT : practiceScope(topics, step, goal);
  const of = step ? `Step ${step.id}` : goal ? `Goal ${goal.id}` : `Subject ${subject.id}`;
  const given = input.topicId ? canonical(topics, input.topicId) : undefined;
  if (input.topicId && (!given || given.subject !== subject.id))
    throw new Error(
      `Unknown topic ${input.topicId} for subject ${subject.id}. Use a topic id of this subject from get_overview, or leave topicId out.`,
    );
  if (given && !inTopics(topics, outer.topicIds, given.id))
    throw new Error(
      `${of} practises the topics [${outer.topicIds.join(', ')}], not ${given.id}. Leave topicId out or use one of them.`,
    );
  const scope = given && !step ? { ...outer, topicIds: [given.id] } : outer;
  const round = nextRound(
    { methods: deps.methods, topics, content, states: learning.states, today: deps.clock.today() },
    { subjectId: subject.id, scope, step, count: input.count ?? (input.test ? TEST_ROUND : SHEET_ROUND) },
  ).map((item) => item.task);
  const tasks = withVariants(round, input.variants ?? []);
  // Why the scope's one topic first: so a sheet and its step never disagree.
  const topic =
    scope.topicIds.length === 1
      ? canonical(topics, scope.topicIds[0])
      : oneTopic(
          topics,
          tasks.map((t) => t.topicId),
        );
  const focus = input.focus ?? (input.topicId && !step ? tagsOf(round) : []);
  const used = new Set((await deps.worksheets.listOpen(kidId)).map((w) => w.code));
  const sheet = Worksheet.create(kidId, {
    id: deps.ids.newId('ws'),
    code: freeCode(used),
    subject: subject.id,
    goalId: input.wholeSubject ? undefined : goalId,
    stepId: input.stepId,
    ...(topic ? { topicId: topic.id } : {}),
    title: input.title || subject.name,
    ...(focus.length ? { focus } : {}),
    test: !!input.test,
    tasks,
    created: deps.clock.now(),
  });
  await deps.files.addPdf(kidId, sheet.state, { subjectName: subject.name, minutes: input.minutes });
  deps.worksheets.add(sheet);
  return sheet;
}

const tagsOf = (tasks: readonly Task[]): string[] => [...new Set(tasks.filter((t) => !t.wordId).map((t) => t.topic))];

function withVariants(round: readonly Task[], variants: readonly SheetVariant[]): Task[] {
  const made = variants.map((v, i) => {
    const base = round.find((t) => t.id === v.baseTaskId && !t.wordId);
    if (!base)
      throw new Error(
        `A variant needs a task of this sheet's round as its base: ${v.baseTaskId} is not in it. Call next_round with the same step, goal or topic and the same count again.`,
      );
    return {
      baseId: base.id,
      task: {
        ...makeVariant(base, v),
        id: base.id + '~w' + (i + 1),
        subject: base.subject,
        ...(base.topicId ? { topicId: base.topicId } : {}),
      },
    };
  });
  const first = new Map([...made].reverse().map((v) => [v.baseId, v.task]));
  const more = made.map((v) => v.task).filter((t) => ![...first.values()].includes(t));
  return [...round.map((t) => first.get(t.id) ?? t), ...more];
}

export async function sheetByRule(deps: WorksheetDeps, kidId: string, input: SheetByRule): Promise<Worksheet> {
  if (input.topicId && !input.stepId) return topicSheet(deps, kidId, input.topicId, input.goalId);
  const [subjects, book, goals, content] = await Promise.all([
    deps.subjects.read(kidId),
    deps.topics.read(kidId),
    deps.goals.read(kidId),
    deps.content.read(kidId),
  ]);
  const step = input.stepId ? goals.step(input.stepId)?.state : undefined;
  if (input.stepId && !step) throw new Error('Unknown step: ' + input.stepId);
  const goalId = step?.goalId ?? input.goalId;
  const goal = goalId ? goals.goal(goalId)?.state : undefined;
  if (input.goalId && !step && !goal) throw new Error('Unknown goal: ' + input.goalId);
  const subject = subjects.byId(step?.subject ?? goal?.subject ?? input.subjectId);
  if (!subject) throw new Error('Unknown subject');
  const topics = book.list();
  const scope = input.wholeSubject ? WHOLE_SUBJECT : practiceScope(topics, step, goal);
  if (roundHolds({ topics, content }, { subjectId: subject.id, scope, step }) < SHEET_TASKS.min)
    throw new KidError(
      scope.topicIds.length
        ? `Zu «${scope.topicIds.map((id) => topics.find((t) => t.id === id)?.name).join(', ')}» gibt es noch zu wenig Aufgaben für ein Blatt.`
        : scope.limit
          ? 'Mit der Eingrenzung dieses Ziels gibt es noch zu wenig Aufgaben für ein Blatt.'
          : 'Für ein Arbeitsblatt gibt es noch zu wenig Aufgaben. Lade zuerst Material hoch.',
    );
  const title = step?.title || (goal ? 'Gemischt: ' + goal.title : subject.name);
  return makeWorksheet(deps, kidId, {
    subject: subject.id,
    title,
    stepId: step?.id,
    goalId: goal?.id,
    focus: step?.focus,
    wholeSubject: input.wholeSubject,
    test: step?.kind === 'practiceTest',
    minutes: step?.minutes,
  });
}

async function topicSheet(deps: WorksheetDeps, kidId: string, topicId: string, goalId?: string): Promise<Worksheet> {
  const [subjects, book, goals, content] = await Promise.all([
    deps.subjects.read(kidId),
    deps.topics.read(kidId),
    deps.goals.read(kidId),
    deps.content.read(kidId),
  ]);
  const topics = book.list();
  const topic = canonical(topics, topicId);
  if (!topic) throw new KidError('Dieses Thema gibt es nicht mehr. Lade die Seite neu.');
  const subject = subjects.byId(topic.subject);
  if (!subject) throw new KidError('Das Fach dieses Themas gibt es nicht mehr.');
  const goal = goalId ? goals.goal(goalId)?.state : undefined;
  if (goalId && (!goal || goal.subject !== subject.id)) throw new KidError(GOAL_GONE);
  if (goal && !inTopics(topics, goal.scope.topicIds, topic.id))
    throw new KidError(`«${topic.name}» gehört nicht zu diesem Ziel. Füg es beim Ziel unter «Themen» hinzu.`);
  const scope = practiceScope(topics, { topicId: topic.id, subject: subject.id }, goal);
  if (roundHolds({ topics, content }, { subjectId: subject.id, scope }) < SHEET_TASKS.min)
    throw new KidError(`Zu «${topic.name}» gibt es noch zu wenig Aufgaben für ein Blatt. Lade mehr Material hoch.`);
  return makeWorksheet(deps, kidId, {
    subject: subject.id,
    title: topic.name,
    topicId: topic.id,
    ...(goal ? { goalId: goal.id } : {}),
  });
}

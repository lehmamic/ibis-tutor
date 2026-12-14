import { pickTasks } from '../../domain/content/pick.ts';
import type { Task } from '../../domain/content/types.ts';
import { makeVariant, type VariantInput } from '../../domain/content/variant.ts';
import { GOAL_GONE } from '../../domain/goals/Goal.ts';
import { KidError } from '../../domain/KidError.ts';
import {
  inScope,
  inTopics,
  oneTopic,
  practiceScope,
  scopeEnough,
  scopeItems,
  WHOLE_SUBJECT,
} from '../../domain/topics/scope.ts';
import { canonical } from '../../domain/topics/Topic.ts';
import { freeCode, SHEET_TASKS, Worksheet } from '../../domain/worksheets/Worksheet.ts';
import type { WorksheetDeps } from './WorksheetDeps.ts';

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
  taskIds: string[];
  variants?: (VariantInput & { baseTaskId: string })[];
};

export type SheetByRule = {
  stepId?: string;
  subjectId?: string;
  goalId?: string;
  topicId?: string;
  wholeSubject?: boolean;
};

export async function makeWorksheet(deps: WorksheetDeps, kidId: string, input: NewWorksheet): Promise<Worksheet> {
  const [subjects, book, goals, allTasks] = await Promise.all([
    deps.subjects.read(kidId),
    deps.topics.read(kidId),
    deps.goals.read(kidId),
    deps.content.read(kidId).then((c) => [...c.tasks]),
  ]);
  const subject = subjects.byId(input.subject);
  if (!subject) throw new Error('Unknown subject: ' + input.subject);
  const all = allTasks.filter((t) => t.subject === subject.id);
  const tasks: Task[] = [];
  for (const id of input.taskIds || []) {
    const t = all.find((x) => x.id === id);
    if (!t) throw new Error('Unknown task: ' + id + '. Use ids from list_tasks.');
    tasks.push(t);
  }
  for (const [i, v] of (input.variants || []).entries()) {
    const base = all.find((x) => x.id === v.baseTaskId);
    if (!base) throw new Error('A variant needs an approved task as its base: ' + v.baseTaskId);
    tasks.push({
      ...makeVariant(base, v, subject),
      id: base.id + '~w' + (i + 1),
      subject: subject.id,
      ...(base.topicId ? { topicId: base.topicId } : {}),
    });
  }
  if (tasks.length < SHEET_TASKS.min || tasks.length > SHEET_TASKS.max)
    throw new Error(`A worksheet has ${SHEET_TASKS.min} to ${SHEET_TASKS.max} tasks (now ${tasks.length}).`);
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
  const baseOf = (t: Task) => all.find((x) => x.id === t.id.replace(/~w\d+$/, '')) ?? {};
  const outside = tasks.filter((t) => !inScope(topics, scope, baseOf(t), 'task')).map((t) => t.id);
  if (outside.length)
    throw new Error(
      `${of} practises the topics [${scope.topicIds.join(', ')}]${scope.limit ? " inside the goal's limit" : ''}: use only their tasks (list_tasks with stepId, goalId or topicId). Not in them: ${outside.join(', ')}.`,
    );
  // Why the scope's one topic first: so a sheet and its step never disagree.
  const topic =
    scope.topicIds.length === 1
      ? canonical(topics, scope.topicIds[0])
      : oneTopic(
          topics,
          tasks.map((t) => t.topicId),
        );
  const used = new Set((await deps.worksheets.listOpen(kidId)).map((w) => w.code));
  const sheet = Worksheet.create(kidId, {
    id: deps.ids.newId('ws'),
    code: freeCode(used),
    subject: subject.id,
    goalId: input.wholeSubject ? undefined : goalId,
    stepId: input.stepId,
    ...(topic ? { topicId: topic.id } : {}),
    title: input.title || subject.name,
    ...(input.focus?.length ? { focus: input.focus } : {}),
    test: !!input.test,
    tasks,
    created: deps.clock.now(),
  });
  await deps.files.addPdf(kidId, sheet.state, { subjectName: subject.name, minutes: input.minutes });
  deps.worksheets.add(sheet);
  return sheet;
}

// Why loosely: the topics of goals and of tasks are written by different people.
export const fitsTopic = (topic: string, focus: string[]): boolean => {
  const t = topic.toLowerCase();
  return focus.some((f) => {
    const x = f.toLowerCase();
    return !!x && (t.includes(x) || x.includes(t));
  });
};

export async function sheetByRule(deps: WorksheetDeps, kidId: string, input: SheetByRule): Promise<Worksheet> {
  if (input.topicId && !input.stepId) return topicSheet(deps, kidId, input.topicId, input.goalId);
  const [subjects, book, goals, tasks] = await Promise.all([
    deps.subjects.read(kidId),
    deps.topics.read(kidId),
    deps.goals.read(kidId),
    deps.content.read(kidId).then((c) => [...c.tasks]),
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
  let pool = scopeItems(topics, subject.id, scope, tasks, 'task');
  if (!scopeEnough('sheet', pool.length, 0))
    throw new KidError(
      scope.topicIds.length
        ? `Zu «${scope.topicIds.map((id) => topics.find((t) => t.id === id)?.name).join(', ')}» gibt es noch zu wenig Aufgaben für ein Blatt.`
        : scope.limit
          ? 'Mit der Eingrenzung dieses Ziels gibt es noch zu wenig Aufgaben für ein Blatt.'
          : 'Für ein Arbeitsblatt gibt es noch zu wenig Aufgaben. Lade zuerst Material hoch.',
    );
  const focused = pool.filter((t) => fitsTopic(t.topic, step?.focus ?? []));
  if (focused.length >= SHEET_TASKS.min) pool = focused;
  const chosen = pickTasks(pool, subject.level, step?.kind === 'practiceTest' ? 12 : 10);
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
    taskIds: chosen.map((t) => t.id),
  });
}

async function topicSheet(deps: WorksheetDeps, kidId: string, topicId: string, goalId?: string): Promise<Worksheet> {
  const [subjects, book, goals, tasks] = await Promise.all([
    deps.subjects.read(kidId),
    deps.topics.read(kidId),
    deps.goals.read(kidId),
    deps.content.read(kidId).then((c) => [...c.tasks]),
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
  const pool = scopeItems(topics, subject.id, scope, tasks, 'task');
  if (!scopeEnough('sheet', pool.length, 0))
    throw new KidError(`Zu «${topic.name}» gibt es noch zu wenig Aufgaben für ein Blatt. Lade mehr Material hoch.`);
  const chosen = pickTasks(pool, subject.level, 10);
  return makeWorksheet(deps, kidId, {
    subject: subject.id,
    title: topic.name,
    topicId: topic.id,
    ...(goal ? { goalId: goal.id } : {}),
    focus: [...new Set(chosen.map((t) => t.topic))],
    taskIds: chosen.map((t) => t.id),
  });
}

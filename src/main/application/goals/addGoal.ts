import { Goal } from '../../domain/goals/Goal.ts';
import { DATE, type GoalKind, type GoalProps, type PlanStepProps } from '../../domain/goals/types.ts';
import { KidError } from '../../domain/KidError.ts';
import type { GoalDeps } from './GoalDeps.ts';
import { fallbackSteps } from './planRules.ts';
import { type LimitArgs, limitChange } from './scopeArgs.ts';
import { checkGoalScope } from './scopeResolution.ts';
import { goalTopics, withNames } from './stepTopics.ts';

export const SUBJECT_GONE = 'Dieses Fach gibt es nicht. Lade die Seite neu.';

export type GoalInput = {
  kidId: string;
  title: string;
  subject: string;
  kind: GoalKind;
  date?: string;
  aim?: string;
  scope?: { topicIds?: string[]; limit?: LimitArgs };
};

export type AddedGoal = { goal: GoalProps; steps: PlanStepProps[] };

// Why: the typed topic names are made only after every check, so a goal that fails makes no topic.
export async function addGoal(deps: GoalDeps, input: GoalInput, names: string[]): Promise<AddedGoal> {
  const { kidId, subject, kind } = input;
  if (!(await deps.subjects.exists(kidId, subject))) throw new KidError(SUBJECT_GONE);
  const today = deps.clock.today();
  const date = input.date && DATE.test(input.date) ? input.date : undefined;
  Goal.checkNew(kind, date, today);
  const topicBook = await deps.topics.load(kidId);
  const topics = topicBook.list();
  const picked = goalTopics(topics, subject, input.scope?.topicIds ?? []);
  const limit = input.scope?.limit && limitChange(input.scope.limit);
  await checkGoalScope(deps, kidId, subject, { topicIds: picked, ...(limit ? { limit } : {}) }, topics);
  const fresh = withNames(
    topics,
    subject,
    picked,
    names,
    (name) => topicBook.findOrAdd(subject, name, 'goal', { id: deps.ids.newId('tp'), created: deps.clock.now() }).state,
  );
  const goal = Goal.create(
    {
      id: deps.ids.newId('g'),
      title: input.title,
      subject,
      kind,
      date,
      aim: input.aim,
      topicIds: fresh.ids,
      ...(limit ? { limit } : {}),
      created: deps.clock.now(),
    },
    today,
  );
  const book = await deps.goals.load(kidId);
  if (kind === 'exam' && date) {
    let appointment = book.examOn(subject, date);
    if (!appointment) {
      appointment = { id: deps.ids.newId('a'), type: 'exam', subject, title: goal.title, date };
      book.addAppointment(appointment);
    }
    goal.linkAppointment(appointment.id);
  }
  const settings = await deps.planSettings.read(kidId);
  const steps = fallbackSteps({ today, ...settings, goal: goal.state, otherSteps: book.steps.map((s) => s.state) }).map(
    (s) => ({ ...s, id: deps.ids.newId('s') }),
  );
  book.addGoal(goal, steps, fresh.made);
  return { goal: goal.state, steps };
}

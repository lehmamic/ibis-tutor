// addGoal.ts – Adding a goal, shared by AddGoal and AddAppointment (an exam entered as an appointment is a goal).
// It runs inside the caller's unit of work.
import { Goal } from '../../domain/goals/Goal.ts';
import { DATE, type GoalKind, type GoalProps, type PlanStepProps } from '../../domain/goals/types.ts';
import { KidError } from '../../domain/KidError.ts';
import type { GoalDeps } from './GoalDeps.ts';
import { fallbackSteps } from './planRules.ts';
import { goalTopics, withNames } from './stepTopics.ts';

// What comes in an exam: one line each (e.g. "Seiten 74–90", "Wörter zur Familie").
export const MAX_TOPIC_LINES = 15;
export const SUBJECT_GONE = 'Dieses Fach gibt es nicht. Lade die Seite neu.';

export type GoalInput = {
  kidId: string;
  title: string;
  subject: string;
  kind: GoalKind;
  date?: string;
  topics: string[];
  topicIds: string[];
};

export type AddedGoal = { goal: GoalProps; steps: PlanStepProps[] };

export const topicLines = (lines: string[]): string[] => lines.filter(Boolean).slice(0, MAX_TOPIC_LINES);

// names: topics the kid typed in the goal form; they are made only now, after every check.
export async function addGoal(deps: GoalDeps, input: GoalInput, names: string[]): Promise<AddedGoal> {
  const { kidId, subject, kind } = input;
  if (!(await deps.subjects.exists(kidId, subject))) throw new KidError(SUBJECT_GONE);
  const today = deps.clock.today();
  const date = input.date && DATE.test(input.date) ? input.date : undefined;
  Goal.checkNew(kind, date, today);
  const topicBook = await deps.topics.load(kidId);
  const topics = topicBook.list();
  const picked = goalTopics(topics, subject, input.topicIds);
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
      topics: topicLines(input.topics),
      topicIds: fresh.ids,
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

import type { PracticeStart } from '../../../shared/contracts/inputs.ts';
import type { GoalProps, PlanStepProps } from '../../domain/goals/types.ts';
import { KidError } from '../../domain/KidError.ts';
import type { Subject } from '../../domain/kids/types.ts';
import { Practice } from '../../domain/practice/Practice.ts';
import { scopeEnough, scopeItems } from '../../domain/topics/scope.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import type { IIbisHost } from '../abstractions/IIbisSessions.ts';
import { finishPractice } from '../practice/finishPractice.ts';
import { scopeFor } from '../topics/scopeFor.ts';
import { scopeText } from '../topics/scopeText.ts';
import type { IbisDeps } from './IbisDeps.ts';
import { practiceView } from './practiceView.ts';

export const PRACTICE_STARTED = 'Practice started. The panel belongs to the practice now.';

type Chosen = {
  subject?: Subject;
  step?: Readonly<PlanStepProps>;
  goal?: Readonly<GoalProps>;
  topic?: Readonly<TopicProps>;
};

async function choose(deps: IbisDeps, kidId: string, input: PracticeStart): Promise<Chosen> {
  const [book, goals, subjects] = await Promise.all([
    deps.topics.read(kidId),
    deps.goals.read(kidId),
    deps.subjects.read(kidId),
  ]);
  let subjectId = input.subjectId;
  const topic = input.topicId && !input.stepId ? book.canonical(input.topicId)?.state : undefined;
  if (input.topicId && !input.stepId && !topic)
    throw new KidError('Dieses Thema gibt es nicht mehr. Lade die Seite neu.');
  if (topic && subjectId && topic.subject !== subjectId)
    throw new KidError('Dieses Thema gehört zu einem anderen Fach.');
  if (topic) subjectId = topic.subject;
  const step = input.stepId ? goals.step(input.stepId)?.state : undefined;
  if (input.stepId && !step) throw new Error('Unknown step: ' + input.stepId);
  if (step) subjectId = step.subject;
  const found = input.goalId && !step && !topic ? goals.goal(input.goalId) : undefined;
  const goal = found?.isActive ? found.state : undefined;
  if (input.goalId && !step && !topic && !goal)
    throw new KidError('Dieses Lernziel gibt es nicht mehr. Lade die Seite neu.');
  if (goal && subjectId && goal.subject !== subjectId)
    throw new KidError('Dieses Lernziel gehört zu einem anderen Fach.');
  if (goal) subjectId = goal.subject;
  const subject = subjectId ? subjects.byId(subjectId) : undefined;
  if (subjectId && !subject)
    throw new KidError(
      topic ? 'Das Fach dieses Themas gibt es nicht mehr.' : 'Dieses Fach gibt es nicht mehr. Lade die Seite neu.',
    );
  return { subject, step, goal, topic };
}

// Why: the scope is never widened by itself: an empty scope is said, and the kid chooses the whole subject.
async function scopeOf(deps: IbisDeps, kidId: string, input: PracticeStart, c: Chosen): Promise<string[]> {
  const ask = c.step ? { stepId: c.step.id } : c.goal ? { goalId: c.goal.id } : undefined;
  if (input.wholeSubject) return [];
  if (ask) return (await scopeFor(deps, kidId, c.subject?.id ?? '', ask)) ?? [];
  return c.topic ? [c.topic.id] : [];
}

async function checkScope(deps: IbisDeps, kidId: string, c: Chosen, scope: string[], topics: TopicProps[]) {
  if (!scope.length || !c.subject) return;
  const content = await deps.record.read(kidId);
  const subjectId = c.subject.id;
  const n = <T extends { subject: string; topicId?: string }>(items: T[]) =>
    scopeItems(topics, subjectId, scope, items).length;
  if (scopeEnough(c.step?.kind === 'flashcards' ? 'flashcards' : 'screen', n(content.tasks), n(content.words))) return;
  const names = scope
    .map((id) => topics.find((t) => t.id === id)?.name)
    .filter(Boolean)
    .join(', ');
  throw new KidError(
    `Zu «${names}» gibt es noch nichts zum Üben. Lass Ibis Übungen dazu machen, oder übe diesmal das ganze Fach.`,
  );
}

function practiceIntro(input: PracticeStart, c: Chosen, mode: 'learn' | 'test', covers: string): string {
  const { subject, step, goal } = c;
  const about =
    (step
      ? ` It is the plan step "${step.title}" (kind ${step.kind}, about ${step.minutes} minutes${step.focus.length ? ', focus: ' + step.focus.join(', ') : ''}).`
      : goal && !input.wholeSubject
        ? ` It is for the learning goal "${goal.title}".`
        : '') +
    (input.wholeSubject
      ? ' The kid chose the whole subject this once (the planned topics have too little): list_tasks and list_due_words show the whole subject.'
      : covers
        ? ` Only the ${covers}: list_tasks, list_due_words and get_learner show only their tasks and words.`
        : '');
  const test =
    mode === 'test'
      ? ' This is a PRACTICE TEST (test mode): no hints, no feedback per task, about 8–12 tasks like in a real exam, then finish_session.'
      : '';
  return (
    (subject
      ? `[app] A new practice session starts. Subject: ${subject.name} (id ${subject.id}).`
      : '[app] A new practice session starts. The kid did not choose a subject: pick one with choose_subject.') +
    about +
    test +
    ' Load the skill ibis:practice-session and begin.'
  );
}

export async function startIbisPractice(
  deps: IbisDeps,
  kidId: string,
  host: IIbisHost,
  input: PracticeStart,
): Promise<string> {
  const chosen = await choose(deps, kidId, input);
  const { subject, step, goal } = chosen;
  const mode = input.mode ?? (step?.kind === 'practiceTest' ? 'test' : 'learn');
  const scope = await scopeOf(deps, kidId, input, chosen);
  const [book, goalBook] = await Promise.all([deps.topics.read(kidId), deps.goals.read(kidId)]);
  const topics = book.list();
  const goals = goalBook.goals.map((g) => g.state);
  await checkScope(deps, kidId, chosen, scope, topics);
  // Why: the practice before is saved first: it may have failed with answered tasks that are not saved yet.
  const before = await deps.practices.load(kidId, 'ibis');
  if (before && !before.isDone) await finishPractice(deps, before);
  const practice = Practice.withIbis(
    kidId,
    {
      mode,
      subjectId: subject?.id ?? null,
      topicIds: scope,
      startedAt: deps.clock.now(),
      ...(step ? { stepId: step.id } : {}),
      // Why: a practice widened to the whole subject counts for no goal.
      ...(!input.wholeSubject && (step?.goalId ?? goal?.id) ? { goalId: step?.goalId ?? goal?.id } : {}),
    },
    { again: input },
  );
  deps.practices.start(practice);
  host.beginPractice({
    startedAt: practice.info.startedAt,
    intro: practiceIntro(input, chosen, mode, scopeText(topics, goals, { topicIds: scope })),
    covers: input.wholeSubject
      ? 'the whole subject'
      : scopeText(topics, goals, { goalId: step?.goalId ?? goal?.id, topicIds: scope }),
    view: practiceView(practice, subject),
  });
  return PRACTICE_STARTED;
}

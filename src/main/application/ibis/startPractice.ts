import type { PracticeStart } from '../../../shared/contracts/inputs.ts';
import { KidError } from '../../domain/KidError.ts';
import type { Subject } from '../../domain/kids/types.ts';
import { Practice } from '../../domain/practice/Practice.ts';
import { choseNothing, type PracticeArea } from '../../domain/practice/practiceArea.ts';
import { type ResolvedPracticeStart, resolvePracticeStart } from '../../domain/practice/practiceStart.ts';
import { inTopics, isNarrowed, liveTopics, scopeEnough, scopeItems } from '../../domain/topics/scope.ts';
import type { TopicProps } from '../../domain/topics/types.ts';
import type { AgentOrder } from '../abstractions/IAgentWork.ts';
import type { IIbisHost } from '../abstractions/IIbisSessions.ts';
import type { PracticeContent } from '../abstractions/IPracticeRecord.ts';
import { audibleTasks, listeningIn } from '../methods/learningItems.ts';
import { type PlannedRound, plannedRound } from '../methods/nextRound.ts';
import { defaultArea } from '../practice/defaultArea.ts';
import { finishOpenPractice } from '../practice/finishPractice.ts';
import { scopeText } from '../topics/scopeText.ts';
import type { IbisDeps } from './IbisDeps.ts';
import { practiceView } from './practiceView.ts';

export const PRACTICE_STARTED = 'Practice started. The panel belongs to the practice now.';

type Chosen = ResolvedPracticeStart<Subject>;

const nothingToPractise = (names: string) =>
  `Zu «${names}» gibt es noch nichts zum Üben. Lass Ibis Übungen dazu machen, oder übe diesmal das ganze Fach.`;

const NOTHING_IN_LIMIT =
  'Mit der Eingrenzung dieses Ziels gibt es noch nichts zum Üben. Lass Ibis Übungen dazu machen, oder übe diesmal das ganze Fach.';

// Why: the scope is never widened by itself: an empty scope is said, and the kid chooses the whole subject.
function refuseThinScope(c: Chosen, topics: TopicProps[], content: PracticeContent): void {
  const { subject, scope, step } = c;
  if (!isNarrowed(scope) || !subject) return;
  const audible = audibleTasks(content.tasks, listeningIn(content.subjects, scope));
  const tasks = scopeItems(topics, subject.id, scope, audible, 'task').length;
  const words = scopeItems(topics, subject.id, scope, content.words, 'word').length;
  if (scopeEnough(step?.state.kind === 'flashcards' ? 'flashcards' : 'screen', tasks, words)) return;
  const names = scope.topicIds
    .map((id) => topics.find((t) => t.id === id)?.name)
    .filter(Boolean)
    .join(', ');
  throw new KidError(names || !scope.limit ? nothingToPractise(names) : NOTHING_IN_LIMIT);
}

const methodIntro = (names: string[]): string =>
  names.length
    ? ` Learning method: ${names.map((n) => `«${n}»`).join(', ')} (name it to the kid). The app decides what comes next: next_round.`
    : '';

const PHASE_INTRO =
  ' next_round names the learning phase of each topic (Überblick, Festigen, Halten): tell the kid the phase by its name, e.g. «Heute machen wir den Überblick».';

const MAINTAIN_MIX =
  ' A topic chosen alone that is in the phase Halten is mixed with other topics of the subject by next_round; that is the only time items of other topics come.';

const plannedIntro = (planned: PlannedRound | null): string =>
  planned
    ? ` Planned: about ${planned.items} items in ${planned.minutes} minutes (the parents' setting; next_round names it in planned). Keep going until the kid has done about that many; if the subject has fewer, use variants or tell the kid that material is missing.`
    : '';

const areaIntro = (area: PracticeArea | undefined): string =>
  !area
    ? ''
    : 'stepId' in area
      ? ' The kid chose nothing, so the app took the plan step of today.'
      : 'goalId' in area
        ? ' The kid chose nothing, so the app took the next exam that still has parts never practised.'
        : ' The kid chose nothing, so the app took the current topic (or the one the mission names). The kid can choose another topic any time.';

function practiceIntro(
  input: PracticeStart,
  c: Chosen,
  mode: 'learn' | 'test',
  covers: string,
  methodNames: string[],
  area: PracticeArea | undefined,
  planned: PlannedRound | null,
): AgentOrder {
  const { subject, goal } = c;
  const step = c.step?.state;
  const about =
    (step
      ? ` It is the plan step "${step.title}" (kind ${step.kind}, about ${step.minutes} minutes${step.focus.length ? ', focus: ' + step.focus.join(', ') : ''}).`
      : goal && !input.wholeSubject
        ? ` It is for the goal "${goal.title}".`
        : '') +
    (input.wholeSubject
      ? ' The kid chose the whole subject this once (the planned topics have too little): next_round and list_tasks show the whole subject.'
      : covers
        ? ` Only the ${covers}: next_round, list_tasks and get_learner show only their tasks and words.`
        : '');
  const test =
    mode === 'test'
      ? ' This is a PRACTICE TEST (test mode): no hints, no feedback per task, the planned number of tasks like in a real exam, then finish_session.'
      : '';
  return (w) =>
    (subject
      ? `[app] A new practice session starts. Subject: ${subject.name} (id ${subject.id}).`
      : '[app] A new practice session starts. The kid did not choose a subject: pick one with choose_subject.') +
    about +
    areaIntro(area) +
    plannedIntro(planned) +
    methodIntro(methodNames) +
    (methodNames.length ? PHASE_INTRO : '') +
    (c.topic && !c.step && !c.goal ? MAINTAIN_MIX : '') +
    test +
    ` Load the skill ${w.skill('practice-session')} and begin.`;
}

export async function startIbisPractice(
  deps: IbisDeps,
  kidId: string,
  host: IIbisHost,
  input: PracticeStart,
): Promise<string> {
  const [book, goalBook, subjects, content] = await Promise.all([
    deps.topics.read(kidId),
    deps.goals.read(kidId),
    deps.subjects.read(kidId),
    deps.record.read(kidId),
  ]);
  const area =
    input.subjectId && choseNothing(input) && subjects.byId(input.subjectId)
      ? await defaultArea(deps, kidId, input.subjectId, 'ibis', content)
      : undefined;
  const chosen = resolvePracticeStart({ ...input, ...area }, { book, goals: goalBook, subjects: subjects.list() });
  const { subject, step, scope, goalId } = chosen;
  const topics = book.list();
  const goals = goalBook.goals.map((g) => g.state);
  refuseThinScope(chosen, topics, content);
  // Why: the practice before is saved first: it may have failed with answered tasks that are not saved yet.
  await finishOpenPractice(deps, kidId, 'ibis');
  const mode = input.mode ?? (step?.state.kind === 'practiceTest' ? 'test' : 'learn');
  const practice = Practice.withIbis(
    kidId,
    {
      mode,
      subjectId: subject?.id ?? null,
      ...scope,
      startedAt: deps.clock.now(),
      ...(step ? { stepId: step.id } : {}),
      ...(goalId ? { goalId } : {}),
    },
    { again: input },
  );
  deps.practices.start(practice);
  const methodNames = [
    ...new Set(
      liveTopics(topics)
        .filter((t) => t.subject === subject?.id && inTopics(topics, scope.topicIds, t.id))
        .map((t) => deps.methods.ofTopic(t).name),
    ),
  ];
  const plan = await deps.planSettings.read(kidId);
  const planned = subject
    ? plannedRound(
        { topics, content },
        { subjectId: subject.id, scope, step: step?.state },
        { minutes: step?.state.minutes ?? plan.maxMinutes, amounts: plan.amounts },
      )
    : null;
  const begin = {
    startedAt: practice.info.startedAt,
    intro: practiceIntro(
      input,
      chosen,
      mode,
      scopeText(topics, goals, { ...scope, limitOf: goalId }),
      methodNames,
      area,
      planned,
    ),
    covers: input.wholeSubject ? 'the whole subject' : scopeText(topics, goals, { goalId, ...scope }),
    view: practiceView(practice, subject),
  };
  await deps.afterCommit.run(kidId, () => host.beginPractice(begin));
  return PRACTICE_STARTED;
}

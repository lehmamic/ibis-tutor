import { goalReadiness, type PracticeTestResult, type Readiness } from '../../domain/goals/readiness.ts';
import type { GoalProps, PlanStepProps } from '../../domain/goals/types.ts';
import { minutesFor } from '../../domain/practice/amounts.ts';
import { liveTopics, practiceScope, scopeItems } from '../../domain/topics/scope.ts';
import type { PracticeScope, TopicProps } from '../../domain/topics/types.ts';
import { learnerFacts } from '../methods/learnerFacts.ts';
import { audibleTasks, listeningIn } from '../methods/learningItems.ts';
import { STATE_SESSIONS, type TopicState, topicState, type TopicStateSource } from '../methods/topicState.ts';
import type { PracticeDeps } from '../practice/PracticeDeps.ts';

export type ReadinessDeps = Pick<
  PracticeDeps,
  | 'record'
  | 'sessions'
  | 'methods'
  | 'ratings'
  | 'records'
  | 'notes'
  | 'jobs'
  | 'topics'
  | 'planSettings'
  | 'clock'
  | 'goals'
>;

type Goal = Pick<GoalProps, 'id' | 'kind' | 'subject' | 'scope'>;
type Step = Pick<PlanStepProps, 'goalId' | 'kind' | 'status' | 'result' | 'date' | 'doneAt'>;

// Why one loader for all goals: the overview, the workspace and the plan page read the same state in one go.
export async function readinessOf(
  deps: ReadinessDeps,
  kidId: string,
  goals: readonly Goal[],
  steps: readonly Step[],
): Promise<Map<string, Readiness>> {
  if (!goals.length) return new Map();
  const [book, content, sessions, settings] = await Promise.all([
    deps.topics.read(kidId),
    deps.record.read(kidId),
    deps.sessions.recent(kidId, STATE_SESSIONS),
    deps.planSettings.read(kidId),
  ]);
  const topics = book.list();
  const facts = await learnerFacts(deps, kidId, topics, { content, subjects: content.subjects });
  const source: TopicStateSource = {
    methods: deps.methods,
    topics,
    content,
    states: content.states,
    sessions,
    today: deps.clock.today(),
    ...facts,
  };
  return new Map(
    goals.map((goal) => {
      const scope = practiceScope(topics, undefined, goal);
      const states = scopeTopics(topics, goal.subject, scope).map((t) => topicState(source, t, scope));
      const audible = audibleTasks(content.tasks, listeningIn(content.subjects, scope));
      const items = {
        tasks: scopeItems(topics, goal.subject, scope, audible, 'task').length,
        words: scopeItems(topics, goal.subject, scope, content.words, 'word').length,
      };
      const readiness = goalReadiness({
        kind: goal.kind,
        topics: states.map(topicReadiness),
        practiceTest: lastPracticeTest(steps, goal.id),
        finalPassMinutes: minutesFor(settings.amounts, items),
      });
      return [goal.id, readiness];
    }),
  );
}

export const scopeTopics = (topics: readonly TopicProps[], subject: string, scope: PracticeScope): TopicProps[] =>
  liveTopics(topics).filter(
    (t) => t.subject === subject && (scope.topicIds.length ? scope.topicIds.includes(t.id) : true),
  );

const topicReadiness = (s: TopicState) => ({
  topicId: s.topicId,
  topic: s.topic,
  total: s.total,
  practised: s.practised,
  secure: s.secure,
  due: s.due,
  dueSecure: s.dueSecure,
  blocks: s.blocks.length,
  recent: s.recent,
  selfRating: s.selfRating
    ? { level: s.selfRating.level, ...(s.selfRating.fits === undefined ? {} : { fits: s.selfRating.fits }) }
    : null,
});

function lastPracticeTest(steps: readonly Step[], goalId: string): PracticeTestResult | null {
  const last = steps
    .filter((s) => s.goalId === goalId && s.kind === 'practiceTest' && s.status === 'done' && s.result?.total)
    .sort((a, b) => (a.doneAt ?? a.date).localeCompare(b.doneAt ?? b.date))
    .at(-1);
  return last?.result
    ? { right: last.result.right, total: last.result.total, date: (last.doneAt ?? last.date).slice(0, 10) }
    : null;
}

export type ReadinessBrief = Omit<Readiness, 'topics'>;

export const readinessBrief = ({ topics: _, ...brief }: Readiness): ReadinessBrief => brief;

export type GoalBrief = {
  id: string;
  title: string;
  kind: GoalProps['kind'];
  date?: string;
  readiness: ReadinessBrief;
  next: { stepId: string; date: string; kind: PlanStepProps['kind']; title: string } | null;
};

// Why the earliest open step, also a late one: it is what the plan asks for next.
export async function goalBriefs(deps: ReadinessDeps, kidId: string, subject?: string): Promise<GoalBrief[]> {
  const book = await deps.goals.read(kidId);
  const goals = book.goals
    .map((g) => g.state)
    .filter((g) => g.status === 'active' && (!subject || g.subject === subject));
  const steps = book.steps.map((s) => s.state);
  const readiness = await readinessOf(deps, kidId, goals, steps);
  return goals.map((g) => {
    const next = steps
      .filter((s) => s.goalId === g.id && s.status === 'open')
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    return {
      id: g.id,
      title: g.title,
      kind: g.kind,
      ...(g.targetDate ? { date: g.targetDate } : {}),
      readiness: readinessBrief(readiness.get(g.id)!),
      next: next ? { stepId: next.id, date: next.date, kind: next.kind, title: next.title } : null,
    };
  });
}

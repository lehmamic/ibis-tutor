import { addDays } from '../../../shared/contracts/dates.ts';
import type { PlanStepProps, TopicLevel } from '../../domain/goals/types.ts';
import { goalLevels, isResolved, liveScope } from '../../domain/topics/scope.ts';
import type { GoalDeps } from './GoalDeps.ts';
import { brief, type StepBrief, todaysSteps } from './overview.ts';

export type PlanOverview = {
  goals: {
    id: string;
    title: string;
    subject: string;
    kind: 'exam' | 'topic';
    date?: string;
    aim?: string;
    limit?: { text: string; open: boolean };
    topicIds: string[];
    topicLevels: Record<string, TopicLevel>;
    progress: { done: number; total: number };
    lastResults: { title: string; right: number; total: number }[];
    next: StepBrief[];
    missed: StepBrief[];
  }[];
  homework: StepBrief[];
  dayTimes: Record<string, number>;
  today: StepBrief[];
};

export type PlanOverviewDeps = Pick<GoalDeps, 'goals' | 'topics' | 'planSettings' | 'clock'>;

export async function planOverview(deps: PlanOverviewDeps, kidId: string): Promise<PlanOverview> {
  const now = deps.clock.today();
  const [book, topics, settings] = await Promise.all([
    deps.goals.read(kidId),
    deps.topics.read(kidId).then((b) => b.list()),
    deps.planSettings.read(kidId),
  ]);
  const plan = book.steps.map((s) => s.state);
  const soon = (s: Readonly<PlanStepProps>) => s.status === 'open' && s.date >= now && s.date <= addDays(now, 7);
  const short = (s: Readonly<PlanStepProps>) => brief(topics, s);
  return {
    goals: book.goals
      .filter((g) => g.isActive)
      .map(({ state: g }) => {
        const steps = plan.filter((s) => s.goalId === g.id);
        return {
          id: g.id,
          title: g.title,
          subject: g.subject,
          kind: g.kind,
          date: g.targetDate,
          ...(g.aim ? { aim: g.aim } : {}),
          ...(g.scope.limit ? { limit: { text: g.scope.limit.text, open: !isResolved(g.scope.limit) } } : {}),
          topicIds: liveScope(topics, g.scope.topicIds),
          topicLevels: goalLevels(topics, g),
          progress: {
            done: steps.filter((s) => s.status === 'done').length,
            total: steps.filter((s) => s.status !== 'skipped').length,
          },
          lastResults: steps
            .filter((s) => s.result)
            .slice(-3)
            .map((s) => ({ title: s.title, right: s.result!.right, total: s.result!.total })),
          next: steps.filter(soon).map(short),
          missed: steps.filter((s) => s.status === 'open' && s.date < now).map(short),
        };
      }),
    homework: plan.filter((s) => s.kind === 'homework' && soon(s)).map(short),
    dayTimes: Object.fromEntries(Object.entries(settings.dayLimits).filter(([d]) => d >= now)),
    today: todaysSteps(topics, plan, now),
  };
}

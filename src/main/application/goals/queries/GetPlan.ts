// GetPlan.ts – A short overview of a kid's goals and plan for Ibis (get_overview): active goals with progress,
// the next and missed steps, homework, the kid's time per day and today's steps.
import { z } from 'zod';

import { addDays } from '../../../../shared/contracts/dates.ts';
import { goalLevels, liveScope } from '../../../../shared/views/topics.ts';
import type { PlanStepProps, TopicLevel } from '../../../domain/goals/types.ts';
import { defineQuery, type RequestHandler } from '../../abstractions/Mediator.ts';
import { kidId } from '../../schemas.ts';
import type { GoalDeps } from '../GoalDeps.ts';
import { brief, type StepBrief, todaysSteps } from '../overview.ts';

export type PlanOverview = {
  goals: {
    id: string;
    title: string;
    subject: string;
    kind: 'exam' | 'topic';
    date?: string;
    notes: string[];
    topicIds: string[];
    topicLevels: Record<string, TopicLevel>;
    progress: { done: number; total: number };
    lastResults: { title: string; right: number; total: number }[];
    next: StepBrief[];
    missed: StepBrief[];
  }[];
  homework: StepBrief[];
  // Minutes the kid has on single days from today on (0 = none).
  dayTimes: Record<string, number>;
  today: StepBrief[];
};

const schema = z.object({ kidId });
type Input = z.output<typeof schema>;

export const GetPlanQuery = defineQuery<PlanOverview>()('GetPlan', schema);

export class GetPlanQueryHandler implements RequestHandler<Input, PlanOverview> {
  private readonly deps: Pick<GoalDeps, 'goals' | 'topics' | 'planSettings' | 'clock'>;

  constructor(deps: Pick<GoalDeps, 'goals' | 'topics' | 'planSettings' | 'clock'>) {
    this.deps = deps;
  }

  async handle({ kidId }: Input): Promise<PlanOverview> {
    const now = this.deps.clock.today();
    const [book, topics, settings] = await Promise.all([
      this.deps.goals.read(kidId),
      this.deps.topics.read(kidId).then((b) => b.list()),
      this.deps.planSettings.read(kidId),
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
            notes: g.topics,
            topicIds: liveScope(topics, g.topicIds ?? []),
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
}
